import {
  JAM_PAVEMENTS, JAM_STREET, QUARTER_ASPHALT, QUARTER_BAY, QUARTER_KERB, QUARTER_LAYBY, QUARTER_PARK, QUARTER_PARK_PATHS, QUARTER_PAVEMENTS, QUARTER_ROADS, QUARTER_ROUNDABOUTS, QUARTER_SIGNS, QUARTER_SOLIDS, QUARTER_TOWER, QUARTER_WORKS,
  quarterFloor, quarterHeight, quarterInside, type QuarterRect, type QuarterSign, type QuarterSolid,
} from '@lodgy/shared';
import * as THREE from 'three';
import type { QuarterBuild } from './quarterBuildings';
import { Face } from './quarterFacade';
import { FURNITURE, furniture } from './quarterPark';
import { FAR, NEAR, type QuarterKit, type QuarterMaterial } from './quarterKit';
import { signUv, streetPlate } from './quarterSigns';
import { seeded } from './soukDressing';

// The ground, everything on it that is not a building, and the green.

const GRADE_TURNS = [-230, -140, -90, -50, 100, 200];
const SPLIT = 20;
const MARK_LIFT = 0.012;
// Past white: the asphalt's picture is nearly black by itself.
const ROAD = new THREE.Color(1.22, 1.17, 1.24);
const PAINT = new THREE.Color(1.35, 1.33, 1.25);

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// The marks along a span where the ground must be cut: its ends, the turns of the grade and every SPLIT metres.
function cutsAlong(a: number, b: number, extra: readonly number[] = []): number[] {
  const marks = [a, b, ...extra.filter((m) => m > a && m < b)];
  for (let m = Math.ceil(a / SPLIT) * SPLIT; m < b; m += SPLIT) if (m > a) marks.push(m);
  return [...new Set(marks)].sort((p, q) => p - q);
}

// A level rectangle of ground, lifted `lift` above the street.
export function sheet(kit: QuarterKit, material: QuarterMaterial, x0: number, x1: number, z0: number, z1: number, lift: number, tint: number | THREE.Color): void {
  const xs = cutsAlong(x0, x1);
  const zs = cutsAlong(z0, z1, GRADE_TURNS);
  for (let j = 0; j + 1 < zs.length; j++) {
    const [a, b] = [zs[j]!, zs[j + 1]!];
    for (let i = 0; i + 1 < xs.length; i++) {
      const [c, d] = [xs[i]!, xs[i + 1]!];
      kit.polygon(material, [v(c, quarterHeight(b) + lift, b), v(d, quarterHeight(b) + lift, b), v(d, quarterHeight(a) + lift, a), v(c, quarterHeight(a) + lift, a)], tint);
    }
  }
}

// The rectangles' union as pieces that do not overlap.
export function disjoint(rects: readonly QuarterRect[]): QuarterRect[] {
  const xs = [...new Set(rects.flatMap((r) => [r.x0, r.x1]))].sort((a, b) => a - b);
  const zs = [...new Set(rects.flatMap((r) => [r.z0, r.z1]))].sort((a, b) => a - b);
  const out: QuarterRect[] = [];
  for (let j = 0; j + 1 < zs.length; j++) {
    let from: number | null = null;
    const cz = (zs[j]! + zs[j + 1]!) / 2;
    for (let i = 0; i < xs.length; i++) {
      const covered = i + 1 < xs.length && rects.some((r) => quarterInside(r, (xs[i]! + xs[i + 1]!) / 2, cz));
      if (covered) from ??= xs[i]!;
      else if (from !== null) {
        out.push({ id: `${out.length}`, x0: from, x1: xs[i]!, z0: zs[j]!, z1: zs[j + 1]! });
        from = null;
      }
    }
  }
  return out;
}

const onAsphalt = (x: number, z: number): boolean => QUARTER_ASPHALT.some((r) => quarterInside(r, x, z));
const onPavement = (x: number, z: number): boolean => QUARTER_PAVEMENTS.some((r) => quarterInside(r, x, z));
const nodeNear = (x: number, z: number, reach: number): boolean => Object.values(QUARTER_ROADS.nodes).some(([nx, nz]) => Math.hypot(x - nx, z - nz) < reach);

// What Wednesday changes in the street: the roadworks are gone and their way is laid.
export interface StreetPlan {
  asphalt: readonly QuarterRect[];
  pavements: readonly QuarterRect[];
  works: boolean;
}
const NIGHT: StreetPlan = { asphalt: QUARTER_ASPHALT, pavements: QUARTER_PAVEMENTS, works: true };
const JAM: StreetPlan = { asphalt: [...QUARTER_ASPHALT, JAM_STREET], pavements: JAM_PAVEMENTS, works: false };
export const streetPlan = (jam: boolean): StreetPlan => (jam ? JAM : NIGHT);

