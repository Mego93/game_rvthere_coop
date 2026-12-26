import {
  LANES_GATES, LANES_GROCERY, LANES_VEHICLES, LANES_VILLA_GATE, LANES_WALLS, lanesOutside, terrainHeightAt, type BuiltCourse,
} from '@lodgy/shared';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { grain, Pieces } from './lanesLand';
import { STRETCHES, stretchAt, type Feature, type Stretch } from './lanesStretches';
import { hasModel, instantiate } from './models';
import { seeded } from './villaKit';

// What stands and hangs along the walls. Everything a friend could walk into stays within REACH of a wall's middle.
export const REACH = 0.72;
// m out from a wall's middle to the face things are fixed on.
const FACE = 0.37;
const WALL_TOP = 2.82;
const SLOT = 2.1;
// Washing, faded by the sun.
const CLOTH = ['#e8e2d2', '#d9cbb0', '#8b7a8e', '#7d8570', '#56749c', '#b0584c', '#cfa45c'];

export interface Slot {
  // On the wall's middle line.
  x: number;
  z: number;
  // Toward the lane.
  nx: number;
  nz: number;
  stretch: number;
}

// Places along every wall that has open ground before it, clear of the vehicles and the gates.
export function wallSlots(): Slot[] {
  const taken = [...LANES_VEHICLES.map((v) => ({ ...v, keep: 4.6 })), ...LANES_GATES.map((g) => ({ ...g, keep: 2.2 })), { ...LANES_GROCERY, keep: 3.6 }, { ...LANES_VILLA_GATE, keep: 4 }];
  const slots: Slot[] = [];
  for (const wall of LANES_WALLS) {
    const [dx, dz] = [Math.sin(wall.yaw), Math.cos(wall.yaw)];
    const count = Math.floor(wall.length / SLOT);
    for (let i = 0; i < count; i++) {
      const along = (i + 0.5 - count / 2) * SLOT;
      const [x, z] = [wall.x + dx * along, wall.z + dz * along];
      const side = lanesOutside(x + dz, z - dx) < lanesOutside(x - dz, z + dx) ? 1 : -1;
      const [nx, nz] = [dz * side, -dx * side];
      if (lanesOutside(x + nx * 1.1, z + nz * 1.1) > -0.3) continue;
      if (x < -78 || taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.keep)) continue;
      slots.push({ x, z, nx, nz, stretch: stretchAt(x + nx * 2, z + nz * 2) });
    }
  }
  return slots;
}

// Washing by its outline, hanging down from y = 0: a shirt, trousers, a long sheet, a towel.
const HUNG: readonly (readonly (readonly [number, number])[])[] = [
  [[-0.14, 0], [-0.36, -0.1], [-0.3, -0.24], [-0.19, -0.19], [-0.2, -0.6], [0.2, -0.6], [0.19, -0.19], [0.3, -0.24], [0.36, -0.1], [0.14, 0]],
  [[-0.18, 0], [-0.23, -0.72], [-0.07, -0.72], [0, -0.24], [0.07, -0.72], [0.23, -0.72], [0.18, 0]],
  [[-0.34, 0], [-0.36, -0.68], [-0.12, -0.72], [0.12, -0.67], [0.36, -0.71], [0.34, 0]],
  [[-0.18, 0], [-0.19, -0.46], [0.19, -0.46], [0.18, 0]],
];
const hung = (outline: (typeof HUNG)[number], size: number) =>
  new THREE.ShapeGeometry(new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x * size, y * size))));

// A round soft dot for the halos.
function dot(): THREE.DataTexture {
  const size = 32;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const fade = Math.max(0, 1 - Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2)) ** 1.6;
      data.set([255, 255, 255, Math.round(255 * fade)], (y * size + x) * 4);
    }
  const texture = new THREE.DataTexture(data, size, size);
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

interface Copy {
  key: string;
  // Longest side, or height when `tall`.
  size: number;
  tall?: true;
  // The most it may take out from the wall.
  depth: number;
  matrix: THREE.Matrix4;
}

export interface LanesDress {
  group: THREE.Group;
  // How often each thing was set up, by stretch name.
  counts: Record<string, Partial<Record<Feature, number>>>;
  // The washing stirs.
  update(now: number): void;
  dispose(): void;
}

