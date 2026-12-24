import { ROAD_WIDTH, VILLA_GATE, routeFrame, type BuiltCourse, type Vec3 } from '@lodgy/shared';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Look } from './conditions';
import { caustic, glowSpot } from './riadFront';
import { hasModel, instantiate } from './models';
import { createRainFall } from './rainFall';
import { gateFront } from './villaGrounds';
import { createVillaMaterials } from './villaMaterials';
import { Kit, painted, type Paint } from './villaKit';

// Sunday's road home at night: heavy rain, shining water across it, soft lightning and the villa's lit gate at the end.

const FLASH_SECONDS = 0.6;
// With reduced motion the sky comes up and goes down slowly instead.
const SLOW_SECONDS = 3.2;
export const FLASH_GAP_SECONDS = 20;
// Farther off a patch of water is lost in the murk.
const PUDDLE_REACH = 90;
const BURST_SECONDS = 0.9;

export interface StormScene {
  group: THREE.Group;
  update(view: { camera: THREE.Camera; now: number; reducedMotion: boolean }): void;
  // The server's lightning; a second one too soon after is not shown.
  lightning(now: number): void;
  // The water a car throws up going into a puddle.
  splash(at: Vec3, now: number): void;
  dispose(): void;
}

// The light of a flash at `since` s after it, 0..1: one soft swell, never a flicker.
export function flashAt(since: number, reducedMotion: boolean): number {
  const long = reducedMotion ? SLOW_SECONDS : FLASH_SECONDS;
  if (since <= 0 || since >= long) return 0;
  return Math.sin((since / long) * Math.PI) ** 2 * (reducedMotion ? 0.6 : 1);
}

// Night and rain, under a deep blue sky: the road, its edges and its bends can be read well past 60 m.
export function stormLook(look: Look): Look {
  return {
    ...look, sky: 0x14254a, sunColour: 0x9fb6f0, sunIntensity: 0.55, ambient: 0.85, environmentIntensity: 0.3, backgroundIntensity: 0.1, hdriBackground: false, exposure: 1, rain: false, headlights: true, playerLights: false,
    fog: { colour: 0x14254a, near: 45, far: 190 },
  };
}