function ground(build: QuarterBuild, plan: StreetPlan): void {
  const { kit } = build;
  kit.tagged('flat', 'asphalt', () => {
    for (const r of disjoint(plan.asphalt)) sheet(kit, 'road', r.x0, r.x1, r.z0, r.z1, 0, ROAD);
  });
  kit.tagged('flat', 'pavement', () => {
    for (const r of plan.pavements) sheet(kit, 'pave', r.x0, r.x1, r.z0, r.z1, QUARTER_KERB, 0xd8ab90);
  });
  kit.tagged('flat', 'kerb', () => {
    kit.detail(NEAR, () => {
      for (const r of plan.pavements) {
        const edges = [
          { from: [r.x0, r.z0], to: [r.x1, r.z0], out: [0, -1] },
          { from: [r.x0, r.z1], to: [r.x1, r.z1], out: [0, 1] },
          { from: [r.x0, r.z0], to: [r.x0, r.z1], out: [-1, 0] },
          { from: [r.x1, r.z0], to: [r.x1, r.z1], out: [1, 0] },
        ] as const;
        for (const { from, to, out } of edges) {
          const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
          const n = Math.ceil(length / 1.1);
          for (let i = 0; i < n; i++) {
            const at = (t: number, inward: number): [number, number] => [from[0] + (to[0] - from[0]) * t - out[0] * inward, from[1] + (to[1] - from[1]) * t - out[1] * inward];
            const [mx, mz] = at((i + 0.5) / n, -0.3);
            if (!onAsphalt(mx, mz)) continue;
            const [ax, az] = at(i / n, 0);
            const [bx, bz] = at((i + 1) / n, 0);
            const [cx, cz] = at((i + 1) / n, 0.28);
            const [dx, dz] = at(i / n, 0.28);
            const painted = nodeNear(mx, mz, 26);
            const tint = painted ? (Math.floor((ax + az) / 1.1) % 2 ? 0xe9e2d6 : 0xb4332a) : 0xc8beb2;
            const top = QUARTER_KERB + 0.008;
            const corners = [v(ax, quarterHeight(az) + top, az), v(bx, quarterHeight(bz) + top, bz), v(cx, quarterHeight(cz) + top, cz), v(dx, quarterHeight(dz) + top, dz)];
            const face = [v(ax, quarterHeight(az), az), v(bx, quarterHeight(bz), bz), corners[1]!, corners[0]!];
            // Turned so that both face up and out whichever edge they are on.
            const flip = out[1] === -1 || out[0] === 1;
            kit.polygon('stone', flip ? [...corners].reverse() : corners, tint);
            kit.polygon('stone', flip ? [...face].reverse() : face, tint);
          }
        }
      }
    });
  });
}

// A painted stripe from one point to another.
function stripe(kit: QuarterKit, ax: number, az: number, bx: number, bz: number, width: number, tint: number | THREE.Color, lift = MARK_LIFT): void {
  const length = Math.hypot(bx - ax, bz - az);
  const [px, pz] = [(-(bz - az) / length) * (width / 2), ((bx - ax) / length) * (width / 2)];
  const at = (x: number, z: number) => v(x, quarterHeight(z) + lift, z);
  kit.polygon('decal', [at(ax + px, az + pz), at(bx + px, bz + pz), at(bx - px, bz - pz), at(ax - px, az - pz)], tint);
}

const inRoundabout = (x: number, z: number, grow = 0): boolean => QUARTER_ROUNDABOUTS.some((r) => Math.abs(x - r.x) <= r.half + grow && Math.abs(z - r.z) <= r.half + grow);

function markings(build: QuarterBuild): void {
  const { kit } = build;
  const white = PAINT;
  kit.tagged('flat', 'markings', () => {
    kit.detail(NEAR, () => {
      for (const e of QUARTER_ROADS.edges) {
        if (e.closed) continue;
        const [ax, az] = QUARTER_ROADS.nodes[e.from]!;
        const [bx, bz] = QUARTER_ROADS.nodes[e.to]!;
        const length = Math.hypot(bx - ax, bz - az);
        const [tx, tz] = [(bx - ax) / length, (bz - az) / length];
        const at = (s: number, side: number): [number, number] => [ax + tx * s - tz * side, az + tz * s + tx * side];
        const clear = (s: number, side: number) => {
          const [x, z] = at(s, side);
          return !nodeNear(x, z, e.width / 2 + 7) && !inRoundabout(x, z, 4);
        };
        for (let s = 2; s < length - 4; s += 7) if (clear(s, 0) && clear(s + 3, 0)) stripe(kit, ...at(s, 0), ...at(s + 3, 0), 0.14, white);
        for (const side of [-1, 1]) {
          const d = side * (e.width / 2 - 0.35);
          for (let s = 0; s < length - 4; s += 5) if (clear(s, d) && clear(s + 5, d)) stripe(kit, ...at(s, d), ...at(s + 5, d), 0.1, white);
        }
        // A crossing before each junction.
        for (const [end, dir] of [[0, 1], [length, -1]] as const) {
          const back = inRoundabout(...at(end, 0)) ? 19 + (end === 0 && e.from === 'bigRound' ? 6 : 0) : e.width / 2 + 3.5;
          const s = end + dir * back;
          if (length < back * 2 + 8 || inRoundabout(...at(s, 0), 1)) continue;
          for (let d = -e.width / 2 + 0.8; d <= e.width / 2 - 0.8; d += 1.05) stripe(kit, ...at(s - 1.3, d), ...at(s + 1.3, d), 0.5, white);
        }
      }
      // The ring of each roundabout, and the arrows that show which way round.
      for (const r of QUARTER_ROUNDABOUTS) {
        const ring = r.island + 0.6;
        for (let i = 0; i < 40; i++) {
          const a = (i / 40) * Math.PI * 2;
          const b = ((i + 1) / 40) * Math.PI * 2;
          stripe(kit, r.x + Math.cos(a) * ring, r.z + Math.sin(a) * ring, r.x + Math.cos(b) * ring, r.z + Math.sin(b) * ring, 0.16, white);
        }
        for (let i = 0; i < 4; i++) {
          // Anticlockwise seen from above, as traffic goes on the right.
          const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
          const [x, z] = [r.x + Math.cos(a) * r.lane, r.z + Math.sin(a) * r.lane];
          const [tx, tz] = [Math.sin(a), -Math.cos(a)];
          const at = (s: number, side: number) => v(x + tx * s - tz * side, quarterHeight(z + tz * s + tx * side) + MARK_LIFT, z + tz * s + tx * side);
          stripe(kit, x - tx * 1.6, z - tz * 1.6, x + tx * 0.4, z + tz * 0.4, 0.18, white);
          kit.polygon('decal', [at(1.7, 0), at(0.3, -0.55), at(0.3, 0.55)], white);
        }
      }
      // The parking space: a box, hatched ends and a great P.
      const { x, z, length, width } = QUARTER_BAY;
      for (const side of [-1, 1]) stripe(kit, x - length / 2, z + (side * width) / 2, x + length / 2, z + (side * width) / 2, 0.14, 0x5a9bff);
      for (const side of [-1, 1]) stripe(kit, x + (side * length) / 2, z - width / 2, x + (side * length) / 2, z + width / 2, 0.14, 0x5a9bff);
      const p = (dx0: number, dz0: number, dx1: number, dz1: number) => stripe(kit, x + dx0, z + dz0, x + dx1, z + dz1, 0.2, 0x5a9bff);
      p(-0.35, 0.8, -0.35, -0.8);
      p(-0.35, -0.8, 0.35, -0.8);
      p(0.35, -0.8, 0.35, 0);
      p(0.35, 0, -0.35, 0);
      stripe(kit, QUARTER_LAYBY.x0, QUARTER_LAYBY.z1 - 0.05, x - length / 2 - 0.2, QUARTER_LAYBY.z1 - 0.05, 0.1, white);
      stripe(kit, x + length / 2 + 0.2, QUARTER_LAYBY.z1 - 0.05, QUARTER_LAYBY.x1, QUARTER_LAYBY.z1 - 0.05, 0.1, white);
    });
  });
}

