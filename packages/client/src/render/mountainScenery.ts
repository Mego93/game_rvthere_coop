import { routeFrame, type BuiltCourse } from '@lodgy/shared';
import * as THREE from 'three';
import { mountainLand, VALLEY_DROP } from './mountainLand';
import { Shapes, type V3 } from './sceneryShapes';
import { landHeight, routeDistance, surfaceYAt } from './terrain';

// What is seen from the mountain road and what stands at its foot. Drawing only: nothing here is solid.

// m along the road that the town at the foot runs for.
export const TOWN_LENGTH = 320;
// m from the road, where the far land starts and ends.
const FAR_FROM = 112;
const FAR_TO = 540;
const CLOUD_FROM = 230;

type Profile = readonly (readonly [distance: number, height: number])[];
// Heights of the far land over the road, by distance from it: across the valley to the village slope, and up the hills behind.
// Past the drop it climbs steadily, so that its groves and villages face the road over the edge of the near land, which hides anything low.
const VALLEY: Profile = [[112, -VALLEY_DROP - 1], [140, -12], [200, -5], [260, 2], [320, 11], [380, 27], [460, 56], [540, 44]];
const HILLS: Profile = [[112, 12], [150, 9], [230, 30], [310, 54], [420, 42], [540, 62]];

const read = (profile: Profile, d: number): number => {
  const i = profile.findIndex((p) => p[0] >= d);
  if (i === 0) return profile[0]![1];
  if (i < 0) return profile.at(-1)![1];
  const [a, ya] = profile[i - 1]!;
  const [b, yb] = profile[i]!;
  return ya + ((yb - ya) * (d - a)) / (b - a);
};
const smooth = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};
const noise = (x: number, z: number): number => Math.sin(x * 0.031 + Math.sin(z * 0.017) * 2) * 0.5 + Math.sin(z * 0.043 - x * 0.011) * 0.3 + Math.sin((x + z) * 0.097) * 0.2;

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mix(a: number, b: number, t: number): number {
  const at = (shift: number) => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t) << shift;
  return at(16) | at(8) | at(0);
}

interface Ground {
  y: number;
  colour: number;
  kind: 'floor' | 'river' | 'slope' | 'road';
}

export interface MountainScenery {
  readonly group: THREE.Group;
  // Each frame: the cloud thickens in rain.
  update(rain: boolean, dt: number): void;
  dispose(): void;
}

