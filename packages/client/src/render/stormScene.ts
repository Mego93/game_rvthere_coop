import { ROAD_WIDTH, VILLA_GATE, routeFrame, surfaceYAt, type BuiltCourse, type Vec3 } from '@lodgy/shared';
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
// m ahead of the eye where the car's nose is, as the chase camera follows it, and how far the headlights reach from there.
const NOSE = 13;
const BEAM_REACH = 60;
const BEAM_ROWS = 24;
const BEAM_ACROSS = [-1, -0.75, -0.4, 0, 0.4, 0.75, 1] as const;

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

// Night and rain, under a deep blue sky: the road and its bends can be read 60 m ahead; farther off the rain takes it all.
export function stormLook(look: Look): Look {
  return {
    ...look, sky: 0x14254a, sunColour: 0x9fb6f0, sunIntensity: 0.55, ambient: 0.85, environmentIntensity: 0.3, backgroundIntensity: 0.1, hdriBackground: false, exposure: 1, rain: false, headlights: false, playerLights: false,
    fog: { colour: 0x14254a, near: 40, far: 125 },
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

const smooth = THREE.MathUtils.smoothstep;

// How much water lies at (u, v) of a puddle's square: full in the middle, fading out along a ragged edge, none at the border.
export function puddleMask(u: number, v: number, seed: number): number {
  const [x, y] = [(u - 0.5) * 2, (v - 0.5) * 2];
  const turn = Math.atan2(y, x);
  const edge = 0.74 + 0.14 * Math.sin(3 * turn + seed) + 0.04 * Math.sin(5 * turn + seed * 2.3) + 0.015 * Math.sin(9 * turn + seed * 5.1);
  const body = 1 - smooth(Math.hypot(x, y), edge - 0.42, edge + 0.1);
  return body * smooth(Math.min(u, 1 - u, v, 1 - v), 0, 0.04);
}

// Paints a square from each pixel's (u, v).
const pixels = (colour: (u: number, v: number) => readonly [number, number, number, number]): Paint => (c, size) => {
  const image = c.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) image.data.set(colour((x + 0.5) / size, 1 - (y + 0.5) / size), (y * size + x) * 4);
  c.putImageData(image, 0, 0);
};

// Where the far lamps lie on the water: u across it, how wide and how strong.
const STREAKS = [[0.24, 0.018, 1], [0.63, 0.03, 0.75], [0.79, 0.012, 0.9]] as const;

// Still water on a night road: near black, paler with the sky toward its far end, the lamps drawn out long on it.
const water = (seed: number): Paint =>
  pixels((u, v) => {
    const sky = smooth(v, 0.15, 1) * 0.8 + 0.2 * Math.sin(v * 23 + Math.sin(u * 9 + seed) * 2) * smooth(v, 0.3, 1);
    let lamp = 0;
    for (const [at, wide, strong] of STREAKS) {
      const shake = Math.sin(v * 27 + at * 40 + seed) * wide * 0.25;
      lamp += strong * Math.exp(-(((u - at - shake) / wide) ** 2)) * (0.35 + 0.65 * Math.abs(Math.sin(v * 37 + at * 17))) * smooth(v, 0.1, 0.9);
    }
    return [10 + 38 * sky + 235 * lamp, 14 + 52 * sky + 165 * lamp, 24 + 82 * sky + 80 * lamp, 232 * puddleMask(u, v, seed)];
  });

const shape = (seed: number): Paint =>
  pixels((u, v) => {
    const m = 255 * puddleMask(u, v, seed);
    return [m, m, m, 255];
  });

// Value noise that repeats across the square, for the clouds.
const clouds: Paint = (c, size, r) => {
  const layers = [4, 8, 16, 32].map((cells, i) => ({ cells, weight: 0.5 ** i, at: Array.from({ length: cells * cells }, r) }));
  pixels((u, v) => {
    let sum = 0;
    for (const { cells, weight, at } of layers) {
      const [x, y] = [u * cells, v * cells];
      const [i, j] = [Math.floor(x), Math.floor(y)];
      const [fx, fy] = [smooth(x - i, 0, 1), smooth(y - j, 0, 1)];
      const value = (a: number, b: number) => at[(b % cells) * cells + (a % cells)]!;
      sum += weight * THREE.MathUtils.lerp(THREE.MathUtils.lerp(value(i, j), value(i + 1, j), fx), THREE.MathUtils.lerp(value(i, j + 1), value(i + 1, j + 1), fx), fy);
    }
    const grey = (255 * sum) / 1.875;
    return [grey, grey, grey, 255];
  })(c, size, r);
};

// Two layers of cloud sliding over one another, drawn behind everything round the eye; a flash lights them from within.
function createClouds(map: THREE.Texture | null) {
  const uniforms = { uMap: { value: map }, uTime: { value: 0 }, uFlash: { value: 0 } };
  const geometry = new THREE.SphereGeometry(100, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec3 vWay;\nvoid main() {\n  vWay = position;\n  vec4 at = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1.0 );\n  gl_Position = at.xyww;\n}',
    fragmentShader:
      'uniform sampler2D uMap;\nuniform float uTime;\nuniform float uFlash;\nvarying vec3 vWay;\nvoid main() {\n  vec3 way = normalize( vWay );\n  vec2 over = way.xz / ( way.y + 0.16 );\n  float low = texture2D( uMap, over * 0.3 + vec2( 0.011, 0.004 ) * uTime ).r;\n  float high = texture2D( uMap, over * 0.72 + vec2( 0.019, -0.006 ) * uTime ).r;\n  float thick = smoothstep( 0.3, 0.72, low * 0.65 + high * 0.35 );\n  vec3 colour = mix( vec3( 0.0045, 0.012, 0.047 ), vec3( 0.036, 0.062, 0.15 ), thick );\n  colour += uFlash * vec3( 0.4, 0.45, 0.68 ) * ( 0.06 + thick * thick * high * 1.5 );\n  gl_FragColor = vec4( colour, smoothstep( 0.01, 0.16, way.y ) );\n  #include <colorspace_fragment>\n}',
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'storm-clouds';
  mesh.frustumCulled = false;
  mesh.renderOrder = -2;
  // Without a canvas there is no cloud to draw.
  mesh.visible = map !== null;
  return { mesh, uniforms, geometry, material };
}

export function createStormScene(course: BuiltCourse, opts: { lite: boolean }): StormScene {
  const { lite } = opts;
  const group = new THREE.Group();
  group.name = 'storm';
  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  let seed = 90;
  const picture = (paint: Paint, repeat = true, size = 128) => {
    const texture = painted(size, ++seed, paint, repeat);
    if (texture) textures.push(texture);
    return texture;
  };
  // A picture read as numbers, not as colour.
  const numbers = (texture: THREE.Texture | null) => {
    if (texture) texture.colorSpace = THREE.NoColorSpace;
    return texture;
  };
  const shine = (name: string, map: THREE.Texture | null, colour: number, opacity: number) => {
    const material = new THREE.MeshBasicMaterial({ map, color: colour, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
    material.name = name;
    materials.push(material);
    return material;
  };
  const frame = routeFrame(course);

  // Each puddle: dark water laid on the ground itself, its edge fading into the wet road, the rain's rings on it and the drops bouncing off it.
  const ringMap = picture(rings);
  ringMap?.repeat.set(5, 4);
  const WIDE = ROAD_WIDTH;
  const shapes = [0, 1].map((k) => ({ water: picture(water(1.3 + k * 2.6), false, 256), mask: numbers(picture(shape(1.3 + k * 2.6), false)) }));
  const over = (material: THREE.MeshBasicMaterial, name: string) => {
    material.name = name;
    Object.assign(material, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
    materials.push(material);
    return material;
  };
  const SPLASHES = lite ? 40 : 90;
  const splashMap = picture(glowSpot, false);
  const splashLook = new THREE.PointsMaterial({ ...(splashMap ? { map: splashMap } : {}), color: 0xb8c8e8, size: 0.08, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false });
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
      at.setXYZ(i, (((i * 0.754 + turn * 0.37) % 1) - 0.5) * (ROAD_WIDTH - 3), 0.05 + 4 * hop * (1 - hop) * 0.16, (((i * 0.569 + turn * 0.21) % 1) - 0.5) * 4.5);
    }
    at.needsUpdate = true;
  };
  bounce(0);
  const wetShines: THREE.MeshBasicMaterial[] = [];
  const puddles = (course.puddles ?? []).map((box, i) => {
    const hit = frame.nearest(box.center.x, box.center.z);
    const along = frame.cum[hit.i]! + (frame.cum[hit.i + 1]! - frame.cum[hit.i]!) * hit.t;
    const middle = frame.pointAt(along);
    const spot = new THREE.Group();
    spot.name = `puddle-${i}`;
    spot.position.set(middle.x, frame.heightAtAlong(along), middle.z);
    // Longer than the water that slows the car, so that its edge can fade.
    const LONG = box.halfExtents.z * 2 + 3;
    const sheet = new THREE.PlaneGeometry(1, 1, 24, 28);
    const at = sheet.getAttribute('position');
    const uv = sheet.getAttribute('uv');
    for (let v = 0; v < at.count; v++) {
      const on = along + (uv.getY(v) - 0.5) * LONG;
      const off = (uv.getX(v) - 0.5) * WIDE;
      const centre = frame.pointAt(on);
      const [x, z] = [centre.x - centre.tz * off, centre.z + centre.tx * off];
      at.setXYZ(v, x - spot.position.x, (surfaceYAt(course, x, z) ?? frame.heightAtAlong(on)) + 0.012 - spot.position.y, z - spot.position.z);
    }
    sheet.computeBoundingSphere();
    geometries.push(sheet);
    const look = shapes[i % shapes.length]!;
    const lay = (name: string, material: THREE.MeshBasicMaterial, order: number) => {
      const mesh = new THREE.Mesh(sheet, material);
      mesh.name = name;
      mesh.renderOrder = order;
      spot.add(mesh);
    };
    lay('storm-water', over(new THREE.MeshBasicMaterial(look.water ? { map: look.water } : { color: 0x0a1226, opacity: 0.8 }), 'storm-water'), 1);
    // The sky lies brighter on water the flatter it is seen.
    const glint = over(new THREE.MeshBasicMaterial({ ...(look.mask ? { alphaMap: look.mask } : {}), color: 0xaabce4, opacity: 0, blending: THREE.AdditiveBlending }), 'storm-glint');
    wetShines.push(glint);
    lay('storm-glint', glint, 2);
    if (!lite && ringMap && look.mask) lay('storm-ripple', over(new THREE.MeshBasicMaterial({ map: ringMap, alphaMap: look.mask, color: 0x6f86b8, opacity: 0.5, blending: THREE.AdditiveBlending }), 'storm-ripple'), 3);
    const drops = new THREE.Points(splashShape, splashLook);
    drops.name = 'storm-drops';
    drops.renderOrder = 4;
    drops.frustumCulled = false;
    drops.rotation.y = Math.atan2(-middle.tx, -middle.tz);
    drops.position.y = 0.02;
    spot.add(drops);
    group.add(spot);
    return spot;
  });

  // The wet road: a thin glaze that catches the lamps, white lines down both edges and posts with reflectors.
  const wetMap = picture(caustic);
  const wet = shine('storm-wet', wetMap, 0x35528c, wetMap ? 0.22 : 0);
  wetMap?.repeat.set(1, 0.35);
  const paint = new THREE.MeshBasicMaterial({ color: 0x8d99b4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.DoubleSide });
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
  const sides = [-edge, edge].map((off) => ribbon(frame, off - 0.06, off + 0.06, 0.075));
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

  // The headlights: one long soft beam from well above the road, so that nothing near is burnt and it dies away by 60 m.
  const beam = new THREE.SpotLight(0xfff0d8, 3.2, 82, 0.41, 1, 0);
  beam.name = 'storm-beam';
  group.add(beam, beam.target);
  const ahead = new THREE.Vector3();

  // Its light on the road: laid along the road itself, so that it goes round the bends, with no edge anywhere.
  const columns = BEAM_ACROSS.length;
  const lightShape = new THREE.BufferGeometry();
  lightShape.setAttribute('position', new THREE.BufferAttribute(new Float32Array(BEAM_ROWS * columns * 3), 3));
  const shades: number[] = [];
  const faces: number[] = [];
  for (let j = 0; j < BEAM_ROWS; j++) {
    const run = j / (BEAM_ROWS - 1);
    const along = smooth(run, 0, 0.12) * (1 - smooth(run, 0.3, 1));
    for (let i = 0; i < columns; i++) {
      const lit = along * (1 - BEAM_ACROSS[i]! ** 2) ** 1.5;
      shades.push(lit, lit * 0.93, lit * 0.8);
      if (j && i) faces.push((j - 1) * columns + i - 1, (j - 1) * columns + i, j * columns + i - 1, (j - 1) * columns + i, j * columns + i, j * columns + i - 1);
    }
  }
  lightShape.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
  lightShape.setIndex(faces);
  const lightLook = new THREE.MeshBasicMaterial({ color: 0x585040, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12 });
  const pool = new THREE.Mesh(lightShape, lightLook);
  pool.name = 'storm-pool';
  pool.frustumCulled = false;
  pool.renderOrder = 5;
  group.add(pool);
  geometries.push(lightShape);
  materials.push(lightLook);
  const layBeam = (from: number) => {
    const at = lightShape.getAttribute('position');
    for (let j = 0; j < BEAM_ROWS; j++) {
      const run = j / (BEAM_ROWS - 1);
      const along = from + run * BEAM_REACH;
      const centre = frame.pointAt(Math.min(along, frame.total));
      const y = frame.heightAtAlong(Math.min(along, frame.total)) + 0.09;
      const half = 2.2 + 3.6 * run;
      for (let i = 0; i < columns; i++) {
        const off = BEAM_ACROSS[i]! * half;
        at.setXYZ(j * columns + i, centre.x - centre.tz * off, y, centre.z + centre.tx * off);
      }
    }
    at.needsUpdate = true;
  };

  // The water a car throws up: from each side's wheels a fan of fine drops and a soft mist.
  const DROPS = lite ? 180 : 420;
  const MIST = lite ? 14 : 30;
  const softMap = picture(glowSpot, false);
  const thrownPoints = (name: string, count: number, size: number, colour: number) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    const material = new THREE.PointsMaterial({ ...(softMap ? { map: softMap } : {}), color: colour, size, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const points = new THREE.Points(geometry, material);
    points.name = name;
    points.visible = false;
    points.frustumCulled = false;
    // Over the water it comes out of.
    points.renderOrder = 6;
    group.add(points);
    geometries.push(geometry);
    materials.push(material);
    return { points, geometry, material };
  };
  const spray = thrownPoints('storm-spray', DROPS, 0.12, 0xd2ddf0);
  const fog = thrownPoints('storm-spray-mist', MIST, 1.6, 0x8b98b4);
  const scatterOf = (i: number, k: number) => {
    const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
    return x - Math.floor(x);
  };
  let thrown: { at: Vec3; way: { tx: number; tz: number }; ground: number; since: number } | null = null;
  const fly = (t: number) => {
    const { at: from, way, ground } = thrown!;
    const put = (points: typeof spray, count: number, spot: (i: number, side: number) => readonly [out: number, up: number, on: number]) => {
      const at = points.geometry.getAttribute('position');
      for (let i = 0; i < count; i++) {
        const side = i % 2 ? 1 : -1;
        const [out, up, on] = spot(i, side);
        at.setXYZ(i, from.x - way.tz * side * out + way.tx * on, ground + up, from.z + way.tx * side * out + way.tz * on);
      }
      at.needsUpdate = true;
      points.points.visible = true;
    };
    put(spray, DROPS, (i) => {
      const age = Math.max(0, t - scatterOf(i, 4) * 0.2);
      return [0.85 + (0.8 + 4.6 * scatterOf(i, 1)) * age, Math.max(0, 0.1 + (1 + 4.2 * scatterOf(i, 2)) * age - 6 * age * age), (scatterOf(i, 3) - 0.65) * 5 * age - scatterOf(i, 5) * 0.8];
    });
    put(fog, MIST, (i) => [0.9 + (0.3 + 2.4 * scatterOf(i, 1)) * t, 0.25 + 1.5 * scatterOf(i, 2) * t, (scatterOf(i, 3) - 0.7) * (1 + 3 * t)]);
    const left = 1 - t / BURST_SECONDS;
    // The water stays bright for most of its flight and goes out at the end.
    spray.material.opacity = 0.9 * Math.sqrt(left);
    fog.material.opacity = 0.4 * Math.sqrt(left);
  };

  const cloud = createClouds(numbers(picture(clouds, true, 256)));
  group.add(cloud.mesh);
  geometries.push(cloud.geometry);
  materials.push(cloud.material);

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
      const here = frame.nearest(eye.x, eye.z);
      level = frame.heightAt(here);
      layBeam(frame.cum[here.i]! + (frame.cum[here.i + 1]! - frame.cum[here.i]!) * here.t + NOSE);
      camera.getWorldDirection(ahead).setY(0).normalize();
      // From over the car, which the camera follows about 11 m behind.
      beam.position.set(eye.x + ahead.x * 8, level + 6.5, eye.z + ahead.z * 8);
      beam.target.position.set(eye.x + ahead.x * 36, level, eye.z + ahead.z * 36);
      rain.update(camera, now);
      ringMap?.offset.set(0, (now * 0.6) % 1);
      bounce(now);
      puddles.forEach((spot, i) => {
        const away = Math.hypot(spot.position.x - eye.x, spot.position.z - eye.z);
        spot.visible = away < PUDDLE_REACH;
        wetShines[i]!.opacity = 0.14 + 0.82 * smooth(away, 16, 46);
      });
      gate.visible = Math.hypot(gate.position.x - eye.x, gate.position.z - eye.z) < 220;
      const flash = flashAt(now - struck, reducedMotion);
      sky.intensity = flash * 1.1;
      cloud.uniforms.uFlash.value = flash;
      cloud.uniforms.uTime.value = reducedMotion ? 0 : now % 1000;
      const age = thrown ? now - thrown.since : Infinity;
      if (age >= 0 && age < BURST_SECONDS) fly(age);
      else spray.points.visible = fog.points.visible = false;
    },
    lightning(now) {
      if (now - struck >= FLASH_GAP_SECONDS) struck = now;
    },
    splash(at, now) {
      const hit = frame.nearest(at.x, at.z);
      const way = frame.pointAt(frame.cum[hit.i]! + (frame.cum[hit.i + 1]! - frame.cum[hit.i]!) * hit.t);
      thrown = { at, way, ground: surfaceYAt(course, at.x, at.z) ?? frame.heightAt(hit), since: now };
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