// Manhole covers, drains, patches in the asphalt, fallen leaves and petals.
function litter(build: QuarterBuild): void {
  const { kit } = build;
  const random = seeded(311);
  const flatShape = (material: QuarterMaterial, x: number, z: number, r: number, sides: number, lift: number, tint: number, turn: number) => {
    // A wide one is a ragged patch.
    const points = Array.from({ length: sides }, (_, i) => {
      const a = turn - (i / sides) * Math.PI * 2;
      const reach = r > 0.6 ? r * (0.75 + 0.25 * Math.sin(i * 2.7 + x)) : r;
      const px = x + Math.cos(a) * reach;
      const pz = z + Math.sin(a) * reach * 0.8;
      return v(px, quarterHeight(pz) + lift, pz);
    });
    kit.polygon(material, points, tint);
  };
  kit.tagged('flat', 'litter', () => {
    kit.detail(NEAR, () => {
      for (const r of disjoint(QUARTER_ASPHALT)) {
        const n = Math.floor(((r.x1 - r.x0) * (r.z1 - r.z0)) / 70);
        for (let i = 0; i < n; i++) {
          const x = r.x0 + 0.8 + random() * Math.max(0, r.x1 - r.x0 - 1.6);
          const z = r.z0 + 0.8 + random() * Math.max(0, r.z1 - r.z0 - 1.6);
          const what = random();
          if (what < 0.14) {
            flatShape('decal', x, z, 0.46, 12, 0.005, 0x9a948c, 0);
            flatShape('decal', x, z, 0.37, 12, 0.007, 0x35323a, 0.2);
            for (let k = -2; k <= 2; k++) stripe(kit, x - 0.24, z + k * 0.11, x + 0.24, z + k * 0.11, 0.035, 0x8a847c, 0.009);
          }
          else if (what < 0.45) flatShape('decal', x, z, 0.5 + random() * 1.4, 11, 0.004 + random() * 0.002, [0x605a64, 0x6a6470, 0x56505a][i % 3]!, random() * 6);
          else if (what < 0.8) {
            // A seam of tar, wandering as it was poured.
            let [px, pz] = [x, z];
            const long = r.x1 - r.x0 > r.z1 - r.z0;
            for (let k = 0; k < 7; k++) {
              const nx = THREE.MathUtils.clamp(px + (long ? 1.1 : (random() - 0.5) * 0.8), r.x0 + 0.1, r.x1 - 0.1);
              const nz = THREE.MathUtils.clamp(pz + (long ? (random() - 0.5) * 0.8 : 1.1), r.z0 + 0.1, r.z1 - 0.1);
              if (Math.hypot(nx - px, nz - pz) > 0.2) stripe(kit, px, pz, nx, nz, 0.04 + random() * 0.03, 0x302c36, 0.0075);
              [px, pz] = [nx, nz];
            }
          } else for (let k = 0; k < 6; k++) flatShape('decal', x + random() - 0.5, z + random() - 0.5, 0.05, 4, 0.008, [0x8a6a2a, 0x6a7a30, 0xb8347a][k % 3]!, random() * 6);
        }
      }
      for (const r of QUARTER_PAVEMENTS) {
        const n = Math.floor(((r.x1 - r.x0) * (r.z1 - r.z0)) / 28);
        for (let i = 0; i < n; i++) {
          const x = r.x0 + 0.4 + random() * Math.max(0, r.x1 - r.x0 - 0.8);
          const z = r.z0 + 0.4 + random() * Math.max(0, r.z1 - r.z0 - 0.8);
          const what = random();
          if (what < 0.1) flatShape('decal', x, z, 0.3, 4, QUARTER_KERB + 0.006, 0x4a4440, Math.PI / 4);
          else if (what < 0.25) flatShape('tile', x, z, 0.45, 4, QUARTER_KERB + 0.006, 0xc8c0b0, Math.PI / 4);
          else for (let k = 0; k < 5; k++) flatShape('decal', x + (random() - 0.5) * 0.9, z + (random() - 0.5) * 0.9, 0.055, 4, QUARTER_KERB + 0.008, [0xd9207f, 0xb8a040, 0xc02a70, 0x7a6a3a][k % 4]!, random() * 6);
        }
      }
    });
  });
}