export function buildLanesDress(course: BuiltCourse, lite: boolean): LanesDress {
  const random = seeded(311);
  const group = new THREE.Group();
  group.name = 'lanes-dress';
  const counts: LanesDress['counts'] = {};
  const solid = new Map<string, Pieces>();
  const glow = new Pieces();
  const water = new Pieces();
  const halos: number[] = [];
  const haloTints: number[] = [];
  const copies: Copy[] = [];
  const height = (x: number, z: number) => terrainHeightAt(course, x, z) ?? 0;
  const quarter = (x: number, z: number): Pieces => {
    const key = `${x > 0 ? 1 : 0}${z > 0 ? 1 : 0}`;
    let found = solid.get(key);
    if (!found) solid.set(key, (found = new Pieces(true)));
    return found;
  };
  // x along the wall, y up from the ground before it, z out toward the lane from the wall's middle.
  const frameOf = (slot: Slot, lift = 0): THREE.Matrix4 =>
    new THREE.Matrix4()
      .makeBasis(new THREE.Vector3(slot.nz, 0, -slot.nx), new THREE.Vector3(0, 1, 0), new THREE.Vector3(slot.nx, 0, slot.nz))
      .setPosition(slot.x, height(slot.x + slot.nx * 0.5, slot.z + slot.nz * 0.5) + lift, slot.z);
  const euler = (x = 0, y = 0, z = 0) => new THREE.Euler(x, y, z);

  const halo = (frame: THREE.Matrix4, x: number, y: number, z: number, hex: string) => {
    halos.push(...new THREE.Vector3(x, y, z).applyMatrix4(frame).toArray());
    haloTints.push(...new THREE.Color(hex).toArray());
  };
  const copy = (frame: THREE.Matrix4, key: string, size: number, x: number, y: number, z: number, turn: number, depth: number, tall?: true) => {
    const matrix = frame.clone().multiply(new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z));
    copies.push({ key, size, depth, matrix, ...(tall ? { tall } : {}) });
  };

  const build: Record<Feature, (p: Pieces, f: THREE.Matrix4, s: Stretch, slot: Slot) => void> = {
    plain: () => {},
    door: (p, _f, s) => {
      p.box('#d9b48c', 1.34, 0.2, 0.16, 0, 2.06, FACE, 0.07);
      for (const x of [-0.6, 0.6]) p.box('#d9b48c', 0.18, 2.1, 0.14, x, -0.05, FACE, 0.06);
      p.add(new THREE.TorusGeometry(0.56, 0.085, lite ? 5 : 8, lite ? 10 : 18, Math.PI), '#d9b48c', 0, 2.18, FACE + 0.03);
      p.add(new THREE.CircleGeometry(0.52, 18, 0, Math.PI), s.door, 0, 2.2, FACE + 0.06);
      for (let k = 0; k < 5; k++) p.box(s.door, 0.19, 2.02, 0.07, -0.4 + k * 0.2, 0, FACE + 0.02, 0.025);
      for (const y of [0.45, 1.05, 1.65]) for (let k = 0; k < 5; k++) p.add(new THREE.SphereGeometry(0.022, 5, 3), '#c9b48a', -0.4 + k * 0.2, y, FACE + 0.075);
      p.add(new THREE.TorusGeometry(0.07, 0.016, lite ? 4 : 6, lite ? 8 : 12), '#c9b48a', 0.12, 1.2, FACE + 0.08);
      p.box('#a8876a', 1.4, 0.16, 0.3, 0, -0.07, FACE + 0.1, 0.05);
    },
    window: (p, f, s) => {
      p.box('#d9b48c', 0.86, 0.9, 0.12, 0, 1.45, FACE - 0.01, 0.05);
      glow.within(f).box('#b9783c', 0.6, 0.66, 0.02, 0, 1.57, FACE + 0.055, 0.01);
      for (let k = -2; k <= 2; k++) p.add(new THREE.CylinderGeometry(0.012, 0.012, 0.66, 5), '#22201e', k * 0.12, 1.9, FACE + 0.09);
      for (const y of [1.72, 2.08]) p.add(new THREE.CylinderGeometry(0.012, 0.012, 0.6, 5), '#22201e', 0, y, FACE + 0.09, euler(0, 0, Math.PI / 2));
      for (const side of [-1, 1]) p.box(s.door, 0.3, 0.7, 0.04, side * 0.56, 1.55, FACE + 0.07, 0.015, euler(0, side * 0.5));
      p.box('#a8876a', 0.96, 0.09, 0.2, 0, 1.38, FACE + 0.04, 0.03);
      halo(f, 0, 1.9, FACE + 0.2, '#6b4220');
    },
    lantern: (p, f) => {
      p.box('#22201e', 0.05, 0.05, 0.28, 0, 2.3, FACE + 0.1, 0.015);
      p.add(new THREE.ConeGeometry(0.14, 0.12, 6), '#22201e', 0, 2.3, FACE + 0.22);
      for (let k = 0; k < 4; k++) p.add(new THREE.CylinderGeometry(0.008, 0.008, 0.26, 4), '#22201e', Math.cos(k * 1.57 + 0.79) * 0.085, 2.11, FACE + 0.22 + Math.sin(k * 1.57 + 0.79) * 0.085);
      p.add(new THREE.ConeGeometry(0.1, 0.07, 6), '#22201e', 0, 1.95, FACE + 0.22, euler(Math.PI));
      glow.within(f).add(new THREE.SphereGeometry(0.068, 10, 8).scale(1, 1.4, 1), '#ffbe68', 0, 2.11, FACE + 0.22);
      halo(f, 0, 2.11, FACE + 0.22, '#a5662a');
    },
    bulb: (p, f) => {
      p.add(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 4), '#1d1b1a', 0, 2.55, FACE + 0.04);
      p.add(new THREE.CylinderGeometry(0.035, 0.035, 0.07, 8), '#3a3634', 0, 2.29, FACE + 0.06);
      glow.within(f).add(new THREE.SphereGeometry(0.06, 10, 8), '#ffd690', 0, 2.21, FACE + 0.06);
      halo(f, 0, 2.21, FACE + 0.12, '#9a7030');
    },
    bougainvillea: (p, _f, s) => {
      const flower = new THREE.Color(s.flower);
      const count = lite ? 90 : 260;
      for (let i = 0; i < count; i++) {
        const t = random();
        const over = random() < 0.35;
        const spread = 0.35 + 0.75 * t;
        const x = (random() - 0.5) * 1.9 * spread;
        const y = over ? WALL_TOP + random() * 0.45 - Math.abs(x) * 0.15 : 1.5 + Math.sqrt(t) * 1.4;
        const z = over ? (random() - 0.5) * 0.7 : FACE + 0.02 + random() * 0.14;
        const hex = random() < 0.3 + 0.45 * t ? flower.clone().multiplyScalar(0.75 + random() * 0.45) : new THREE.Color(random() < 0.5 ? '#2f6b2a' : '#40792f');
        p.add(new THREE.CircleGeometry(0.05 + random() * 0.04, 6).scale(1.25, 1, 1), `#${hex.getHexString()}`, x, y, z, euler(random() - 0.5, random() - 0.5, random() * 3.1));
      }
      for (const x of [-0.3, 0.15]) {
        const stem = new THREE.CatmullRomCurve3([new THREE.Vector3(x, -0.05, FACE), new THREE.Vector3(x * 0.4, 0.9, FACE + 0.03), new THREE.Vector3(x * 1.3, 1.8, FACE), new THREE.Vector3(x * 0.5, 2.8, FACE + 0.02)]);
        p.add(new THREE.TubeGeometry(stem, lite ? 6 : 10, 0.022, lite ? 3 : 4), '#4a3524', 0, 0, 0);
      }
    },
    pear: (_p, f) => {
      // Behind the wall, tall enough to show over it.
      copy(f, 'decor.cactus.pear', 3.5 + random() * 0.6, (random() - 0.5) * 0.6, 0.2, -1.15, random() * 6.3, 3, true);
    },
    jars: (_p, f) => {
      copy(f, 'decor.camp.jarTall', 0.82, -0.35, 0, FACE + 0.17, random() * 6.3, 0.34, true);
      copy(f, 'decor.camp.jarVase', 0.6, 0.15, 0, FACE + 0.17, random() * 6.3, 0.34, true);
      if (random() < 0.6) copy(f, 'decor.camp.jarTall', 0.55, 0.55, 0, FACE + 0.13, random() * 6.3, 0.26, true);
    },
    pots: (p, f) => {
      for (const y of [0.55, 1.15]) p.box('#6e4a2e', 1.7, 0.06, 0.3, 0, y, FACE + 0.09, 0.02);
      for (let k = 0; k < 4; k++) {
        copy(f, 'souk.pottery', 0.34 + random() * 0.16, -0.62 + k * 0.42, 0.61, FACE + 0.1, random() * 6.3, 0.28);
        if (k % 2 === 0) copy(f, 'souk.pottery', 0.3 + random() * 0.1, -0.5 + k * 0.45, 1.21, FACE + 0.1, random() * 6.3, 0.26);
        else copy(f, 'decor.camp.jarVase', 0.34, -0.55 + k * 0.4, 0, FACE + 0.14, random() * 6.3, 0.28, true);
      }
    },
    sacks: (_p, f) => {
      copy(f, 'decor.camp.sack', 0.66, -0.36, 0, FACE + 0.16, 0.2, 0.34);
      copy(f, 'decor.camp.sack', 0.66, 0.34, 0, FACE + 0.16, -0.4, 0.34);
      copy(f, 'decor.camp.sack', 0.58, 0, 0.42, FACE + 0.14, 1.4, 0.3);
    },
    bricks: (p) => {
      for (let row = 0; row < 6; row++)
        for (let k = 0; k < 5 - Math.floor(row / 2); k++)
          p.box(['#b5522f', '#c2603a', '#a5482c'][(row + k) % 3]!, 0.28, 0.12, 0.26, -0.6 + k * 0.3 + (row % 2) * 0.14 + (random() - 0.5) * 0.04, row * 0.125 - 0.02, FACE + 0.12, 0.012, euler(0, (random() - 0.5) * 0.14));
      p.add(new THREE.SphereGeometry(0.3, lite ? 7 : 10, lite ? 4 : 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.5, 0.55, 0.55), '#a89a82', 0.9, -0.02, FACE + 0.1);
    },
    bicycle: (_p, f) => copy(f, 'souk.bicycle', 1.7, 0, 0, FACE + 0.15, 0, 0.3),
    moped: (_p, f) => copy(f, 'decor.moped', 1.65, 0, 0, FACE + 0.17, 0, 0.34),
    handcart: (_p, f) => copy(f, 'decor.camp.handcart', 1.7, 0, 0, FACE + 0.17, 0, 0.34),
    trough: (p, f) => {
      p.box('#b9a58c', 1.6, 0.5, 0.34, 0, -0.04, FACE + 0.16, 0.07);
      p.box('#cbb89c', 1.7, 0.1, 0.1, 0, 0.44, FACE + 0.29, 0.035);
      water.within(f).box('#35586a', 1.45, 0.02, 0.22, 0, 0.45, FACE + 0.13, 0.008);
      for (let k = 0; k < 7; k++)
        for (let row = 0; row < 3; row++) p.box((k + row) % 2 ? '#2f7a8a' : '#e8e0cc', 0.2, 0.2, 0.03, -0.63 + k * 0.21, 0.62 + row * 0.21, FACE, 0.008);
      p.add(new THREE.CylinderGeometry(0.025, 0.025, 0.2, 8), '#8a7a5a', 0, 0.86, FACE + 0.09, euler(Math.PI / 2));
      p.add(new THREE.SphereGeometry(0.035, 8, 6), '#8a7a5a', 0, 0.86, FACE + 0.19);
    },
    washing: (p, _f, _s, slot) => {
      // A line over the lane to the other wall.
      let across = 2;
      while (across < 12 && lanesOutside(slot.x + slot.nx * across, slot.z + slot.nz * across) < 0) across += 0.2;
      const sag = (t: number) => 3.38 - Math.sin(t * Math.PI) * 0.14;
      for (const z of [0, across]) p.add(new THREE.CylinderGeometry(0.025, 0.03, 0.75, 5), '#5a4030', 0, 3.05, z);
      for (let k = 0; k < 8; k++) {
        const [a, b] = [k / 8, (k + 1) / 8];
        const rise = sag(b) - sag(a);
        const run = across / 8;
        p.add(new THREE.CylinderGeometry(0.008, 0.008, Math.hypot(run, rise), 4), '#d8cdb8', 0, (sag(a) + sag(b)) / 2, ((a + b) / 2) * across, euler(Math.atan2(run, rise)));
      }
      for (let z = 0.8; z < across - 0.6; z += 0.72 + random() * 0.3) {
        const cloth = hung(HUNG[Math.floor(random() * HUNG.length)]!, 0.9 + random() * 0.25);
        const at = cloth.getAttribute('position');
        for (let i = 0; i < at.count; i++) at.setZ(i, Math.sin(at.getX(i) * 19 + z * 3) * 0.04 * -at.getY(i));
        cloth.computeVertexNormals();
        cloth.setAttribute('sway', new THREE.BufferAttribute(Float32Array.from({ length: at.count }, (_, i) => -at.getY(i) * 0.14), 1));
        p.add(cloth, CLOTH[Math.floor(random() * CLOTH.length)]!, 0, sag(z / across), z, euler(0, Math.PI / 2));
      }
    },
    dog: (p) => {
      // Curled up asleep, nose to tail.
      const ball = (hex: string, r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => p.add(new THREE.SphereGeometry(r, lite ? 9 : 14, lite ? 6 : 10).scale(sx, sy, sz), hex, x, y, z);
      const [coat, dark] = ['#b98a52', '#6e4a2c'];
      ball(coat, 0.2, -0.08, 0.14, FACE + 0.14, 1.45, 0.75, 0.9);
      ball(coat, 0.15, -0.28, 0.15, FACE + 0.13, 1, 0.95, 0.95);
      ball(coat, 0.11, 0.24, 0.11, FACE + 0.19, 1.1, 0.9, 1);
      ball('#d8b488', 0.06, 0.36, 0.08, FACE + 0.22, 1.3, 0.8, 0.85);
      ball('#1d1a18', 0.024, 0.43, 0.085, FACE + 0.225);
      for (const z of [0.12, 0.27]) p.add(new THREE.ConeGeometry(0.045, 0.11, 7).scale(1, 1, 0.5), dark, 0.2, 0.2, FACE + z, euler(0, 0, 0.9));
      p.add(new THREE.TorusGeometry(0.17, 0.035, lite ? 5 : 8, lite ? 8 : 14, 2.4), coat, -0.14, 0.05, FACE + 0.14, euler(Math.PI / 2, 0, -0.4));
      for (const x of [0.12, 0.22]) p.add(new THREE.CapsuleGeometry(0.033, 0.16, lite ? 2 : 4, lite ? 5 : 8), coat, x, 0.035, FACE + 0.27, euler(0, 0, Math.PI / 2));
    },
    cat: (_p, f) => copy(f, 'souk.cat-asleep', 0.6, (random() - 0.5) * 0.7, WALL_TOP - 0.05, 0.02, random() * 6.3, 0.6),
    plaster: (p) => {
      // Plaster fallen away to the bricks beneath.
      const patch = new THREE.CircleGeometry(0.62, 11);
      const at = patch.getAttribute('position');
      for (let i = 1; i < at.count; i++) {
        const r = 0.65 + random() * 0.55;
        at.setXY(i, at.getX(i) * r, at.getY(i) * r);
      }
      const y = 1.1 + random() * 0.7;
      p.add(patch, '#7d4a32', 0, y, FACE + 0.035);
      for (let row = -3; row <= 2; row++)
        for (let k = -2; k <= 1; k++) p.box('#a8603f', 0.19, 0.08, 0.03, k * 0.22 + (row % 2) * 0.11 + 0.1, y + row * 0.11, FACE + 0.035, 0.012);
    },
    straw: (p) => {
      const count = lite ? 34 : 70;
      for (let i = 0; i < count; i++)
        p.add(new THREE.ConeGeometry(0.018, 0.3 + random() * 0.3, 3), random() < 0.5 ? '#c9a95a' : '#a98a40', (random() - 0.5) * 1.8, WALL_TOP + 0.08 + random() * 0.08, (random() - 0.5) * 0.5, euler((random() - 0.5) * 2, 0, (random() - 0.5) * 2.4));
      for (let i = 0; i < 4; i++) p.add(new THREE.ConeGeometry(0.02, 0.45, 3), '#c9a95a', (random() - 0.5) * 1.2, 0.02, FACE + 0.12, euler(Math.PI / 2, 0, random() * 6));
    },
  };

  const turns = STRETCHES.map(() => 0);
  wallSlots().forEach((slot, index) => {
    // A phone sets up two places of three.
    if (lite && index % 3 === 2) return;
    const stretch = STRETCHES[slot.stretch]!;
    const feature = stretch.features[turns[slot.stretch]!++ % stretch.features.length]!;
    const tally = (counts[stretch.name] ??= {});
    tally[feature] = (tally[feature] ?? 0) + 1;
    const frame = frameOf(slot);
    const pieces = quarter(slot.x, slot.z).within(frame);
    build[feature](pieces, frame, stretch, slot);
    // Stones at the foot of the wall, here and there.
    for (let i = 0; i < (lite ? 1 : 4); i++)
      pieces.within(frame).add(new THREE.IcosahedronGeometry(0.04 + random() * 0.07, 0).scale(1.3, 0.6, 1), random() < 0.5 ? '#8a6f58' : '#a18a70', (random() - 0.5) * SLOT, 0.02, FACE + 0.02 + random() * 0.18, euler(0, random() * 6, 0));
  });

  // Ruts and puddles down the middle of each stretch, following the ground.
  const flat = (pieces: Pieces, geometry: THREE.BufferGeometry, hex: string, lift: number) => {
    const at = geometry.getAttribute('position');
    for (let i = 0; i < at.count; i++) at.setY(i, height(at.getX(i), at.getZ(i)) + lift + at.getY(i));
    geometry.computeVertexNormals();
    pieces.within(new THREE.Matrix4()).add(geometry, hex, 0, 0, 0);
  };
  for (const { points } of STRETCHES)
    for (let i = 0; i + 1 < points.length; i++) {
      const [ax, az] = points[i]!;
      const [bx, bz] = points[i + 1]!;
      const length = Math.hypot(bx - ax, bz - az);
      const [ux, uz] = [(bx - ax) / length, (bz - az) / length];
      for (const side of [-0.75, 0.75]) {
        const steps = Math.ceil(length / 1.2);
        const ribbon = new THREE.PlaneGeometry(1, 1, 1, steps).rotateX(-Math.PI / 2);
        const at = ribbon.getAttribute('position');
        for (let v = 0; v < at.count; v++) {
          const along = (at.getZ(v) + 0.5) * length;
          const off = side + Math.sin(along * 0.35 + side) * 0.18 + at.getX(v) * (0.18 + 0.08 * grain(along, side));
          at.setXYZ(v, ax + ux * along - uz * off, 0, az + uz * along + ux * off);
        }
        flat(quarter(ax, az), ribbon, '#8c664a', 0.02);
      }
      for (let along = 4 + random() * 6; along < length; along += 9 + random() * 9) {
        const [off, turn] = [(random() - 0.5) * 2.4, random() * 6];
        const puddle = new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2);
        const at = puddle.getAttribute('position');
        const [rx, rz] = [0.3 + random() * 0.45, 0.2 + random() * 0.25];
        for (let v = 0; v < at.count; v++) {
          const rough = v === 0 ? 1 : 0.7 + 0.5 * Math.abs(Math.sin(v * 2.7 + turn));
          const [x, z] = [at.getX(v) * rx * rough, at.getZ(v) * rz * rough];
          at.setXYZ(v, ax + ux * along - uz * off + x * Math.cos(turn) - z * Math.sin(turn), 0, az + uz * along + ux * off + x * Math.sin(turn) + z * Math.cos(turn));
        }
        flat(water, puddle, '#4a4048', 0.03);
      }
    }

  const materials = [
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, side: THREE.DoubleSide }),
    new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }),
    // Water takes the sky's light.
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.4, side: THREE.DoubleSide, transparent: true, opacity: 0.75, depthWrite: false }),
  ] as const;
  // In the one mesh with everything else, so it costs no draw: each point moves as far as its `sway` says.
  const wind = { value: 0 };
  materials[0].onBeforeCompile = (shader) => {
    shader.uniforms.wind = wind;
    shader.vertexShader = `attribute float sway;\nuniform float wind;\n${shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += objectNormal * sway * sin(wind * 1.7 + position.x * 0.9 + position.z * 1.3);')}`;
  };
  materials[0].customProgramCacheKey = () => 'lanes-washing';
  for (const pieces of solid.values())
    if (!pieces.empty) {
      const mesh = pieces.mesh(materials[0], 'lanes-things');
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  group.add(glow.mesh(materials[1], 'lanes-small-lights'), water.mesh(materials[2], 'lanes-water'));
  const points = new THREE.BufferGeometry();
  points.setAttribute('position', new THREE.Float32BufferAttribute(halos, 3));
  points.setAttribute('color', new THREE.Float32BufferAttribute(haloTints, 3));
  const round = dot();
  const spark = new THREE.PointsMaterial({ size: 1.3, map: round, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
  const shine = new THREE.Points(points, spark);
  shine.name = 'lanes-halos';
  group.add(shine);

  // One draw for every copy of a model's part, wherever it stands.
  const byKey = new Map<string, Copy[]>();
  for (const each of copies) (byKey.get(each.key) ?? byKey.set(each.key, []).get(each.key)!).push(each);
  const instanced: THREE.InstancedMesh[] = [];
  for (const [key, list] of byKey) {
    if (!hasModel(key)) continue;
    const model = instantiate(key)!;
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const centre = box.getCenter(new THREE.Vector3());
    // Long side along the wall; stood on its middle.
    const turned = size.z > size.x ? Math.PI / 2 : 0;
    const [wide, deep] = turned ? [size.z, size.x] : [size.x, size.z];
    const stood = new THREE.Matrix4().makeRotationY(turned).multiply(new THREE.Matrix4().makeTranslation(-centre.x, -box.min.y, -centre.z));
    const placed = list.map((each) => {
      const scale = each.size / (each.tall ? size.y : Math.max(wide, deep));
      // Squashed where it would stand out too far.
      const squash = Math.min(1, each.depth / (deep * scale));
      return each.matrix.clone().multiply(new THREE.Matrix4().makeScale(scale, scale, scale * squash)).multiply(stood);
    });
    model.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      const made = new THREE.InstancedMesh(mesh.geometry, mesh.material, placed.length);
      placed.forEach((matrix, i) => made.setMatrixAt(i, matrix.clone().multiply(mesh.matrixWorld)));
      made.name = `lanes-copy-${key}`;
      made.receiveShadow = true;
      instanced.push(made);
      group.add(made);
    });
  }

  return {
    group,
    counts,
    update(now) {
      wind.value = now % 1000;
    },
    dispose() {
      for (const mesh of instanced) mesh.dispose();
      for (const object of group.children) if (!(object as THREE.InstancedMesh).isInstancedMesh) (object as THREE.Mesh).geometry.dispose();
      for (const material of materials) material.dispose();
      spark.dispose();
      round.dispose();
    },
  };
}

// Merged here so that a test can ask for every point at once.
export function dressPoints(group: THREE.Group): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const matrix = new THREE.Matrix4();
  group.traverse((object) => {
    const mesh = object as THREE.InstancedMesh;
    if (!mesh.isMesh) return;
    const at = mesh.geometry.getAttribute('position');
    for (let i = 0; i < (mesh.isInstancedMesh ? mesh.count : 1); i++) {
      const part = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: at.count * 3 }, (_, k) => at.getComponent(Math.floor(k / 3), k % 3)), 3));
      if (mesh.isInstancedMesh) {
        mesh.getMatrixAt(i, matrix);
        part.applyMatrix4(matrix);
      }
      parts.push(part);
    }
  });
  const out = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  return out;
}