// A ribbon laid along the whole road, `from` and `to` m right of its middle, `lift` above it.
function ribbon(frame: ReturnType<typeof routeFrame>, from: number, to: number, lift: number): THREE.BufferGeometry {
  const points: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  const rows = Math.ceil(frame.total / 4) + 1;
  for (let k = 0; k < rows; k++) {
    const along = Math.min(k * 4, frame.total);
    const at = frame.pointAt(along);
    const y = frame.heightAtAlong(along) + lift;
    for (const off of [from, to]) {
      points.push(at.x - at.tz * off, y, at.z + at.tx * off);
      uvs.push(off / 6, along / 6);
    }
    if (k) index.push(2 * k - 2, 2 * k - 1, 2 * k, 2 * k - 1, 2 * k + 1, 2 * k);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

const rings: Paint = (c, s, r) => {
  c.fillStyle = '#000000';
  c.fillRect(0, 0, s, s);
  for (let i = 0; i < 40; i++) {
    const [x, y, size] = [r() * s, r() * s, 3 + r() * 11];
    c.strokeStyle = `rgba(255,255,255,${0.25 + r() * 0.5})`;
    c.lineWidth = 1.2;
    c.beginPath();
    c.ellipse(x, y, size, size * 0.8, 0, 0, Math.PI * 2);
    c.stroke();
  }
};

// Fading upward and in ragged tufts.
const mist: Paint = (c, s, r) => {
  c.clearRect(0, 0, s, s);
  for (let i = 0; i < 90; i++) {
    const [x, size] = [r() * s, s * (0.04 + r() * 0.08)];
    const y = s - r() * r() * s * 0.7;
    const soft = c.createRadialGradient(x, y, 0, x, y, size);
    soft.addColorStop(0, 'rgba(255,255,255,0.45)');
    soft.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = soft;
    c.fillRect(x - size, y - size, size * 2, size * 2);
  }
};

export function createStormScene(course: BuiltCourse, opts: { lite: boolean }): StormScene {
  const { lite } = opts;
  const group = new THREE.Group();
  group.name = 'storm';
  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  let seed = 90;
  const picture = (paint: Paint, repeat = true) => {
    const texture = painted(128, ++seed, paint, repeat);
    if (texture) textures.push(texture);
    return texture;
  };
  const shine = (name: string, map: THREE.Texture | null, colour: number, opacity: number) => {
    const material = new THREE.MeshBasicMaterial({ map, color: colour, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
    material.name = name;
    materials.push(material);
    return material;
  };
  const frame = routeFrame(course);

  // Each puddle: still water dark as the sky, its sheen and the rings of the rain on it, laid to the road's slope.
  const water = new THREE.MeshStandardMaterial({ color: 0x1a2c4a, roughness: 0.04, metalness: 0.7, transparent: true, opacity: 0.85, emissive: 0x1b3560, depthWrite: false });
  water.name = 'storm-water';
  materials.push(water);
  const ringMap = picture(rings);
  ringMap?.repeat.set(5, 4);
  const sheenMap = picture(caustic);
  const ripple = shine('storm-ripple', ringMap, 0xbcd8ff, ringMap ? 0.6 : 0);
  const sheen = shine('storm-sheen', sheenMap, 0x6a9ae8, sheenMap ? 0.7 : 0);
  // The bright lip of the water, which shows it from far off.
  const rim = shine('storm-rim', null, 0x8fb8ff, 0.3);
  // Rain bouncing off the water: it stands up from the road where the flat of a puddle is lost.
  const SPLASHES = lite ? 50 : 110;
  const splashMap = picture(glowSpot, false);
  const splashLook = new THREE.PointsMaterial({ ...(splashMap ? { map: splashMap } : {}), color: 0xd4e6ff, size: 0.14, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  materials.push(splashLook);
  const splashShape = new THREE.BufferGeometry();
  splashShape.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPLASHES * 3), 3));
  geometries.push(splashShape);
  const bounce = (now: number) => {
    const at = splashShape.getAttribute('position');
    for (let i = 0; i < SPLASHES; i++) {
      const hop = (now * 1.7 + i * 0.618) % 1;
      // Each drop lands somewhere new every time.
      const turn = Math.floor(now * 1.7 + i * 0.618);
      at.setXYZ(i, (((i * 0.754 + turn * 0.37) % 1) - 0.5) * (ROAD_WIDTH - 1), 0.06 + 4 * hop * (1 - hop) * 0.3, (((i * 0.569 + turn * 0.21) % 1) - 0.5) * 5);
    }
    at.needsUpdate = true;
  };
  bounce(0);
  // A low mist of spray standing over the water: upright, so that it holds its height from far off.
  const mistMap = picture(mist, false);
  const mistShape = new THREE.PlaneGeometry(ROAD_WIDTH, 0.9);
  mistShape.translate(0, 0.45, 0);
  geometries.push(mistShape);
  const hazes: THREE.MeshBasicMaterial[] = [];
  const puddles = (course.puddles ?? []).map((box, i) => {
    const hit = frame.nearest(box.center.x, box.center.z);
    const along = frame.cum[hit.i]! + (frame.cum[hit.i + 1]! - frame.cum[hit.i]!) * hit.t;
    const long = box.halfExtents.z * 2;
    const spot = new THREE.Group();
    spot.name = `puddle-${i}`;
    // A ragged oval across the whole road.
    const shape = new THREE.PlaneGeometry(ROAD_WIDTH, long, 16, 8);
    shape.rotateX(-Math.PI / 2);
    const at = shape.getAttribute('position');
    for (let v = 0; v < at.count; v++) {
      const [x, z] = [at.getX(v), at.getZ(v)];
      const across = x / (ROAD_WIDTH / 2);
      at.setZ(v, z * (0.95 - 0.3 * across * across + 0.14 * Math.sin(x * 2.3 + i) * Math.sign(z)));
    }
    const middle = frame.pointAt(along);
    const yaw = Math.atan2(-middle.tx, -middle.tz);
    for (let v = 0; v < at.count; v++) {
      // Its local -z runs on along the road.
      const on = -at.getZ(v);
      at.setY(v, frame.heightAtAlong(along + on) - frame.heightAtAlong(along));
    }
    shape.computeVertexNormals();
    geometries.push(shape);
    const lip = new THREE.BufferGeometry();
    const edge: number[] = [];
    for (const row of [0, 8]) {
      for (let c = 0; c < 16; c++) {
        const [u, v] = [row * 17 + c, row * 17 + c + 1];
        const deep = row ? -0.22 : 0.22;
        const corner = (i: number, more: number) => edge.push(at.getX(i), at.getY(i) + 0.045, at.getZ(i) + more);
        corner(u, 0); corner(v, 0); corner(u, deep); corner(v, 0); corner(v, deep); corner(u, deep);
      }
    }
    lip.setAttribute('position', new THREE.Float32BufferAttribute(edge, 3));
    geometries.push(lip);
    const line = new THREE.Mesh(lip, rim);
    line.renderOrder = 4;
    rim.side = THREE.DoubleSide;
    // A phone does without the lip and the second sheen.
    if (!lite) spot.add(line);
    for (const [k, material] of (lite ? [water, ripple] : [water, sheen, ripple]).entries()) {
      const mesh = new THREE.Mesh(shape, material);
      mesh.position.y = 0.025 + k * 0.006;
      mesh.renderOrder = 1 + k;
      spot.add(mesh);
    }
    const drops = new THREE.Points(splashShape, splashLook);
    drops.name = 'storm-drops';
    drops.frustumCulled = false;
    spot.add(drops);
    const haze = shine('storm-mist', mistMap, 0x8fc0ff, 0);
    haze.side = THREE.DoubleSide;
    hazes.push(haze);
    for (const z of lite ? [0] : [-1.8, 0, 1.8]) {
      const sheet = new THREE.Mesh(mistShape, haze);
      sheet.name = 'storm-mist';
      sheet.position.z = z;
      spot.add(sheet);
    }
    spot.position.set(middle.x, frame.heightAtAlong(along), middle.z);
    spot.rotation.y = yaw;
    group.add(spot);
    return spot;
  });

  // The wet road: a thin glaze that catches the lamps, white lines down both edges and posts with reflectors.
  const wetMap = picture(caustic);
  const wet = shine('storm-wet', wetMap, 0x35528c, wetMap ? 0.22 : 0);
  wetMap?.repeat.set(1, 0.35);
  const paint = new THREE.MeshBasicMaterial({ color: 0xaebbd4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.DoubleSide });
  paint.name = 'storm-paint';
  materials.push(paint);
  wet.side = THREE.DoubleSide;
  const edge = ROAD_WIDTH / 2 - 0.35;
  const lay = (name: string, shape: THREE.BufferGeometry, material: THREE.Material) => {
    const mesh = new THREE.Mesh(shape, material);
    mesh.name = name;
    geometries.push(shape);
    group.add(mesh);
  };
  // A phone does without the glaze.
  if (!lite) lay('storm-glaze', ribbon(frame, -ROAD_WIDTH / 2, ROAD_WIDTH / 2, 0.015), wet);
  const sides = [-edge, edge].map((off) => ribbon(frame, off - 0.09, off + 0.09, 0.075));
  lay('storm-lines', mergeGeometries(sides)!, paint);
  for (const side of sides) side.dispose();
  const make = (name: string, colour: number, more: THREE.MeshStandardMaterialParameters = {}) => {
    const material = new THREE.MeshStandardMaterial({ color: colour, roughness: 0.8, ...more });
    material.name = name;
    materials.push(material);
    return material;
  };
  const lit = (name: string, colour: number) => {
    const material = new THREE.MeshBasicMaterial({ color: colour, fog: false });
    material.name = name;
    materials.push(material);
    return material;
  };
  const scatter = (name: string, shape: THREE.BufferGeometry, material: THREE.Material, places: readonly THREE.Matrix4[]) => {
    const mesh = new THREE.InstancedMesh(shape, material, places.length);
    mesh.name = name;
    places.forEach((place, i) => mesh.setMatrixAt(i, place));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    geometries.push(shape);
    group.add(mesh);
    return mesh;
  };
  const place = (along: number, off: number, up: number, size = 1, turn = 0) => {
    const at = frame.pointAt(Math.min(along, frame.total));
    const yaw = Math.atan2(-at.tx, -at.tz) + turn;
    return new THREE.Matrix4().compose(new THREE.Vector3(at.x - at.tz * off, frame.heightAtAlong(along) + up, at.z + at.tx * off), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(size, size, size));
  };
  const posts: THREE.Matrix4[] = [];
  const reflectors: THREE.Matrix4[] = [];
  const tints: THREE.Color[] = [];
  for (let along = 6; along < frame.total - 12; along += 12) {
    for (const [k, side] of [-1, 1].entries()) {
      const off = side * (ROAD_WIDTH / 2 + 0.45);
      posts.push(place(along, off, 0.45));
      reflectors.push(place(along, off, 0.76));
      tints.push(new THREE.Color(k ? 0xe8f2ff : 0xff5a3c));
    }
  }
  const eachPost = scatter('storm-posts', new THREE.BoxGeometry(0.11, 0.9, 0.11), make('storm-post', 0xdfe6f2, { emissive: 0x58627a }), posts);
  eachPost.frustumCulled = true;
  // Red on the near side, white across, as the headlights give them back.
  const glints = scatter('storm-reflectors', new THREE.BoxGeometry(0.14, 0.17, 0.14), lit('storm-reflector', 0xffffff), reflectors);
  tints.forEach((tint, i) => glints.setColorAt(i, tint));

  // Far off the road, houses with a window or two lit, and street lamps.
  const houses: THREE.Matrix4[] = [];
  const windows: THREE.Matrix4[] = [];
  const lamps: THREE.Matrix4[] = [];
  const poles: THREE.Matrix4[] = [];
  const glows: number[] = [];
  let rand = 17;
  const roll = () => (rand = (rand * 48271) % 2147483647) / 2147483647;
  for (let along = 30, n = 0; along < frame.total - 40; along += lite ? 70 : 45, n++) {
    const side = n % 2 ? 1 : -1;
    const off = side * (20 + roll() * 45);
    // The road may bend back: nothing is set down on it.
    const at = frame.pointAt(along);
    const [x, z] = [at.x - at.tz * off, at.z + at.tx * off];
    const hit = frame.nearest(x, z);
    const close = frame.pointAt(frame.cum[hit.i]! + (frame.cum[hit.i + 1]! - frame.cum[hit.i]!) * hit.t);
    if (Math.hypot(close.x - x, close.z - z) < ROAD_WIDTH * 1.5) continue;
    const size = 0.8 + roll() * 0.6;
    houses.push(place(along, off, 1.6 * size, size));
    for (let w = 0; w < 1 + Math.floor(roll() * 3); w++) {
      const window = place(along, off, 1.6 * size, size);
      windows.push(window.multiply(new THREE.Matrix4().makeTranslation(-side * 2.55, (roll() - 0.5) * 1.4, -1.4 + w * 1.3)));
    }
    const lampOff = side * (ROAD_WIDTH / 2 + 4 + roll() * 6);
    poles.push(place(along + 24, lampOff, 2.2));
    lamps.push(place(along + 24, lampOff, 4.45));
    const head = new THREE.Vector3().setFromMatrixPosition(lamps[lamps.length - 1]!);
    glows.push(head.x, head.y, head.z);
  }
  scatter('storm-houses', new THREE.BoxGeometry(5, 3.2, 6), make('storm-house', 0x8a6a62, { emissive: 0x130f16 }), houses);
  scatter('storm-windows', new THREE.BoxGeometry(0.12, 0.75, 0.65), lit('storm-window', 0xffc86a), windows);
  if (!lite) scatter('storm-poles', new THREE.CylinderGeometry(0.06, 0.09, 4.4, 6), make('storm-pole', 0x39414f), poles);
  scatter('storm-lamps', new THREE.SphereGeometry(0.2, 8, 6), lit('storm-lamp', 0xffdc9a), lamps);
  const spark = picture(glowSpot, false);
  const bloom = new THREE.PointsMaterial({ map: spark, color: 0xffb055, size: 3.4, transparent: true, opacity: spark ? 0.75 : 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const bloomShape = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(glows, 3));
  materials.push(bloom);
  geometries.push(bloomShape);
  group.add(new THREE.Points(bloomShape, bloom));

  // The villa's own front across the road's end: its wall, pillars and open iron leaves, the name plate, lanterns, palms and the house behind with its windows lit.
  const gate = new THREE.Group();
  gate.name = 'storm-gate';
  const villa = createVillaMaterials(lite);
  villa.setNight(true);
  const front = new THREE.Group();
  front.position.z = -VILLA_GATE.z;
  const kit = new Kit(lite);
  gateFront(kit, villa, lite);
  const Z = VILLA_GATE.z;
  const lanterns: [number, number, number][] = [[-4.3, 3.6, Z + 0.1], [4.3, 3.6, Z + 0.1]];
  for (const x of [-17, -11.5, -7, 7, 11.5, 17]) {
    kit.box(villa.get('iron'), 0.08, 0.08, 0.3, x, 2.05, Z + 0.3);
    kit.cyl(villa.get('lamp'), 0.11, 0.07, 0.24, x, 1.8, Z + 0.45, 8);
    kit.cyl(villa.get('iron'), 0, 0.15, 0.1, x, 2.04, Z + 0.45, 8);
    lanterns.push([x, 1.92, Z + 0.55]);
  }
  // The house: two floors of render, arched windows alight, a lit door at the end of the drive.
  const deep = Z - 17;
  kit.box(villa.get('ochre'), 22, 6.4, 1, 0, 0, deep);
  kit.box(villa.get('plinth'), 22.1, 0.6, 1.1, 0, 0, deep);
  for (const y of [3.3, 6.4]) kit.box(villa.get('coping'), 22.4, 0.22, 1.35, 0, y, deep);
  const pane = make('storm-pane', 0xffd590, { emissive: 0xffa640, emissiveIntensity: 1.1, fog: false });
  for (const y of [0.9, 4]) {
    for (let x = -9; x <= 9; x += 3) {
      if (y < 2 && x === 0) continue;
      kit.box(pane, 1.2, 1.3, 0.1, x, y, deep + 0.52);
      kit.add(pane, new THREE.CircleGeometry(0.6, 16, 0, Math.PI), x, y + 1.3, deep + 0.575);
      kit.add(villa.get('coping'), new THREE.TorusGeometry(0.66, 0.08, 6, 16, Math.PI), x, y + 1.3, deep + 0.57);
      kit.box(villa.get('iron'), 0.05, 1.85, 0.05, x, y, deep + 0.6);
      kit.box(villa.get('iron'), 1.2, 0.05, 0.05, x, y + 0.75, deep + 0.6);
      kit.box(villa.get('coping'), 1.5, 0.1, 0.25, x, y - 0.1, deep + 0.6);
    }
  }
  kit.box(pane, 1.5, 2.3, 0.1, 0, 0, deep + 0.52);
  kit.add(villa.get('terracotta'), new THREE.BoxGeometry(3, 0.1, 1.3), 0, 2.85, deep + 1, new THREE.Euler(0.3, 0, 0));
  kit.flush(front);
  gate.add(front);
  const halo = new THREE.PointsMaterial({ map: spark, color: 0xffa548, size: 1.7, transparent: true, opacity: spark ? 0.8 : 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const haloShape = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lanterns.flatMap(([x, y, z]) => [x, y, z - Z + 0.2]), 3));
  materials.push(halo);
  geometries.push(haloShape);
  gate.add(new THREE.Points(haloShape, halo));
  for (const [key, x, z] of ([['decor.palm.tall', -9, -5], ['decor.palm.pair', 8.5, -7], ['decor.palm.slim', -15, -9], ['decor.palm.tall', 15, -6], ['decor.palm.slim', -7.5, 3.5], ['decor.palm.tall', 8, 3]] as const).slice(lite ? 3 : 0)) {
    const palm = hasModel(key) ? instantiate(key) : null;
    if (!palm) continue;
    palm.position.set(x, 0, z);
    palm.name = 'gate-palm';
    gate.add(palm);
  }
  // Warm light off the lanterns onto the wall and the palms.
  for (const x of [-9, 9]) {
    const lamp = new THREE.PointLight(0xffb25e, 45, 22, 1.6);
    lamp.position.set(x, 2.6, 3);
    gate.add(lamp);
  }
  const end = frame.pointAt(frame.total - 4);
  gate.position.set(end.x, frame.heightAtAlong(frame.total - 4), end.z);
  // Its lit side faces whoever comes.
  gate.rotation.y = Math.atan2(-end.tx, -end.tz);
  group.add(gate);

  // The headlights' long beam, broad enough to show both edges and the next bend.
  const beam = new THREE.SpotLight(0xfff0d8, 90, 110, 0.55, 1, 0.8);
  beam.name = 'storm-beam';
  group.add(beam, beam.target);
  const ahead = new THREE.Vector3();

  // The water thrown up by a car.
  const DROPS = lite ? 120 : 260;
  const burst = new THREE.BufferGeometry();
  burst.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DROPS * 3), 3));
  const burstLook = new THREE.PointsMaterial({ map: picture(glowSpot, false), color: 0xbcd4ff, size: 0.2, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false });
  const spray = new THREE.Points(burst, burstLook);
  spray.name = 'storm-spray';
  spray.visible = false;
  spray.frustumCulled = false;
  group.add(spray);
  geometries.push(burst);
  materials.push(burstLook);
  let thrown: { at: Vec3; since: number } | null = null;

  const sky = new THREE.HemisphereLight(0xcfd8ff, 0x39435c, 0);
  sky.name = 'lightning';
  group.add(sky);
  let struck = -Infinity;

  let level = frame.heightAtAlong(0);
  const rain = createRainFall({ lite, sky: false, ground: () => level });
  group.add(rain.group);

  return {
    group,
    update({ camera, now, reducedMotion }) {
      const eye = camera.position;
      level = frame.heightAt(frame.nearest(eye.x, eye.z));
      camera.getWorldDirection(ahead).setY(0).normalize();
      // From just in front of the car toward the road well ahead.
      beam.position.set(eye.x + ahead.x * 3, level + 3.6, eye.z + ahead.z * 3);
      beam.target.position.set(eye.x + ahead.x * 40, level, eye.z + ahead.z * 40);
      rain.update(camera, now);
      ringMap?.offset.set(0, (now * 0.6) % 1);
      sheenMap?.offset.set((now * 0.07) % 1, (now * 0.11) % 1);
      bounce(now);
      puddles.forEach((spot, i) => {
        const away = Math.hypot(spot.position.x - eye.x, spot.position.z - eye.z);
        spot.visible = away < PUDDLE_REACH;
        // Thick from afar, gone by the time the car is in it.
        hazes[i]!.opacity = mistMap ? 0.75 * THREE.MathUtils.smoothstep(away, 9, 34) : 0;
      });
      gate.visible = Math.hypot(gate.position.x - eye.x, gate.position.z - eye.z) < 220;
      sky.intensity = flashAt(now - struck, reducedMotion) * 1.1;
      spray.visible = thrown !== null && now - thrown.since < BURST_SECONDS;
      if (spray.visible && thrown) {
        const t = now - thrown.since;
        const at = burst.getAttribute('position');
        for (let i = 0; i < DROPS; i++) {
          const angle = i * 2.399;
          const out = 0.8 + (i % 11) * 0.12 + t * (1.5 + (i % 5));
          at.setXYZ(i, thrown.at.x + Math.cos(angle) * out, thrown.at.y + t * (2 + (i % 7) * 0.7) - t * t * 6, thrown.at.z + Math.sin(angle) * out);
        }
        at.needsUpdate = true;
      }
    },
    lightning(now) {
      if (now - struck >= FLASH_GAP_SECONDS) struck = now;
    },
    splash(at, now) {
      thrown = { at, since: now };
    },
    dispose() {
      rain.dispose();
      const worn = new Set<THREE.Material>();
      front.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.geometry.dispose();
        worn.add(mesh.material as THREE.Material);
      });
      for (const material of worn) {
        (material as THREE.MeshStandardMaterial).map?.dispose();
        material.dispose();
      }
      for (const thing of [...geometries, ...materials, ...textures]) thing.dispose();
      group.removeFromParent();
    },
  };
}