// A lamp post of wrought iron with a lantern of coloured glass.
function lamp(build: QuarterBuild, s: QuarterSolid, i: number): void {
  const { kit } = build;
  const iron = 0x242a26;
  const y = s.floor;
  const post = (r0: number, r1: number, a: number, b: number, sides = 7) => kit.add('metal', new THREE.CylinderGeometry(r1, r0, b - a, sides, 1, true), iron, new THREE.Matrix4().setPosition(s.x, y + (a + b) / 2, s.z));
  kit.tagged('solid', `lamp-${i}`, () => {
    kit.box('stone', s.x - 0.15, s.x + 0.15, y - 0.15, y + 0.4, s.z - 0.15, s.z + 0.15, 0x9a7a66, 'b');
    post(0.14, 0.09, 0.4, 1.2);
    post(0.085, 0.06, 1.2, 2.4);
  });
  kit.tagged('over', `lamp-${i}`, () => {
    post(0.06, 0.05, 2.4, 5.05, 6);
    kit.add('glow', new THREE.CylinderGeometry(0.22, 0.14, 0.5, 6), 0xffc878, new THREE.Matrix4().setPosition(s.x, y + 5.35, s.z));
    kit.add('metal', new THREE.ConeGeometry(0.3, 0.3, 6), iron, new THREE.Matrix4().setPosition(s.x, y + 5.75, s.z));
    kit.add('metal', new THREE.SphereGeometry(0.05, 5, 4), 0xc9a04a, new THREE.Matrix4().setPosition(s.x, y + 5.95, s.z));
    kit.detail(NEAR, () => {
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        kit.add('metal', new THREE.CylinderGeometry(0.012, 0.012, 0.56, 4), iron, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(Math.sin(a) * 0.16, 0, -Math.cos(a) * 0.16)).setPosition(s.x + Math.cos(a) * 0.18, y + 5.35, s.z + Math.sin(a) * 0.18));
      }
    });
  });
  build.halos.push({ x: s.x, y: y + 5.35, z: s.z, size: 3.4, colour: 0xffb45a });
}

// The trunk a palm's model stands in, filling its box.
export const PALM_TRUNK = { bottom: 0.27, top: 0.2, height: 3.2 };

function palm(build: QuarterBuild, s: QuarterSolid, i: number): void {
  const { kit } = build;
  const { bottom, top, height } = PALM_TRUNK;
  kit.tagged('solid', `palm-${i}`, () => {
    kit.box('stone', s.x - 0.25, s.x + 0.25, s.floor - 0.1, s.floor + 0.12, s.z - 0.25, s.z + 0.25, 0x9a7a66, 'b');
    const rings = 9;
    kit.detail(FAR, () => kit.add('wood', new THREE.CylinderGeometry(top, bottom, height, 5, 1, true), 0x83603f, new THREE.Matrix4().setPosition(s.x, s.floor + height / 2, s.z)));
    for (let k = 0; k < rings; k++) {
      const a = k / rings;
      const r = bottom - (bottom - top) * a;
      // Each ring flares at its head, as the stubs of old fronds do.
      kit.detail(NEAR, () => kit.add('wood', new THREE.CylinderGeometry(Math.min(0.3, r * 1.08), r * 0.9, height / rings, 7, 1, true), k % 2 ? 0x8a6a48 : 0x77583c, new THREE.Matrix4().makeRotationY(k * 0.5).setPosition(s.x, s.floor + (k + 0.5) * (height / rings), s.z)));
    }
  });
  build.plants.push({ kind: 'palm', x: s.x, y: s.floor, z: s.z, height: 7 + (i % 3) * 0.7, yaw: i * 1.7 });
}

// A clump of leaf cards filling a rough ball.
export function foliage(kit: QuarterKit, x: number, y: number, z: number, rx: number, ry: number, count: number, tints: readonly number[], random: () => number): void {
  for (let i = 0; i < count; i++) {
    const a = random() * Math.PI * 2;
    const b = Math.acos(2 * random() - 1);
    const d = 0.35 + random() * 0.65;
    const c = v(x + Math.cos(a) * Math.sin(b) * rx * d, y + Math.cos(b) * ry * d, z + Math.sin(a) * Math.sin(b) * rx * d);
    const size = rx * (0.2 + random() * 0.1);
    const u = v(random() - 0.5, random() - 0.5, random() - 0.5).normalize().multiplyScalar(size);
    const w = v(random() - 0.5, random() + 0.3, random() - 0.5).cross(u).normalize().multiplyScalar(size);
    kit.polygon('leaf', [c.clone().sub(u).sub(w), c.clone().add(u).sub(w), c.clone().add(u).add(w), c.clone().sub(u).add(w)], tints[Math.floor(random() * tints.length)]!, [[0, 0], [1, 0], [1, 1], [0, 1]]);
  }
}

const LEAF = [0x5a8a44, 0x6f9a50, 0x44733a, 0x8aa06a];

// A broad olive tree with a thick twisted trunk.
function tree(build: QuarterBuild, s: QuarterSolid, i: number): void {
  const { kit } = build;
  const random = seeded(500 + i);
  const trunk = (a: number, b: number, r0: number, r1: number, turn: number) => {
    const g = new THREE.CylinderGeometry(r1, r0, b - a, 8, 3, true);
    const p = g.getAttribute('position');
    for (let k = 0; k < p.count; k++) {
      const up = p.getY(k) / (b - a) + 0.5;
      const angle = Math.atan2(p.getZ(k), p.getX(k));
      const knot = 1 + 0.14 * Math.sin(angle * 3 + up * 5 + turn) * Math.sin(up * Math.PI);
      p.setX(k, p.getX(k) * knot);
      p.setZ(k, p.getZ(k) * knot);
    }
    g.computeVertexNormals();
    const place = new THREE.Matrix4().makeRotationY(turn).setPosition(s.x, s.floor + (a + b) / 2, s.z);
    kit.detail(NEAR, () => kit.add('wood', g, 0x6a5440, place));
    kit.detail(FAR, () => kit.add('wood', new THREE.CylinderGeometry(r1, r0, b - a, 5, 1, true), 0x6a5440, place));
  };
  kit.tagged('solid', `tree-${i}`, () => {
    trunk(-0.1, 0.35, 0.4, 0.37, i);
    trunk(0.35, 2.4, 0.37, 0.32, i + 1);
  });
  kit.tagged('over', `tree-${i}`, () => {
    trunk(2.4, 3.6, 0.3, 0.2, i + 2);
    const crown = s.floor + 4.55;
    kit.detail(NEAR, () => foliage(kit, s.x, crown, s.z, 2.3, 1.3, 130, LEAF, random));
    kit.detail(FAR, () => foliage(kit, s.x, crown, s.z, 2.3, 1.3, 24, LEAF, random));
  });
}