export function createMountainScenery(course: BuiltCourse, { lite = false } = {}): MountainScenery {
  const group = new THREE.Group();
  const land = mountainLand(course);
  const frame = routeFrame(course);
  const route = course.route;
  const random = seeded(0x0a71a5);
  const cum = [0];
  for (let i = 1; i < route.length; i++) cum.push(cum[i - 1]! + Math.hypot(route[i]![0] - route[i - 1]![0], route[i]![1] - route[i - 1]![1]));
  const total = cum.at(-1)!;
  const at = (along: number) => {
    const a = Math.min(total, Math.max(0, along));
    const i = Math.max(1, cum.findIndex((c) => c >= a));
    const [x0, z0] = route[i - 1]!;
    const [x1, z1] = route[i]!;
    const span = cum[i]! - cum[i - 1]! || 1;
    const t = (a - cum[i - 1]!) / span;
    return { x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t, tx: (x1 - x0) / span, tz: (z1 - z0) / span };
  };
  // Road heights every 30 m, for a far land that does not jump where the nearest stretch of road changes.
  const heights: [number, number, number][] = [];
  for (let a = 0; a <= total; a += 30) {
    const p = at(a);
    heights.push([p.x, p.z, routeDistance(course, p.x, p.z).y]);
  }
  const roadAround = (x: number, z: number): number => {
    let sum = 0;
    let weight = 0;
    for (const [px, pz, y] of heights) {
      const w = 1 / ((px - x) ** 2 + (pz - z) ** 2 + 400) ** 2;
      sum += w * y;
      weight += w;
    }
    return sum / weight;
  };

  const ground = (x: number, z: number, d: number): Ground => {
    const near = routeDistance(course, x, z).y;
    const v = land.side(x, z);
    const base = near + (roadAround(x, z) - near) * smooth((d - 130) / 100);
    const n = noise(x, z);
    const rough = smooth((d - 150) / 60) * (v > 0.5 && d < 310 ? 1.5 : 9);
    const y = base + read(HILLS, d) * (1 - v) + read(VALLEY, d) * v + n * rough;
    const rib = 0.5 + 0.5 * Math.sin((x * 0.7 + z) * 0.21 + Math.sin(x * 0.05) * 4);
    let colour = mix(0x8d5a4b, 0x704438, rib);
    let kind: Ground['kind'] = 'slope';
    // Scrub and woods on the crests and in the folds.
    colour = mix(colour, 0x5c6450, smooth((noise(x * 1.1 + 40, z * 1.1) + 0.15) * 1.5) * 0.8);
    if (v > 0.2 && d < 345) {
      colour = mix(0x47523a, 0x6f6448, smooth(noise(x * 3, z * 3 + 9) * 2 - 0.4));
      kind = 'floor';
      // A pale braided bed winds along the floor.
      const bed = 270 + 26 * Math.sin(x / 83) + 18 * Math.sin(z / 57);
      if (Math.abs(d - bed) < 13 + 6 * n) {
        colour = mix(0xc2b39b, 0x9c8a74, smooth(Math.abs(noise(x * 9, z * 9)) * 2));
        kind = 'river';
      }
    } else if (v > 0.2 && d > 355 && d < 381) {
      // The red cut and the road at its foot.
      colour = d < 366 ? 0x6d6660 : 0xae573c;
      kind = 'road';
    }
    // Terraces in the hills behind the town.
    if (v < 0.5 && frame.nearest(x, z).along < TOWN_LENGTH + 150) colour = mix(colour, Math.floor(y / 4) % 2 ? 0x8a7a55 : 0x5d5638, 0.6);
    // The cloud takes the summits.
    colour = mix(colour, 0xc3c9ce, smooth((y - base - 34) / 30) * 0.85);
    return { y, colour, kind };
  };

  // The far land: one grid round the whole climb, without the cells a player could reach.
  const cell = lite ? 24 : 16;
  const xs = route.map((p) => p[0]);
  const zs = route.map((p) => p[1]);
  const x0 = Math.min(...xs) - FAR_TO;
  const z0 = Math.min(...zs) - FAR_TO;
  const cols = Math.ceil((Math.max(...xs) + FAR_TO - x0) / cell);
  const rows = Math.ceil((Math.max(...zs) + FAR_TO - z0) / cell);
  const vertices: ({ x: number; z: number; d: number; ground: Ground } | null)[] = [];
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const x = x0 + i * cell;
      const z = z0 + j * cell;
      const d = frame.nearest(x, z).d;
      vertices.push(d >= FAR_FROM && d < FAR_TO ? { x, z, d, ground: ground(x, z, d) } : null);
    }
  }
  // Shared vertices, so that colours and light run smoothly across the far land.
  const tint = new THREE.Color();
  const farPositions: number[] = [];
  const farColours: number[] = [];
  const farIndices: number[] = [];
  const slot = vertices.map((v) => {
    if (!v) return -1;
    tint.setHex(v.ground.colour);
    farPositions.push(v.x, v.ground.y, v.z);
    farColours.push(tint.r, tint.g, tint.b);
    return farPositions.length / 3 - 1;
  });
  const olives: V3[] = [];
  const woods: V3[] = [];
  const houses: { at: V3; yaw: number; size: V3; colour: number }[] = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const ids = [j * (cols + 1) + i, (j + 1) * (cols + 1) + i, (j + 1) * (cols + 1) + i + 1, j * (cols + 1) + i + 1];
      const corners = ids.map((k) => vertices[k]);
      if (corners.some((c) => !c)) continue;
      const [a, b, c, d] = ids.map((k) => slot[k]!);
      farIndices.push(a!, b!, c!, a!, c!, d!);
      const spot = corners[0]!;
      for (let k = 0; k < (lite ? 3 : 2); k++) {
        const u = random();
        const w = random();
        const x = spot.x + u * cell;
        const z = spot.z + w * cell;
        const y = corners[0]!.ground.y * (1 - u) * (1 - w) + corners[3]!.ground.y * u * (1 - w) + corners[1]!.ground.y * (1 - u) * w + corners[2]!.ground.y * u * w;
        if (spot.ground.kind === 'floor' && spot.d < 345) olives.push([x, y, z]);
        else if (spot.ground.kind === 'slope' && noise(x * 2.3 + 40, z * 2.3) > 0 && random() < 0.5) woods.push([x, y, z]);
      }
    }
  }

  // Hamlets of flat-roofed houses on the valley floor, and villages with a minaret on the far slope.
  const inValley = vertices.filter((v): v is NonNullable<typeof v> => v !== null && v.ground.kind !== 'river' && v.ground.kind !== 'road' && land.side(v.x, v.z) > 0.8);
  const spread = (from: number, to: number, count: number, apart: number) => {
    const pool = inValley.filter((v) => v.d > from && v.d < to);
    const chosen: typeof pool = [];
    for (let tries = 0; chosen.length < count && tries < 400 && pool.length > 0; tries++) {
      const next = pool[Math.floor(random() * pool.length)]!;
      if (chosen.every((c) => Math.hypot(c.x - next.x, c.z - next.z) > apart)) chosen.push(next);
    }
    return chosen;
  };
  const WALLS = [0xc98a76, 0xbf8b62, 0xd2a58c, 0xa9705c, 0xc9a06a];
  const village = (centre: { x: number; z: number }, count: number, radius: number, tower: boolean) => {
    for (let k = 0; k < count + (tower ? 1 : 0); k++) {
      const x = centre.x + (random() - 0.5) * radius * 2;
      const z = centre.z + (random() - 0.5) * radius * 2;
      const d = frame.nearest(x, z).d;
      if (d < FAR_FROM + 6) continue;
      const y = ground(x, z, d).y;
      const yaw = random() * 0.6;
      if (tower && k === count) {
        houses.push({ at: [x, y - 1, z], yaw, size: [3.5, 22, 3.5], colour: 0xc9906c });
        houses.push({ at: [x, y + 21, z], yaw, size: [1.6, 4, 1.6], colour: 0xd8b08c });
      } else houses.push({ at: [x, y - 1, z], yaw, size: [6 + random() * 6, 4 + random() * 4, 5 + random() * 4], colour: WALLS[Math.floor(random() * WALLS.length)]! });
    }
  };
  for (const c of spread(190, 345, lite ? 8 : 14, 150)) village(c, 6 + Math.floor(random() * 6), 24, false);
  for (const c of spread(385, 460, 3, 400)) village(c, lite ? 22 : 36, 45, true);

  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const add = (name: string, shapes: Shapes) => {
    const mesh = new THREE.Mesh(shapes.geometry(), material);
    mesh.name = name;
    group.add(mesh);
  };
  const farGeometry = new THREE.BufferGeometry();
  farGeometry.setAttribute('position', new THREE.Float32BufferAttribute(farPositions, 3));
  farGeometry.setAttribute('color', new THREE.Float32BufferAttribute(farColours, 3));
  farGeometry.setIndex(farIndices);
  farGeometry.computeVertexNormals();
  const farLand = new THREE.Mesh(farGeometry, material);
  farLand.name = 'far-land';
  group.add(farLand);

  const disposables: { dispose(): void }[] = [material];
  const scatter = (name: string, shapes: Shapes, list: readonly { at: V3; yaw: number; scale: V3; colour?: number }[]) => {
    const geometry = shapes.geometry();
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    const matrix = new THREE.Matrix4();
    const turn = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const tint = new THREE.Color();
    list.forEach((item, i) => {
      matrix.compose(new THREE.Vector3(...item.at), turn.setFromAxisAngle(up, item.yaw), new THREE.Vector3(...item.scale));
      mesh.setMatrixAt(i, matrix);
      if (item.colour !== undefined) mesh.setColorAt(i, tint.setHex(item.colour));
    });
    mesh.name = name;
    mesh.computeBoundingSphere();
    group.add(mesh);
    disposables.push(mesh);
  };
  const thin = <T>(list: T[], cap: number): T[] => (list.length <= cap ? list : list.filter((_, i) => Math.floor((i * cap) / list.length) !== Math.floor(((i - 1) * cap) / list.length)));

  // The crown of a tree that is only ever far off: one ring, eight triangles.
  const tuft = (shapes: Shapes, y0: number, mid: number, y1: number, r: number, dark: number, light: number) => {
    const ring = (i: number): V3 => [r * Math.cos((i * Math.PI) / 2), mid, r * Math.sin((i * Math.PI) / 2)];
    for (let i = 0; i < 4; i++) {
      shapes.triangle([0, y1, 0], ring(i + 1), ring(i), light);
      shapes.triangle([0, y0, 0], ring(i), ring(i + 1), dark);
    }
  };
  // A rounded crown: two rings between a foot and a tip, uneven so that it does not read as a cut stone.
  const crown = (shapes: Shapes, y0: number, mid: number, y1: number, r: number, dark: number, light: number, x = 0, z = 0) => {
    const ring = (i: number, y: number, wide: number, turn: number): V3 => {
      const a = ((i % 6) * Math.PI) / 3 + turn;
      const k = wide * (1 + 0.18 * Math.sin((i % 6) * 2.7 + turn * 5));
      return [x + r * k * Math.cos(a), y + 0.12 * r * Math.sin((i % 6) * 4.1), z + r * k * Math.sin(a)];
    };
    const low = (i: number) => ring(i, mid - (mid - y0) * 0.35, 1, 0);
    const high = (i: number) => ring(i, mid + (y1 - mid) * 0.45, 0.72, 0.5);
    const half = mix(dark, light, 0.5);
    for (let i = 0; i < 6; i++) {
      shapes.triangle([x, y0, z], low(i), low(i + 1), dark);
      shapes.triangle(low(i), high(i), low(i + 1), half);
      shapes.triangle(low(i + 1), high(i), high(i + 1), half);
      shapes.triangle([x, y1, z], high(i + 1), high(i), light);
    }
  };
  const olive = new Shapes();
  tuft(olive, 0.2, 2.2, 4.8, 3.8, 0x3b4734, 0x67765c);
  scatter('olives', olive, thin(olives, lite ? 2000 : 5000).map((p) => ({ at: p, yaw: random() * 6, scale: [0.7 + random() * 0.6, 0.7 + random() * 0.5, 0.7 + random() * 0.6] })));

  // Junipers and pines on the far hills, and on the crests and folds of the relief beside the road.
  for (let a = 20; a < total; a += lite ? 22 : 11) {
    const p = at(a);
    for (const s of [-1, 1]) {
      const lateral = 40 + random() * 66;
      const x = p.x - p.tz * lateral * s;
      const z = p.z + p.tx * lateral * s;
      const d = frame.nearest(x, z).d;
      if (d < 32) continue;
      const y = landHeight(course, x, z);
      // In clumps, and only where the drawn land is the physics land.
      if (noise(x * 3.1, z * 3.1) < -0.1 || land.drawn(x, z, y) < y - 0.5) continue;
      for (let k = 0; k < 3; k++) {
        const cx = x + (random() - 0.5) * 7;
        const cz = z + (random() - 0.5) * 7;
        if (frame.nearest(cx, cz).d >= 32) woods.push([cx, landHeight(course, cx, cz) - 0.2, cz]);
      }
    }
  }
  const juniper = new Shapes();
  juniper.rod([0, 0, 0], [0, 1, 0], 0.4, 0x4a3a2c);
  tuft(juniper, 0.2, 1.3, 4.2, 1.7, 0x465541, 0x728267);
  tuft(juniper, 2, 3, 5.6, 1.15, 0x4b5b45, 0x7d8d71);
  scatter('junipers', juniper, thin(woods, lite ? 1100 : 2600).map((p) => ({ at: p, yaw: random() * 6, scale: [0.7 + random() * 0.7, 0.6 + random() * 0.8, 0.7 + random() * 0.7] })));

  const house = new Shapes();
  house.box([0, 0.5, 0], [1, 1, 1], 0xffffff);
  house.box([0, 1.03, 0], [1.06, 0.06, 1.06], 0xcfc4bc);
  for (const x of [-0.25, 0.2]) house.box([x, 0.6, 0.5], [0.16, 0.2, 0.02], 0x3c302c);
  scatter('houses', house, houses.map((h) => ({ at: h.at, yaw: h.yaw, scale: h.size, colour: h.colour })));

  // A rosemary hedge along the valley side of the last straight, at the kasbah end.
  const hedge: { at: V3; yaw: number; scale: V3 }[] = [];
  const end = at(total - 70);
  const sign = land.side(end.x - end.tz * 60, end.z + end.tx * 60) >= land.side(end.x + end.tz * 60, end.z - end.tx * 60) ? 1 : -1;
  for (let a = total - 110; a < total - 25; a += 0.8) {
    const p = at(a);
    const lateral = 9 + random() * 0.8;
    const x = p.x - p.tz * lateral * sign;
    const z = p.z + p.tx * lateral * sign;
    hedge.push({ at: [x, surfaceYAt(course, x, z) ?? landHeight(course, x, z), z], yaw: random() * 6, scale: [0.8 + random() * 0.4, 0.7 + random() * 0.6, 0.8 + random() * 0.4] });
  }
  // Olive groves on the near land of the valley side, in clumps, where the drawn land is the physics land.
  const groves: V3[] = [];
  for (let a = TOWN_LENGTH; a < total - 130; a += lite ? 7 : 3) {
    const p = at(a);
    for (const s of [-1, 1]) {
      const lateral = 34 + random() * 70;
      const x = p.x - p.tz * lateral * s;
      const z = p.z + p.tx * lateral * s;
      if (land.side(x, z) < 0.2 || frame.nearest(x, z).d < 38 || noise(x * 2, z * 2) < -0.35) continue;
      const y = land.drawn(x, z, landHeight(course, x, z));
      // Not on the face of a bank.
      if ([[5, 0], [-5, 0], [0, 5], [0, -5]].some(([dx, dz]) => Math.abs(landHeight(course, x + dx!, z + dz!) - y) > 4)) continue;
      groves.push([x, y - 0.2, z]);
    }
  }
  const grove = new Shapes();
  grove.rod([0, 0, 0], [0, 1.4, 0], 0.45, 0x54402f);
  crown(grove, 0.9, 2.2, 4, 2.3, 0x46543d, 0x788666);
  scatter('groves', grove, thin(groves, lite ? 500 : 1500).map((q) => ({ at: q, yaw: random() * 6, scale: [0.8 + random() * 0.6, 0.8 + random() * 0.5, 0.8 + random() * 0.6] })));

  const sprig = new Shapes();
  for (let k = 0; k < 14; k++) {
    const a = k * 2.4;
    const r = 0.1 + (k % 5) * 0.09;
    const foot: V3 = [r * Math.cos(a), 0, r * Math.sin(a)];
    sprig.rod(foot, [foot[0] * 1.7, 0.7 + (k % 3) * 0.2, foot[2] * 1.7], 0.13, k % 3 ? 0x6d8062 : 0x8fa085);
  }
  crown(sprig, 0, 0.35, 0.95, 0.8, 0x4d5d44, 0x7c8c70);
  scatter('rosemary', sprig, hedge);

  // The town at the foot.
  const town = new Shapes();
  const heightAt = (x: number, z: number) => surfaceYAt(course, x, z) ?? landHeight(course, x, z);
  // The road frame at `along`: +x to the right of the road, +z along it.
  const roadside = (along: number, lateral: number) => {
    const p = at(along);
    const x = p.x - p.tz * lateral;
    const z = p.z + p.tx * lateral;
    return { x, z, y: heightAt(x, z), yaw: Math.atan2(p.tx, p.tz), d: frame.nearest(x, z).d };
  };
  const place = (along: number, lateral: number, clear: number): boolean => {
    const p = roadside(along, lateral);
    town.at(p.x, p.y, p.z, p.yaw);
    // The road winds: nothing may land on another part of it.
    return p.d >= clear;
  };
  // A flat strip that follows the ground, between two laterals.
  const strip = (from: number, to: number, a: number, b: number, lift: number, colour: number) => {
    town.at(0, 0, 0);
    const corner = (along: number, lateral: number): V3 => {
      const p = roadside(along, lateral);
      return [p.x, p.y + lift, p.z];
    };
    town.quad(corner(from, a), corner(from, b), corner(to, b), corner(to, a), colour);
  };
  for (const s of [-1, 1]) {
    for (let a = 4; a < TOWN_LENGTH; a += 2) {
      // Mud at the road's edge, then a brick pavement.
      const wide = 5.9 + random() * 0.9;
      strip(a, a + 2, s * 5.05, s * wide, 0.035, random() < 0.5 ? 0x6e4c38 : 0x7d5a43);
      for (let k = 0; k < 3; k++) strip(a, a + 1.9, s * (7 + k * 0.6), s * (7.55 + k * 0.6), 0.05, (Math.floor(a / 2) + k) % 2 ? 0xa86352 : 0x95564a);
    }
  }
  const BUILDINGS = [0x9d4f3c, 0xa9a69c, 0xb86f58, 0x8f8b82, 0xc08a78];
  for (const s of [-1, 1]) {
    for (let a = 30; a < TOWN_LENGTH - 10; a += 12 + random() * 9) {
      const lateral = s * (15.5 + random() * 5);
      if (!place(a, lateral, 12)) continue;
      const w = 6 + random() * 4;
      const h = 3.2 + Math.floor(random() * 2) * 3;
      const colour = BUILDINGS[Math.floor(random() * BUILDINGS.length)]!;
      town.box([0, h / 2 - 0.3, 0], [7, h + 0.6, w], colour);
      town.box([0, h + 0.1, 0], [7.3, 0.2, w + 0.3], 0xb7aca0);
      for (let storey = 0; storey < h / 3 - 0.5; storey++) {
        for (let k = -1; k <= 1; k++) town.box([(s * 7.04) / 2, k === 0 && storey === 0 ? 1.1 : 1.6 + storey * 3, k * w * 0.29], [0.08, k === 0 && storey === 0 ? 2.2 : 1.1, w * 0.18], k === 0 && storey === 0 ? 0x3f5d70 : 0x33302e);
      }
      // A string course, and on some a shop's awning over the door.
      if (h > 4) town.box([(s * 7.1) / 2, 3.1, 0], [0.2, 0.18, w], 0x7d6a60);
      if (random() < 0.45) town.quad([(s * 7) / 2, 2.8, -w * 0.4], [s * 4.9, 2.3, -w * 0.4], [s * 4.9, 2.3, w * 0.4], [(s * 7) / 2, 2.8, w * 0.4], [0x2f6a52, 0x3d628c, 0xa2452f][Math.floor(random() * 3)]!);
      // Rebar left standing for a next floor.
      for (const [x, z] of [[-3, -1], [3, -1], [-3, 1], [3, 1]] as const) town.rod([x, h, (z * w) / 2.2], [x, h + 0.9, (z * w) / 2.2], 0.07, 0x5a4034);
    }
  }
  // Tarpaulin stalls.
  for (const [a, s, tarp] of [[48, -1, 0x2f6a52], [58, -1, 0x3d628c], [69, -1, 0x6d6f6a], [150, 1, 0x3d628c], [161, 1, 0x2f6a52], [236, -1, 0x8a4038]] as const) {
    if (!place(a, s * 11, 9)) continue;
    for (const x of [-1.2, 1.2]) for (const z of [-1.6, 1.6]) town.rod([x, 0, z], [x, x * s < 0 ? 2.5 : 2.1, z], 0.1, 0x5b4636);
    town.quad([-1.6, 1.99 + 0.29 * (1 + s), -2], [1.6, 1.99 + 0.29 * (1 - s), -2], [1.6, 1.99 + 0.29 * (1 - s), 2], [-1.6, 1.99 + 0.29 * (1 + s), 2], tarp);
    town.box([0, 0.45, 0], [1.6, 0.9, 2.6], 0x8a6a48);
    for (let k = 0; k < 6; k++) town.box([(k % 2) - 0.5, 1.05, k * 0.4 - 1], [0.6, 0.3, 0.35], [0xc9772c, 0x8fa03c, 0xb03a2e][k % 3]!);
  }
  // Concrete poles with sagging cables, and a few wires across the road.
  let before: V3[] | null = null;
  for (let a = 18, n = 0; a < TOWN_LENGTH; a += 34, n++) {
    if (!place(a, 9.6, 8)) {
      before = null;
      continue;
    }
    town.box([0, 4.2, 0], [0.34, 8.4, 0.26], 0xb4afa4);
    town.box([0, 8.1, 0], [1.3, 0.14, 0.14], 0x8d887e);
    const p = roadside(a, 9.6);
    const heads = [-0.55, 0.55].map((x): V3 => [p.x + x * Math.cos(p.yaw), p.y + 8.2, p.z - x * Math.sin(p.yaw)]);
    const cable = (from: V3, to: V3, sag: number) => {
      town.at(0, 0, 0);
      const point = (t: number): V3 => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t), from[2] + (to[2] - from[2]) * t];
      for (let k = 0; k < 6; k++) town.rod(point(k / 6), point((k + 1) / 6), 0.04, 0x1d1c1b);
    };
    if (before) heads.forEach((head, i) => cable(before![i]!, head, 0.7));
    if (n % 3 === 1) {
      const across = roadside(a + 6, -10);
      town.at(across.x, across.y, across.z, across.yaw);
      town.box([0, 3.6, 0], [0.3, 7.2, 0.24], 0xb4afa4);
      cable(heads[0]!, [across.x, across.y + 7, across.z], 0.5);
    }
    before = heads;
  }
  // Parked vehicles, all beyond the pavement's inner edge. +z is the nose.
  const car = (colour: number) => {
    for (const x of [-0.85, 0.85]) for (const z of [-1.5, 1.5]) town.wheel([x, 0.36, z], 0.36, 0.24);
    town.box([0, 0.72, 0], [1.85, 0.62, 4.5], colour);
  };
  const van = (colour: number) => {
    car(colour);
    town.box([0, 1.55, -0.35], [1.85, 1.1, 3.6], colour);
    town.box([0, 1.7, 1.48], [1.7, 0.6, 0.08], 0x2c3a44);
    for (const x of [-0.94, 0.94]) for (const z of [-1.2, 0, 1]) town.box([x, 1.7, z], [0.04, 0.55, 0.8], 0x2c3a44);
    town.box([0, 2.2, -0.5], [1.5, 0.1, 2.6], 0x4a4744);
  };
  const pickup = (colour: number) => {
    car(colour);
    town.box([0, 1.4, 0.3], [1.75, 0.75, 1.7], colour);
    town.box([0, 1.52, 1.18], [1.6, 0.45, 0.06], 0x2c3a44);
    for (const x of [-0.88, 0.88]) town.box([x, 1.2, -1.45], [0.1, 0.4, 1.6], colour);
    town.box([0, 1.2, -2.2], [1.85, 0.4, 0.1], colour);
  };
  // The three-wheeled cargo motorbike, loaded high.
  const tricycle = () => {
    town.wheel([0, 0.34, 1.35], 0.34, 0.14);
    for (const x of [-0.72, 0.72]) town.wheel([x, 0.34, -0.85], 0.34, 0.16);
    town.rod([0, 0.34, 1.35], [0, 1.15, 0.9], 0.12, 0x8a8f94);
    town.rod([-0.4, 1.18, 0.88], [0.4, 1.18, 0.88], 0.07, 0x222222);
    town.box([0, 0.72, 0.45], [0.36, 0.4, 0.9], 0x3a5578);
    town.box([0, 0.62, -0.8], [1.4, 0.14, 1.9], 0x3a5578);
    for (const x of [-0.7, 0.7]) town.box([x, 0.92, -0.8], [0.07, 0.46, 1.9], 0x46668c);
    town.box([0, 0.92, -1.75], [1.4, 0.46, 0.07], 0x46668c);
    town.box([-0.2, 1.15, -0.55], [0.8, 0.6, 0.9], 0x8a7b5c);
    town.box([0.25, 1.05, -1.25], [0.7, 0.45, 0.7], 0x6b6f66);
    town.box([0, 1.55, -0.75], [0.9, 0.25, 0.8], 0x77694f);
  };
  const parked: [along: number, side: number, build: () => void][] = [
    [34, -1, tricycle], [44, -1, () => van(0xa8352b)], [52, -1, () => van(0xe6e4dc)], [66, 1, () => van(0x3f8a5c)], [76, 1, () => van(0xe6e4dc)],
    [104, 1, () => pickup(0xb9bcbe)], [132, -1, () => van(0xe6e4dc)], [171, -1, () => pickup(0x3d5a7a)], [196, 1, tricycle], [222, 1, () => van(0x3f8a5c)], [262, -1, () => van(0xe6e4dc)],
  ];
  for (const [a, s, build] of parked) if (place(a, s * 8.6, 7.5)) build();
  // Palms and olives between the houses.
  for (const s of [-1, 1]) {
    for (let a = 16; a < TOWN_LENGTH; a += 8 + random() * 9) {
      if (!place(a, s * (10.4 + random() * 16), 9)) continue;
      if (random() < 0.45) {
        const h = 5 + random() * 3;
        town.rod([0, 0, 0], [0.3, h, 0.2], 0.38, 0x7a5f45);
        for (let k = 0; k < 9; k++) {
          const a2 = (k * Math.PI * 2) / 9;
          const mid: V3 = [0.3 + Math.cos(a2) * 1.6, h + 0.5, 0.2 + Math.sin(a2) * 1.6];
          const tip: V3 = [0.3 + Math.cos(a2) * 3, h - 0.8, 0.2 + Math.sin(a2) * 3];
          const wide: V3 = [-Math.sin(a2) * 0.45, 0, Math.cos(a2) * 0.45];
          town.quad([0.3, h, 0.2], [mid[0] + wide[0], mid[1], mid[2] + wide[2]], tip, [mid[0] - wide[0], mid[1], mid[2] - wide[2]], k % 2 ? 0x4f6a35 : 0x62813f);
        }
      } else {
        town.rod([0, 0, 0], [0, 1.5, 0], 0.4, 0x54402f);
        for (const [x, y, z] of [[0, 0, 0], [0.9, -0.4, 0.5], [-0.8, -0.2, -0.6]] as const) crown(town, 1.1 + y, 2.4 + y, 3.9 + y, 1.4, 0x4c5a41, 0x7d8a6b, x, z);
      }
    }
  }
  add('town', town);

  // Low cloud lying against the far hills: upright soft sheets, each turned to the road, none within CLOUD_FROM m of it.
  const puff = new Uint8Array(64 * 64 * 4);
  for (let j = 0; j < 64; j++) {
    for (let i = 0; i < 64; i++) {
      const r = Math.hypot((i - 31.5) / 31.5, (j - 31.5) / 31.5);
      puff.set([255, 255, 255, Math.round(255 * smooth((1 - r) * 1.7) * (0.82 + 0.18 * noise(i * 6, j * 6)))], (j * 64 + i) * 4);
    }
  }
  const cloudMap = new THREE.DataTexture(puff, 64, 64, THREE.RGBAFormat);
  cloudMap.magFilter = THREE.LinearFilter;
  cloudMap.minFilter = THREE.LinearFilter;
  cloudMap.needsUpdate = true;
  const cloudMaterial = new THREE.MeshBasicMaterial({ color: 0xbcc5cd, map: cloudMap, transparent: true, depthWrite: false, opacity: 0.8, side: THREE.DoubleSide });
  const sheets: { at: V3; yaw: number; scale: V3 }[] = [];
  const clearOfRoad = vertices.filter((v): v is NonNullable<typeof v> => v !== null && v.d > CLOUD_FROM + 60);
  for (let tries = 0; sheets.length < (lite ? 50 : 100) && tries < 4000 && clearOfRoad.length > 0; tries++) {
    const v = clearOfRoad[Math.floor(random() * clearOfRoad.length)]!;
    if (sheets.some((c) => Math.hypot(c.at[0] - v.x, c.at[2] - v.z) < 90)) continue;
    const near = at(frame.nearest(v.x, v.z).along);
    const y = roadAround(v.x, v.z) + 34 + random() * 22;
    sheets.push({ at: [v.x, y, v.z], yaw: Math.atan2(near.x - v.x, near.z - v.z), scale: [190 + random() * 120, 52 + random() * 34, 1] });
  }
  const sheet = new THREE.PlaneGeometry(1, 1);
  const cloud = new THREE.InstancedMesh(sheet, cloudMaterial, sheets.length);
  const matrix = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  sheets.forEach((c, i) => cloud.setMatrixAt(i, matrix.compose(new THREE.Vector3(...c.at), turn.setFromAxisAngle(new THREE.Vector3(0, 1, 0), c.yaw), new THREE.Vector3(...c.scale))));
  cloud.name = 'cloud';
  cloud.computeBoundingSphere();
  cloud.renderOrder = 1;
  group.add(cloud);
  disposables.push(cloud, cloudMaterial, cloudMap);

  return {
    group,
    update(rain, dt) {
      cloudMaterial.opacity += ((rain ? 0.96 : 0.8) - cloudMaterial.opacity) * Math.min(1, dt * 1.5);
    },
    dispose() {
      group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
      for (const d of disposables) d.dispose();
    },
  };
}
