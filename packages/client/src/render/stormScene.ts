import { ROAD_WIDTH, routeFrame, type BuiltCourse, type Vec3 } from '@lodgy/shared';
import * as THREE from 'three';
import type { Look } from './conditions';
import { caustic, glowSpot } from './riadFront';
import { createRainFall } from './rainFall';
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

// Night and rain: the headlights and a little of the sky, gone into the murk at 60 m.
export function stormLook(look: Look): Look {
  return {
    ...look, sky: 0x0c1220, sunColour: 0x8fa3d6, sunIntensity: 0.14, ambient: 0.32, environmentIntensity: 0.16, backgroundIntensity: 0.1, hdriBackground: false, exposure: 1, rain: false, headlights: true, playerLights: false,
    fog: { colour: 0x0c1220, near: 14, far: 66 },
  };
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
  const water = new THREE.MeshStandardMaterial({ color: 0x0b1626, roughness: 0.04, metalness: 0.7, transparent: true, opacity: 0.8, emissive: 0x0a1830, depthWrite: false });
  water.name = 'storm-water';
  materials.push(water);
  const ringMap = picture(rings);
  ringMap?.repeat.set(5, 4);
  const sheenMap = picture(caustic);
  const ripple = shine('storm-ripple', ringMap, 0x9fc4ff, ringMap ? 0.35 : 0);
  const sheen = shine('storm-sheen', sheenMap, 0x4a78c8, sheenMap ? 0.5 : 0);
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
    for (const [k, material] of [water, sheen, ripple].entries()) {
      const mesh = new THREE.Mesh(shape, material);
      mesh.position.y = 0.025 + k * 0.006;
      mesh.renderOrder = 1 + k;
      spot.add(mesh);
    }
    spot.position.set(middle.x, frame.heightAtAlong(along), middle.z);
    spot.rotation.y = yaw;
    group.add(spot);
    return spot;
  });

  // The villa's gate across the road's end: pillars, an arch, the leaves open, lit windows either side.
  const gate = new THREE.Group();
  gate.name = 'storm-gate';
  const make = (name: string, colour: number, more: THREE.MeshStandardMaterialParameters = {}) => {
    const material = new THREE.MeshStandardMaterial({ color: colour, roughness: 0.8, ...more });
    material.name = name;
    materials.push(material);
    return material;
  };
  const m = {
    wall: make('storm-wall', 0xc98a63, { emissive: 0x24120a }),
    trim: make('storm-trim', 0xe8d4b4, { emissive: 0x2a2014 }),
    iron: make('storm-iron', 0x1a1614, { metalness: 0.6, roughness: 0.4 }),
    // Seen from farther off than the wall round them.
    glow: make('storm-glow', 0xffe2a8, { emissive: 0xffa640, emissiveIntensity: 2, fog: false }),
  };
  const kit = new Kit(true);
  const half = ROAD_WIDTH / 2 + 0.6;
  for (const side of [-1, 1]) {
    kit.box(m.wall, 0.9, 4.4, 0.9, side * (half + 0.45), 0, 0);
    kit.box(m.trim, 1.1, 0.25, 1.1, side * (half + 0.45), 4.4, 0);
    kit.ball(m.glow, 0.24, side * (half + 0.45), 4.95, 0);
    kit.box(m.wall, 9, 3, 0.5, side * (half + 5.4), 0, 0);
    kit.box(m.trim, 9, 0.18, 0.65, side * (half + 5.4), 3, 0);
    for (let k = 0; k < 3; k++) {
      const x = side * (half + 2.6 + k * 2.6);
      kit.box(m.glow, 0.8, 1.1, 0.06, x, 1.1, 0.27);
      kit.box(m.iron, 0.06, 1.1, 0.04, x, 1.1, 0.31);
      kit.box(m.iron, 0.8, 0.06, 0.04, x, 1.62, 0.31);
    }
    kit.with(side * half, 0, 0, side * 1.25, () => {
      for (let k = 0; k <= 10; k++) kit.rod(m.iron, 0.025, [-side * k * (half / 10), 0.1, 0], [-side * k * (half / 10), 2.6 + Math.sin((k / 10) * Math.PI * 0.5) * 0.7, 0], 5);
      for (const y of [0.3, 1.5, 2.5]) kit.rod(m.iron, 0.035, [0, y, 0], [-side * half, y, 0], 5);
    });
  }
  const arch = new THREE.TorusGeometry(half + 0.45, 0.22, 6, 24, Math.PI).scale(1, 0.4, 1);
  kit.add(m.trim, arch, 0, 4.5, 0);
  kit.ball(m.glow, 0.3, 0, 4.5 + (half + 0.45) * 0.4 - 0.45, 0);
  kit.flush(gate);
  const halo = shine('storm-halo', picture(glowSpot, false), 0xffa040, 0.5);
  halo.fog = false;
  const haloShape = new THREE.PlaneGeometry(14, 7);
  geometries.push(haloShape);
  const glow = new THREE.Mesh(haloShape, halo);
  glow.position.set(0, 2.6, 0.6);
  gate.add(glow);
  const end = frame.pointAt(frame.total - 4);
  gate.position.set(end.x, frame.heightAtAlong(frame.total - 4), end.z);
  // Its lit side faces whoever comes.
  gate.rotation.y = Math.atan2(-end.tx, -end.tz);
  group.add(gate);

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
      rain.update(camera, now);
      ringMap?.offset.set(0, (now * 0.6) % 1);
      sheenMap?.offset.set((now * 0.07) % 1, (now * 0.11) % 1);
      for (const spot of puddles) spot.visible = Math.hypot(spot.position.x - eye.x, spot.position.z - eye.z) < PUDDLE_REACH;
      gate.visible = Math.hypot(gate.position.x - eye.x, gate.position.z - eye.z) < 130;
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
      gate.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (mesh.isMesh && mesh.name.startsWith('villa-')) mesh.geometry.dispose();
      });
      for (const thing of [...geometries, ...materials, ...textures]) thing.dispose();
      group.removeFromParent();
    },
  };
}