// The roundabouts' islands: an eight-sided bed with a tiled rim, flowers, and a flat basin at the middle of the great one.
function island(build: QuarterBuild, index: number): void {
  const { kit } = build;
  const r = QUARTER_ROUNDABOUTS[index]!;
  const floor = quarterHeight(r.z);
  const top = floor + 0.6;
  const radius = r.island / Math.cos(Math.PI / 8);
  const corner = (i: number, scale = 1): [number, number] => {
    const a = (i + 0.5) * (Math.PI / 4);
    return [r.x + Math.cos(a) * radius * scale, r.z + Math.sin(a) * radius * scale];
  };
  const random = seeded(700 + index);
  kit.tagged('solid', `island-${r.id}`, () => {
    for (let i = 0; i < 8; i++) {
      const [ax, az] = corner(i);
      const [bx, bz] = corner(i + 1);
      const band = (y0: number, y1: number, material: QuarterMaterial, tint: number) => kit.polygon(material, [v(bx, y0, bz), v(ax, y0, az), v(ax, y1, az), v(bx, y1, bz)], tint);
      band(floor - 0.1, floor + 0.14, 'stone', 0xb4332a);
      band(floor + 0.14, top - 0.16, 'tile', 0xffffff);
      band(top - 0.16, top, 'stone', 0xe8dcc4);
      const [cx, cz] = corner(i, 0.9);
      const [dx, dz] = corner(i + 1, 0.9);
      kit.polygon('stone', [v(ax, top, az), v(cx, top, cz), v(dx, top, dz), v(bx, top, bz)], 0xe8dcc4);
    }
    kit.polygon('soil', Array.from({ length: 8 }, (_, i) => { const [x, z] = corner(7 - i, 0.9); return v(x, top - 0.02, z); }), 0xa8705a);
    // Rings of flowers lie on the bed.
    for (const [ring, count, tints] of [[0.78, 56, [0xd9207f, 0xe8409a]], [0.62, 42, [0xf0b020, 0xf08018]], [0.46, 30, [0x4a8a3a, 0x3a7030]]] as const) {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + random() * 0.1;
        const d = r.island * ring + (random() - 0.5) * 0.4;
        const [x, z] = [r.x + Math.cos(a) * d, r.z + Math.sin(a) * d];
        const size = 0.32 + random() * 0.18;
        for (const turn of [0, Math.PI / 2]) {
          const [sx, sz] = [Math.cos(a + turn) * size, Math.sin(a + turn) * size];
          kit.polygon('leaf', [v(x - sx, top - 0.02, z - sz), v(x + sx, top - 0.02, z + sz), v(x + sx, top + size * 0.8, z + sz), v(x - sx, top + size * 0.8, z - sz)], tints[i % 2]!, [[0, 0], [1, 0], [1, 1], [0, 1]]);
        }
      }
    }
  });
  if (r.island > 8) {
    kit.tagged('closed', `island-${r.id}`, () => {
      // A round pool set in the bed, with the water lit from below.
      kit.add('tile', new THREE.CylinderGeometry(3.4, 3.6, 0.16, 16, 1, true), 0xffffff, new THREE.Matrix4().setPosition(r.x, top + 0.06, r.z));
      kit.polygon('water', Array.from({ length: 16 }, (_, i) => { const a = -(i / 16) * Math.PI * 2; return v(r.x + Math.cos(a) * 3.4, top + 0.08, r.z + Math.sin(a) * 3.4); }), 0x2aa0c8);
      for (let i = 0; i < 90; i++) {
        const a = random() * Math.PI * 2;
        const d = random() * 2;
        build.halos.push({ x: r.x + Math.cos(a) * d, y: top + 0.2 + (1 - (d / 2) ** 2) * random() * 1.6, z: r.z + Math.sin(a) * d, size: 0.22, colour: 0xa8e4ff });
      }
    });
  }
  // The great circle is the brightest square of the quarter.
  const great = r.island > 8;
  const ring = great ? 10 : 6;
  for (let i = 0; i < ring; i++) {
    const a = (i / ring) * Math.PI * 2;
    const at = great ? r.lane : r.lane * 0.9;
    build.glows.push({ x: r.x + Math.cos(a) * at, z: r.z + Math.sin(a) * at, radius: great ? 15 : 11, colour: [1, 0.74, 0.46], strength: great ? 1.1 : 0.7 });
    if (great || i % 2 === 0) {
      // Uplights set flush in the rim.
      const [ux, uz] = [r.x + Math.cos(a) * r.island * 0.96, r.z + Math.sin(a) * r.island * 0.96];
      build.halos.push({ x: ux, y: top + 0.08, z: uz, size: great ? 2.2 : 1.4, colour: 0xffc070 });
    }
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const d = r.island * 0.3 + (r.island > 8 ? 2.6 : 0);
    build.glows.push({ x: r.x + Math.cos(a) * r.island * 0.8, z: r.z + Math.sin(a) * r.island * 0.8, radius: 9, colour: [1, 0.6, 0.35], strength: 0.8 });
    if (i < (r.island > 8 ? 4 : 2)) build.plants.push({ kind: 'sage', x: r.x + Math.cos(a + 0.6) * d, y: top - 0.1, z: r.z + Math.sin(a + 0.6) * d, height: 1, yaw: a });
  }
}

export const BLADE = { width: 2.9, height: 1.45, base: 2.55 };

function signPost(build: QuarterBuild, sign: QuarterSign): void {
  const { kit } = build;
  const top = sign.floor + BLADE.base + sign.streets.length * (BLADE.height + 0.08);
  const post = (a: number, b: number) => kit.add('metal', new THREE.CylinderGeometry(0.1, 0.1, b - a, 8), 0x3a4640, new THREE.Matrix4().setPosition(sign.x, (a + b) / 2, sign.z));
  kit.tagged('solid', `sign-${sign.id}`, () => post(sign.floor - 0.1, sign.floor + 2.3));
  kit.tagged('over', `sign-${sign.id}`, () => {
    post(sign.floor + 2.3, top);
    kit.add('metal', new THREE.SphereGeometry(0.13, 6, 4), 0xc9a04a, new THREE.Matrix4().setPosition(sign.x, top + 0.1, sign.z));
    sign.streets.forEach((street, i) => {
      // Along the street it names, so that it faces whoever comes up to it from the other.
      const edge = QUARTER_ROADS.edges.find((e) => (e.from === sign.node || e.to === sign.node) && e.name === street.fr)!;
      const east = QUARTER_ROADS.nodes[edge.from]![1] === QUARTER_ROADS.nodes[edge.to]![1];
      const y = sign.floor + BLADE.base + i * (BLADE.height + 0.08);
      for (const side of [1, -1]) {
        const along: [number, number] = east ? [side, 0] : [0, -side];
        const out: [number, number] = east ? [0, side] : [side, 0];
        const face = new Face(kit, sign.x + out[0] * 0.13, sign.z + out[1] * 0.13, along, out);
        face.panel('sign', -BLADE.width / 2, BLADE.width / 2, y, y + BLADE.height, 0, 0xffffff, signUv(streetPlate(street.fr)));
      }
    });
  });
}

// The closed way north: hoarding at both ends, lamps on it, and the dig behind.
function works(build: QuarterBuild): void {
  const { kit } = build;
  const fences = QUARTER_SOLIDS.filter((s) => s.key === 'quarter.works.fence');
  fences.forEach((s, f) => {
    kit.tagged('solid', `works-${f}`, () => {
      const n = 10;
      for (let i = 0; i < n; i++) {
        const a = s.x - s.w / 2 + (i * s.w) / n;
        const b = a + s.w / n;
        kit.box('wood', a, a + 0.14, s.floor - 0.1, s.floor + s.h, s.z - 0.12, s.z + 0.12, 0x55504a, 'b');
        for (const [y0, y1, tint] of [[0.25, 1.15, i % 2 ? 0xd9d4ca : 0xd8541c], [1.25, 2.15, i % 2 ? 0xd8541c : 0xd9d4ca], [2.25, 3.4, 0x2f6c8f]] as const) kit.box('wood', a + 0.14, b, s.floor + y0, s.floor + y1, s.z - 0.08, s.z + 0.08, tint);
      }
      kit.box('wood', s.x - s.w / 2, s.x + s.w / 2, s.floor + s.h - 0.12, s.floor + s.h, s.z - 0.12, s.z + 0.12, 0x55504a);
      for (const side of [1, -1]) {
        const face = new Face(kit, s.x, s.z + side * 0.15, [side, 0], [0, side]);
        face.panel('sign', -2.3, 2.3, s.floor + 1.05, s.floor + 3.35, 0.06, 0xffffff, signUv('works'));
      }
      for (let x = s.x - s.w / 2 + 0.7; x < s.x + s.w / 2; x += 2.2) {
        for (const side of [1, -1]) {
          kit.add('glow', new THREE.SphereGeometry(0.11, 7, 5), 0xff9a18, new THREE.Matrix4().setPosition(x, s.floor + s.h - 0.25, s.z + side * 0.13));
          build.halos.push({ x, y: s.floor + s.h - 0.25, z: s.z + side * 0.25, size: 1.3, colour: 0xff7a10 });
        }
      }
    });
    build.glows.push({ x: s.x - 4, z: s.z + (f ? 2 : -2), radius: 9, colour: [1, 0.5, 0.08], strength: 1 }, { x: s.x + 4, z: s.z + (f ? 2 : -2), radius: 9, colour: [1, 0.5, 0.08], strength: 1 });
  });
  const { x0, x1, z0, z1 } = QUARTER_WORKS;
  const random = seeded(911);
  kit.tagged('flat', 'works-earth', () => sheet(kit, 'soil', x0, x1, z0, z1, 0.008, 0x9a6a50));
  kit.tagged('closed', 'works', () => {
    // Heaps of rubble and stacked kerbs along the closed stretch.
    for (let i = 0; i < 26; i++) {
      const x = x0 + 2 + random() * (x1 - x0 - 4);
      const z = z0 + 4 + random() * (z1 - z0 - 8);
      const r = 0.4 + random() * 1.1;
      const g = new THREE.ConeGeometry(r, r * 0.7, 9, 2);
      const p = g.getAttribute('position');
      for (let k = 0; k < p.count; k++) p.setXYZ(k, p.getX(k) * (0.85 + random() * 0.3), p.getY(k), p.getZ(k) * (0.85 + random() * 0.3));
      g.computeVertexNormals();
      kit.add('soil', g, [0x9a6a50, 0x7a5a4a, 0xa89888][i % 3]!, new THREE.Matrix4().setPosition(x, quarterHeight(z) + r * 0.3, z));
      if (i % 4 === 0) for (let k = 0; k < 4; k++) kit.box('stone', x + 1.4, x + 2.6, quarterHeight(z) + k * 0.18, quarterHeight(z) + k * 0.18 + 0.15, z - 0.3 + (k % 2) * 0.1, z + 0.3, 0xc8beb2);
    }
  });
}

// The park: earth that rolls, winding paths, flower beds and low lamps; nothing here stands high enough to stop anyone.
function park(build: QuarterBuild): void {
  const { kit } = build;
  const p = QUARTER_PARK;
  const random = seeded(1201);
  const at = (x: number, z: number, lift = 0) => v(x, quarterFloor(x, z) + lift, z);
  kit.tagged('flat', 'park-ground', () => {
    // The same two metre squares, cut the same way, as the ground underfoot.
    const xs: number[] = [p.x0];
    for (let x = Math.floor(p.x0 / 2) * 2 + 2; x < p.x1; x += 2) xs.push(x);
    xs.push(p.x1);
    const zs: number[] = [p.z0];
    for (let z = Math.floor(p.z0 / 2) * 2 + 2; z < p.z1; z += 2) zs.push(z);
    zs.push(p.z1);
    for (let j = 0; j + 1 < zs.length; j++) {
      for (let i = 0; i + 1 < xs.length; i++) {
        const [a, b, c, d] = [xs[i]!, xs[i + 1]!, zs[j]!, zs[j + 1]!];
        const shade = 0.5 + 0.5 * Math.sin(a * 0.11 + c * 0.07) * Math.sin(c * 0.13 - a * 0.05);
        const tint = new THREE.Color(0x86ad5c).lerp(new THREE.Color(0xd8e09a), shade).getHex();
        kit.polygon('grass', [at(a, d), at(b, d), at(b, c)], tint);
        kit.polygon('grass', [at(a, d), at(b, c), at(a, c)], tint);
      }
    }
  });
  const inside = (x: number, z: number) => x > p.x0 + 1 && x < p.x1 - 1 && z > p.z0 + 1 && z < p.z1 - 1 && !inRoundabout(x, z, 5);
  const paths = QUARTER_PARK_PATHS;
  kit.tagged('flat', 'park-paths', () => {
    for (const path of paths) {
      for (let i = 0; i < 90; i++) {
        const [ax, az] = path(i / 90);
        const [bx, bz] = path((i + 1) / 90);
        if (!inside(ax, az) || !inside(bx, bz)) continue;
        const l = Math.hypot(bx - ax, bz - az) || 1;
        const [nx, nz] = [(-(bz - az) / l) * 1.6, ((bx - ax) / l) * 1.6];
        // High enough that the swell of the grass does not come through.
        const lift = 0.1;
        for (const [from, to, tint] of [[-1, 1, 0xf2d2b0], [-1.22, -1, 0x8fc0b0], [1, 1.22, 0x8fc0b0]] as const) kit.polygon('pave', [at(ax + nx * to, az + nz * to, lift), at(bx + nx * to, bz + nz * to, lift), at(bx + nx * from, bz + nz * from, lift), at(ax + nx * from, az + nz * from, lift)], tint);
      }
    }
  });
  // Great tiled stars where the paths cross.
  kit.tagged('flat', 'park-stars', () => {
    for (const [x, z] of [paths[0]!(0.5), paths[1]!(0.2), paths[1]!(0.8), paths[2]!(0.25), paths[2]!(0.75)]) {
      if (!inside(x, z)) continue;
      for (const [radius, lift, tint, turn] of [[5, 0.11, 0xffffff, 0], [5, 0.115, 0xf0d8c0, Math.PI / 8], [2.2, 0.125, 0xffffff, Math.PI / 8]] as const) {
        for (let i = 0; i < 8; i++) {
          const a = turn + (i / 8) * Math.PI * 2;
          const tip = (b: number, r: number) => at(x + Math.cos(b) * r, z + Math.sin(b) * r, lift);
          kit.polygon('tile', [at(x, z, lift), tip(a + Math.PI / 8, radius * 0.6), tip(a, radius), tip(a - Math.PI / 8, radius * 0.6)], tint);
        }
      }
      build.glows.push({ x, z, radius: 10, colour: [1, 0.7, 0.45], strength: 1 });
    }
  });
  // Flush pools lit from below, with jets that a car could drive through.
  kit.tagged('flat', 'park-pools', () => {
    for (const [x, z] of [paths[0]!(0.32), paths[0]!(0.68), paths[1]!(0.4), paths[2]!(0.5), paths[2]!(0)]) {
      if (!inside(x, z)) continue;
      const rim = (radius: number, lift: number) => Array.from({ length: 12 }, (_, i) => { const a = -(i / 12) * Math.PI * 2; return at(x + Math.cos(a) * radius, z + Math.sin(a) * radius, lift); });
      kit.polygon('tile', rim(4.2, 0.14), 0xffffff);
      kit.polygon('water', rim(3.3, 0.17), 0x2ab0d8);
      for (let i = 0; i < 140; i++) {
        // Six arcs falling inward and one standing jet.
        const arc = i % 7;
        const t = random();
        const a = (arc / 6) * Math.PI * 2;
        const d = arc === 6 ? random() * 0.15 : 3 - t * 2.4;
        const high = arc === 6 ? t * 2.2 : Math.sin(t * Math.PI) * 1.2;
        build.halos.push({ x: x + Math.cos(a) * d, y: quarterFloor(x, z) + 0.2 + high, z: z + Math.sin(a) * d, size: 0.28, colour: 0x9ad8ff });
      }
      build.glows.push({ x, z, radius: 10, colour: [0.35, 0.75, 1], strength: 1.1 });
    }
  });
  kit.tagged('flat', 'park-beds', () => {
    kit.detail(NEAR, () => {
      const tuft = (x: number, z: number, h: number, r: number, tint: number) => {
        for (const turn of [0, 1.05, 2.1]) {
          const [sx, sz] = [Math.cos(turn + x) * r, Math.sin(turn + x) * r];
          const y = quarterFloor(x, z) - 0.02;
          kit.polygon('leaf', [v(x - sx, y, z - sz), v(x + sx, y, z + sz), v(x + sx, y + h, z + sz), v(x - sx, y + h, z - sz)], tint, [[0, 0], [1, 0], [1, 1], [0, 1]]);
        }
      };
      for (let i = 0; i < 2000; i++) {
        const x = p.x0 + 2 + random() * (p.x1 - p.x0 - 4);
        const z = p.z0 + 2 + random() * (p.z1 - p.z0 - 4);
        if (!inside(x, z)) continue;
        tuft(x, z, 0.16 + random() * 0.14, 0.2 + random() * 0.14, [0x7a9a50, 0x5a7a3a, 0x9aa860][i % 3]!);
      }
      // Low bushes along both sides of the paths, and clumps of them on the lawn.
      const bush = (x: number, z: number, r: number) => {
        for (let i = 0; i < 9; i++) {
          const [fx, fz] = [x + (random() - 0.5) * r * 1.6, z + (random() - 0.5) * r * 1.6];
          if (inside(fx, fz)) tuft(fx, fz, 0.28 + random() * 0.1, r * 0.6, [0x2f6a2c, 0x3f7a34, 0x5a8a3a][i % 3]!);
        }
      };
      for (const path of paths) {
        for (let i = 1; i < 45; i++) {
          const [x, z] = path(i / 45);
          const [bx, bz] = path((i + 0.2) / 45);
          const l = Math.hypot(bx - x, bz - z) || 1;
          const side = i % 2 ? 1 : -1;
          bush(x - ((bz - z) / l) * 3 * side, z + ((bx - x) / l) * 3 * side, 0.55);
        }
      }
      for (let i = 0; i < 90; i++) bush(p.x0 + 4 + random() * (p.x1 - p.x0 - 8), p.z0 + 4 + random() * (p.z1 - p.z0 - 8), 0.5 + random() * 0.5);
      for (let bed = 0; bed < 120; bed++) {
        const x = p.x0 + 6 + random() * (p.x1 - p.x0 - 12);
        const z = p.z0 + 6 + random() * (p.z1 - p.z0 - 12);
        const tint = [0xd9207f, 0xf0b020, 0xe04028, 0xeae4ff, 0x9a4ad0][bed % 5]!;
        for (let i = 0; i < 22; i++) {
          const a = random() * Math.PI * 2;
          const d = Math.sqrt(random()) * 2.2;
          const [fx, fz] = [x + Math.cos(a) * d, z + Math.sin(a) * d];
          if (inside(fx, fz)) tuft(fx, fz, 0.2 + random() * 0.1, 0.17, i % 4 === 0 ? 0x4a7a32 : tint);
        }
      }
    });
  });
  kit.tagged('flat', 'park-lights', () => {
    for (const path of paths) {
      for (let i = 2; i < 40; i++) {
        const [x, z] = path(i / 40);
        const [lx, lz] = [x + (i % 2 ? 2.1 : -2.1), z + (i % 2 ? 1.6 : -1.6)];
        if (!inside(lx, lz)) continue;
        const y = quarterFloor(lx, lz);
        kit.add('glow', new THREE.CylinderGeometry(0.07, 0.09, 0.22, 6), 0xffe0a0, new THREE.Matrix4().setPosition(lx, y + 0.11, lz));
        build.halos.push({ x: lx, y: y + 0.24, z: lz, size: 0.9, colour: 0xffc870 });
        build.glows.push({ x: lx, z: lz, radius: 8.5, colour: [1, 0.75, 0.45], strength: 1.15 });
      }
    }
  });
}

// The floodlit tower's foot stands in its garden: the plinth fills its box.
function towerFoot(build: QuarterBuild): void {
  const { kit } = build;
  const s = QUARTER_SOLIDS.find((o) => o.key === 'quarter.tower')!;
  const half = QUARTER_TOWER.size / 2;
  kit.tagged('solid', 'tower-foot', () => {
    kit.box('stone', s.x - half, s.x + half, s.floor - 0.1, s.floor + 4.2, s.z - half, s.z + half, 0xc89a74, 'b');
    kit.box('tile', s.x - half - 0.05, s.x + half + 0.05, s.floor + 3.5, s.floor + 3.8, s.z - half - 0.05, s.z + half + 0.05, 0x9fc6b0, 'tb');
  });
}

// The new street's fresh paint: its middle line, its edges and a crossing at each end.
function newStreet(build: QuarterBuild): void {
  const { kit } = build;
  const { x0, x1, z0, z1 } = JAM_STREET;
  const x = (x0 + x1) / 2;
  kit.tagged('flat', 'new-street', () => {
    for (let z = z0 + 6; z < z1 - 9; z += 6) stripe(kit, x, z, x, z + 3, 0.16, 0xffffff);
    for (const edge of [x0 + 0.35, x1 - 0.35]) for (let z = z0; z < z1; z += 5) stripe(kit, edge, z, edge, Math.min(z1, z + 5), 0.12, 0xffffff);
    for (const z of [z0 + 2.6, z1 - 2.6]) for (let d = x0 + 0.9; d <= x1 - 0.9; d += 1.05) stripe(kit, d, z - 1.3, d, z + 1.3, 0.5, 0xffffff);
  });
}

export function buildStreet(build: QuarterBuild, plan: StreetPlan = NIGHT): void {
  ground(build, plan);
  markings(build);
  litter(build);
  let lamps = 0;
  let palms = 0;
  let trees = 0;
  let pieces = 0;
  for (const s of QUARTER_SOLIDS) {
    if (s.key === 'quarter.lamp') lamp(build, s, lamps++);
    else if (s.key === 'quarter.palm') palm(build, s, palms++);
    else if (s.key === 'quarter.tree') tree(build, s, trees++);
    else if ((FURNITURE as readonly string[]).includes(s.key)) furniture(build, s, pieces++);
  }
  QUARTER_ROUNDABOUTS.forEach((_, i) => island(build, i));
  for (const sign of QUARTER_SIGNS) signPost(build, sign);
  if (plan.works) works(build);
  else newStreet(build);
  park(build);
  towerFoot(build);
}

export { onPavement };
