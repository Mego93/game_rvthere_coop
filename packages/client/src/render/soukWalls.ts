import { SOUK_BOUNDS, SOUK_PERIMETER_HEIGHT, SOUK_WALL_HEIGHT } from '@lodgy/shared';
import * as THREE from 'three';
import { bays, hash, recessDepth, seeded, soukOpen, walkHeight, wallRuns, type Bay, type Theme, type WallRun } from './soukDressing';
import { acUnit, bagRow, carvedLintel, conicalBasket, doorLeaf, DOOR_WOOD, grille, hangingSign, stool, tiledCanopy, wovenLamp, wovenPlate } from './soukCraft';
import { DYES, LEATHER, jar, lantern, pick, pouffe, roll, spiceCone, SPICES, type Souk } from './soukGoods';

export const CORNER = 0.22;
const BOTTOM = -1.5;

// Every quarter mixes dark pink, ochre and faded terracotta with its own colour.
export const PLASTER: Record<Theme, readonly number[]> = {
  spice: [0xd9844a, 0xc8913c, 0xb0605c, 0xc08a70],
  leather: [0xb8603f, 0x9c4c52, 0xb8843c, 0xb88068],
  lantern: [0xa85040, 0x98485a, 0xb47c40, 0xb07a68],
  shoe: [0xd0a05c, 0xb8686a, 0xc87448, 0xcc9c84],
  jewellery: [0xc07868, 0xa8566a, 0xcc9448, 0xc89880],
  entrance: [0xc87450, 0xd09c48, 0xb45c60, 0xd0a084],
  shop: [0xf6e6c8, 0xf0dcbc],
};
const WOODS = [0x8a5a34, 0x6f4426, 0x9a6b40] as const;
const PAINTS = [0x2f7a96, 0x3f7a58, 0x9a3f2c, 0xc98a2c, 0x35598a] as const;

interface Span {
  run: WallRun;
  from: number;
  to: number;
  height: number;
  tone: number;
}

const convex = (run: WallRun, end: boolean): boolean => {
  const u = end ? run.length + 0.05 : -0.05;
  return soukOpen(run.x0 + run.tx * u - run.nx * 0.05, run.z0 + run.tz * u - run.nz * 0.05);
};

// Where the face of a run is cut into houses, with each house's height and colour.
function houses(run: WallRun, own: readonly Bay[]): Span[] {
  const random = seeded(hash(run.x0 * 3 + run.nx, run.z0 * 3 + run.nz));
  const start = convex(run, false) ? CORNER : 0;
  const end = run.length - (convex(run, true) ? CORNER : 0);
  const cuts = [start];
  let next = 3.5 + random() * 3;
  for (let i = 0; i + 1 < own.length; i++) {
    const gap = (own[i]!.u + own[i]!.width / 2 + own[i + 1]!.u - own[i + 1]!.width / 2) / 2;
    if (gap > next && gap < end - 2) {
      cuts.push(gap);
      next = gap + 3.5 + random() * 3;
    }
  }
  cuts.push(end);
  const tones = PLASTER[run.theme];
  return cuts.slice(1).map((to, i) => {
    const from = cuts[i]!;
    // Corners keep the plain height, so that the two faces meeting there agree.
    const inner = i > 0 && i < cuts.length - 2;
    const base = run.outer ? SOUK_PERIMETER_HEIGHT : SOUK_WALL_HEIGHT;
    return { run, from, to, height: base + (inner && run.theme !== 'shop' ? [0.4, 1.4, 2.3, 3.1][Math.floor(random() * 4)]! : 0), tone: tones[Math.floor(random() * tones.length)]! };
  });
}

interface Opening {
  left: number;
  right: number;
  sill: number;
  // The straight sides end here; an arch rises above to `top`.
  spring: number;
  top: number;
}

// A pointed horseshoe over the sides.
const rise = (width: number) => width * 0.18;
const arched = (left: number, right: number, sill: number, spring: number): Opening => {
  const half = (right - left) / 2;
  return { left, right, sill, spring, top: spring + rise(right - left) + Math.hypot(half, rise(right - left)) };
};
const square = (left: number, right: number, sill: number, top: number): Opening => ({ left, right, sill, spring: top, top });

function openingPath(o: Opening): THREE.Path {
  const path = new THREE.Path();
  path.moveTo(o.left, o.sill);
  path.lineTo(o.left, o.spring);
  if (o.top > o.spring) {
    const half = (o.right - o.left) / 2;
    const lift = rise(o.right - o.left);
    const from = Math.atan2(-lift, -half);
    const to = Math.atan2(-lift, half);
    path.absarc(o.left + half, o.spring + lift, Math.hypot(half, lift), from + Math.PI * 2, to, true);
  } else path.lineTo(o.right, o.top);
  path.lineTo(o.right, o.sill);
  path.closePath();
  return path;
}

function openingOf(bay: Bay, floor: number): Opening | null {
  const left = bay.u - bay.width / 2 + 0.14;
  const right = bay.u + bay.width / 2 - 0.14;
  const narrow = Math.min(right - left, 1.5);
  switch (bay.kind) {
    case 'niche': {
      const sill = floor + [0.02, 0.55, 0.75, 0.45][bay.variant]!;
      return bay.variant % 2 === 1 && right - left <= 1.7 ? arched(left, right, sill, floor + 2.5 - rise(right - left) - Math.hypot((right - left) / 2, rise(right - left))) : square(left, right, sill, floor + 2.45);
    }
    case 'shutter':
      return square(left, right, floor + 0.02, floor + 2.55);
    case 'door':
      return arched(bay.u - narrow / 2, bay.u + narrow / 2, floor + 0.02, floor + 1.95);
    case 'arch':
      return arched(bay.u - narrow / 2, bay.u + narrow / 2, floor + (bay.variant % 2 ? 0.5 : 0.02), floor + 1.85);
    case 'bike':
      return arched(left, right, floor + 0.02, floor + 1.45);
    case 'cart':
      return square(left, right, floor + 0.02, floor + 2.9);
    default:
      return null;
  }
}

// The floor a bay stands on: the lowest paving in front of it.
export const bayFloor = (bay: Bay): number =>
  Math.min(...[-0.5, 0, 0.5].map((k) => walkHeight(bay.run.x0 + bay.run.tx * (bay.u + k * bay.width) + bay.run.nx * 0.05, bay.run.z0 + bay.run.tz * (bay.u + k * bay.width) + bay.run.nz * 0.05)));

// Age at the foot of a house front: mended patches, damp stains and cracks, between its openings.
function wear(souk: Souk, span: Span, openings: readonly Opening[]): void {
  const { kit } = souk;
  const { run, from, to, tone } = span;
  const random = seeded(hash(run.x0 + from, run.z0) ^ 41);
  for (let u = from + 0.5; u < to - 0.4; u += 0.7 + random() * 0.7) {
    const half = 0.22 + random() * 0.3;
    if (u - half < from + 0.05 || u + half > to - 0.05 || openings.some((o) => u + half > o.left - 0.08 && u - half < o.right + 0.08)) continue;
    const floor = walkHeight(run.x0 + run.tx * u + run.nx * 0.05, run.z0 + run.tz * u + run.nz * 0.05);
    const kind = random();
    if (kind < 0.4) {
      const shape = new THREE.Shape();
      const [high, n] = [0.35 + random() * 0.6, 9];
      shape.moveTo(-half, -0.1);
      for (let i = 0; i <= n; i++) shape.lineTo(-half + (2 * half * i) / n, high * (0.55 + 0.45 * random()) * (i === 0 || i === n ? 0.6 : 1));
      shape.lineTo(half, -0.1);
      const shade = new THREE.Color(tone).multiplyScalar(random() < 0.5 ? 0.74 : 1.22);
      kit.add('plaster', new THREE.ShapeGeometry(shape), shade.getHex(), u, floor, 0.004);
    } else if (kind < 0.75) kit.add('decal', new THREE.PlaneGeometry(half * 2.4, 0.9 + random() * 0.7), 0xffffff, u, floor + 0.42, 0.007, undefined, `stain${Math.floor(random() * 4)}`);
    // A crack climbing from the paving or running down from the roof line.
    if (random() < 0.45) {
      const down = random() < 0.4;
      let [x, y] = [u, down ? span.height - 0.25 : floor];
      for (let i = 0; i < 6; i++) {
        const [nx, ny] = [x + (random() - 0.5) * 0.16, y + (down ? -1 : 1) * (0.09 + random() * 0.14)];
        kit.box('plain', 0x4a2a20, 0.011, Math.hypot(nx - x, ny - y) + 0.008, 0.006, (x + nx) / 2, (y + ny) / 2 - Math.hypot(nx - x, ny - y) / 2, 0.006, 0, new THREE.Euler(0, 0, Math.atan2(x - nx, ny - y)));
        [x, y] = [nx, ny];
      }
    }
  }
}

export function buildWalls(souk: Souk): void {
  const { kit } = souk;
  const all = bays();
  for (const run of wallRuns()) {
    const own = all.filter((bay) => bay.run.id === run.id);
    kit.with(run.x0, 0, run.z0, run.yaw, () => {
      const openings = own.map((bay) => {
        const floor = bayFloor({ ...bay, run });
        return { bay, floor, opening: openingOf(bay, floor) };
      });
      for (const span of houses(run, own)) {
        const inSpan = openings.filter(({ bay }) => bay.u > span.from && bay.u < span.to);
        face(souk, span, inSpan.flatMap(({ opening, bay }) => (opening && recessDepth(bay) > 0 ? [opening] : [])));
        if (run.theme !== 'shop') wear(souk, span, inSpan.flatMap(({ opening }) => (opening ? [opening] : [])));
      }
      // The back of the ramparts, seen from above and from the roofs.
      if (run.outer) kit.add('plaster', new THREE.PlaneGeometry(run.length + 0.6, SOUK_PERIMETER_HEIGHT + 1.6), PLASTER[run.theme][1]!, run.length / 2, (SOUK_PERIMETER_HEIGHT - 1.6) / 2, -0.4, new THREE.Euler(0, Math.PI, 0));
      if (convex(run, true)) corner(souk, run);
      // Bolts of cloth on a shelf high round the tailor's walls.
      if (run.theme === 'shop' && run.length > 1.6) {
        const random = seeded(hash(run.x0, run.z0) ^ 5);
        kit.softly(() => {
          kit.box('wood', 0x6f4426, run.length - 0.3, 0.05, 0.16, run.length / 2, 2.86, 0.08);
          for (let u = 0.6; u < run.length - 0.5; u += 0.95) for (let i = 0; i < 3; i++) roll(souk, u, 2.91 + (i > 1 ? 0.13 : 0), 0.05 + (i % 2) * 0.07, 0.85, 0.062, pick(DYES, random));
        });
      }
      for (const { bay, floor, opening } of openings) furnish(souk, bay, floor, opening);
    });
  }
  const { x0, x1, z0, z1 } = SOUK_BOUNDS;
  for (const [x, z, long, yaw] of [[0, z0 - 0.35, x1 - x0, Math.PI], [0, z1 + 0.35, x1 - x0, 0], [x0 - 0.35, 0, z1 - z0, -Math.PI / 2], [x1 + 0.35, 0, z1 - z0, Math.PI / 2]] as const) {
    kit.add('plaster', new THREE.PlaneGeometry(long + 0.7, SOUK_WALL_HEIGHT + 1.6), 0xb0603c, x, (SOUK_WALL_HEIGHT - 1.6) / 2, z, new THREE.Euler(0, yaw, 0));
  }
}

function face(souk: Souk, { run, from, to, height, tone }: Span, openings: readonly Opening[]): void {
  const { kit } = souk;
  if (to - from < 0.01) return;
  const shape = new THREE.Shape();
  shape.moveTo(from, BOTTOM);
  shape.lineTo(to, BOTTOM);
  shape.lineTo(to, height);
  shape.lineTo(from, height);
  shape.closePath();
  shape.holes = openings.map(openingPath);
  kit.add('plaster', new THREE.ShapeGeometry(shape, 7), tone);
  const mid = (from + to) / 2;
  const long = to - from;
  // The upper part of a taller house is a parapet of its own, and every top is rounded.
  if (height > SOUK_WALL_HEIGHT && !run.outer) kit.box('plaster', tone, long, height - SOUK_WALL_HEIGHT, 0.3, mid, SOUK_WALL_HEIGHT, -0.16);
  kit.cylinder('plaster', 0xf1d2a8, 0.11, 0.11, long, mid, height - 0.11, -0.03, 7, new THREE.Euler(0, 0, Math.PI / 2));
  const random = seeded(hash(run.x0 + from * 7, run.z0 + to * 11));
  // Windows upstairs, beam ends and pipes.
  for (let u = from + 0.7 + random(); u < to - 0.7; u += 1.6 + random() * 1.8) {
    const low = 3.05 + random() * 0.25;
    if (random() < 0.62) upperWindow(souk, u, low, random);
    if (random() < 0.18 && !run.outer) upperWindow(souk, u, SOUK_WALL_HEIGHT + 0.15, random, height > 5.3);
  }
  if (run.theme !== 'shop') {
    // An upper floor that juts over the alley on its beam ends.
    if (!run.outer && long > 2.4 && height > 5.3 && random() < 0.55) {
      kit.softly(() => {
        kit.box('plaster', tone, long - 0.5, height - 3.75, 0.34, mid, 3.75, 0.12, 0.08);
        for (let u = from + 0.45; u < to - 0.35; u += 0.45) kit.box('wood', 0x4a2a18, 0.11, 0.13, 0.36, u, 3.62, 0.13);
      });
      for (let u = from + 1; u < to - 1; u += 1.7) {
        kit.panel('art', 0xffffff, 0.6, 0.85, u, 4.15, 0.296, 'lattice');
        grille(souk, u, 4.12, 0.72, 0.92);
      }
    } else if (random() < 0.5 && long > 1.6) grille(souk, mid, 3.1, 0.8, 0.95);
    if (random() < 0.22 && long > 1.8) acUnit(souk, from + 0.6 + random() * (long - 1.2), 3.3 + random() * 0.4);
    // A cable stapled along the front, sagging between its staples.
    if (random() < 0.55) {
      let last: [number, number, number] = [from, 3.55, 0.045];
      for (let u = from + 0.55; u < to; u += 0.55) {
        const next: [number, number, number] = [u, 3.55 - (Math.round(u * 2) % 2) * 0.09, 0.045];
        kit.rod('metal', 0x161210, last, next, 0.012);
        last = next;
      }
    }
  }
  if (run.theme !== 'shop' && random() < 0.6) for (let u = from + 0.3; u < to - 0.2; u += 0.55) kit.cylinder('wood', 0x6f4a2c, 0.055, 0.055, 0.22, u, 4.05, 0.06, 6, new THREE.Euler(Math.PI / 2, 0, 0));
  if (random() < 0.35) kit.cylinder('metal', 0x6a6f72, 0.035, 0.035, height - walkFloorAt(run, to - 0.18) - 0.1, to - 0.18, walkFloorAt(run, to - 0.18), 0.035, 6);
}

const walkFloorAt = (run: WallRun, u: number) => walkHeight(run.x0 + run.tx * u + run.nx * 0.05, run.z0 + run.tz * u + run.nz * 0.05);

function upperWindow(souk: Souk, u: number, low: number, random: () => number, drawn = true): void {
  if (!drawn) return;
  const { kit } = souk;
  const paint = pick(PAINTS, random);
  const lit = random() < 0.45;
  kit.panel(lit ? 'glow' : 'art', lit ? 0xffb45e : 0xffffff, 0.56, 0.72, u, low, 0.012, lit ? undefined : 'lattice');
  if (lit) for (const k of [-0.14, 0, 0.14]) kit.box('wood', 0x4a2c18, 0.025, 0.72, 0.02, u + k, low, 0.02);
  kit.box('wood', paint, 0.72, 0.09, 0.11, u, low - 0.08, 0.04);
  kit.box('wood', paint, 0.66, 0.07, 0.07, u, low + 0.72, 0.025);
  for (const side of [-1, 1]) kit.box('wood', paint, 0.28, 0.72, 0.035, u + side * 0.43, low, 0.028, 0, new THREE.Euler(0, side * 0.12, 0));
}

// The rounded arris where two faces meet, on the run that ends there.
function corner(souk: Souk, run: WallRun): void {
  const { kit } = souk;
  const tone = PLASTER[run.theme][0]!;
  const height = run.outer ? SOUK_PERIMETER_HEIGHT : SOUK_WALL_HEIGHT;
  const geometry = new THREE.CylinderGeometry(CORNER, CORNER, height - BOTTOM, 5, 1, true, 0, Math.PI / 2);
  kit.add('plaster', geometry, tone, run.length - CORNER, (height + BOTTOM) / 2, -CORNER);
  kit.add('plaster', new THREE.SphereGeometry(CORNER, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2), 0xf1d2a8, run.length - CORNER, height - 0.1, -CORNER);
}

// The inside of a cut: back, sides, roof and floor, out to the face.
function recess(souk: Souk, o: Opening, depth: number, tone: number, ground: number): void {
  const { kit } = souk;
  const bulge = o.top > o.spring ? (Math.hypot((o.right - o.left) / 2, rise(o.right - o.left)) - (o.right - o.left) / 2) : 0;
  const left = o.left - bulge - 0.005;
  const right = o.right + bulge + 0.005;
  const w = right - left;
  const mid = (left + right) / 2;
  const h = o.top - o.sill;
  kit.panel('plaster', tone, w, h, mid, o.sill, -depth);
  kit.add('plaster', new THREE.PlaneGeometry(depth, h), tone, left, o.sill + h / 2, -depth / 2, new THREE.Euler(0, Math.PI / 2, 0));
  kit.add('plaster', new THREE.PlaneGeometry(depth, h), tone, right, o.sill + h / 2, -depth / 2, new THREE.Euler(0, -Math.PI / 2, 0));
  kit.add('plaster', new THREE.PlaneGeometry(w, depth), tone, mid, o.top, -depth / 2, new THREE.Euler(Math.PI / 2, 0, 0));
  kit.lay(o.sill > ground + 0.2 ? 'wood' : 'stone', o.sill > ground + 0.2 ? 0x9a6b40 : 0xb89c80, w, depth, mid, o.sill, -depth / 2);
}

// Small squares of cut tile round a doorway.
function tiledFrame(souk: Souk, o: Opening, tile: string): void {
  const { kit } = souk;
  const side = 0.13;
  for (const x of [o.left - side / 2, o.right + side / 2]) {
    for (let y = o.sill; y < o.spring - 0.01; y += side) kit.panel('art', 0xffffff, side, Math.min(side, o.spring - y), x, y, 0.014, tile);
  }
  const half = (o.right - o.left) / 2;
  const lift = rise(o.right - o.left);
  const radius = Math.hypot(half, lift) + side / 2;
  const from = Math.atan2(-lift, half);
  const span = Math.PI - 2 * from;
  const count = Math.ceil((span * radius) / side);
  for (let i = 0; i < count; i++) {
    const a = from + ((i + 0.5) / count) * span;
    const x = (o.left + o.right) / 2 + Math.cos(a) * radius;
    const y = o.spring + lift + Math.sin(a) * radius;
    kit.add('art', new THREE.PlaneGeometry((span * radius) / count + 0.005, side), 0xffffff, x, y, 0.016, new THREE.Euler(0, 0, a - Math.PI / 2), tile);
  }
}

function furnish(souk: Souk, bay: Bay, floor: number, opening: Opening | null): void {
  const { kit } = souk;
  const random = seeded(bay.seed);
  const depth = recessDepth(bay);
  const tone = PLASTER[bay.theme][(bay.variant + 1) % PLASTER[bay.theme].length]!;
  const wood = WOODS[bay.variant % WOODS.length]!;
  const paint = pick(PAINTS, random);
  const u = bay.u;
  if (bay.kind === 'carpet') return bay.theme === 'spice' || (bay.theme === 'entrance' && bay.variant % 2 === 1) ? basketWall(souk, bay, floor, random) : carpet(souk, bay, floor, random);
  if (bay.kind === 'mirror') {
    const w = Math.min(0.9, bay.width - 0.3);
    kit.box('wood', 0x8a5a34, w + 0.14, 1.94, 0.04, u, floor + 0.25, 0.02, 0.02);
    kit.panel('metal', 0x8fa8b8, w, 1.8, u, floor + 0.32, 0.046);
    // A streak of light across the glass.
    kit.add('plain', new THREE.PlaneGeometry(0.07, 1.5), 0xe8f4ff, u - w * 0.18, floor + 1.25, 0.048, new THREE.Euler(0, 0, -0.22));
    for (const x of [-w / 2, w / 2]) kit.box('metal', 0xd9ae58, 0.04, 1.8, 0.03, u + x, floor + 0.32, 0.05);
    kit.turned('metal', 0xd9ae58, [[0.001, 0], [0.09, 0.02], [0.001, 0.2]], u, floor + 2.16, 0.04);
    return;
  }
  if (bay.kind === 'sign' || !opening || depth === 0) return signFront(souk, bay, floor, random);

  const w = opening.right - opening.left;
  const inner = bay.kind === 'door' ? 0x5a3f30 : bay.theme === 'shoe' ? 0xf2dfbc : bay.kind === 'shutter' ? 0x9a7458 : tone;
  recess(souk, opening, depth, bay.kind === 'bike' || bay.kind === 'cart' ? tone : inner, floor);

  if (bay.kind === 'door') {
    kit.panel('art', 0xffffff, w + 0.12, opening.top - opening.sill, u, opening.sill, -depth + 0.012, `door${bay.variant}`);
    tiledFrame(souk, opening, `zellige${(bay.variant + 1) % 4}`);
    kit.box('stone', 0xc9ad8c, w + 0.2, 0.05, 0.16, u, floor - 0.01, 0.04);
    if (bay.mass > 0 && bay.variant % 2 === 0) kit.panel('art', 0xffffff, w, 0.36, u, opening.top + 0.14, 0.014, 'arch');
    // Only where the paving is level: a flat mat would float over a slope.
    const level = [-0.4, 0.4].every((dx) => [0.14, 0.7].every((dz) => Math.abs(walkHeight(bay.run.x0 + bay.run.tx * (u + dx * w) + bay.run.nx * dz, bay.run.z0 + bay.run.tz * (u + dx * w) + bay.run.nz * dz) - walkFloorAt(bay.run, u)) < 0.04));
    if (random() < 0.5 && level) kit.lay('decal', 0xffffff, w * 0.8, 0.55, u, walkFloorAt(bay.run, u) + 0.025, 0.42, `mat${bay.variant % 2}`);
    return;
  }
  if (bay.kind === 'arch') {
    tiledFrame(souk, opening, `zellige${bay.variant}`);
    kit.panel('art', 0xffffff, w * 0.72, opening.spring - opening.sill - 0.25, u, opening.sill + 0.12, -depth + 0.012, `rug${Math.floor(random() * 8)}`);
    lantern(souk, u, opening.top - 0.28, -depth * 0.45, 0.5, bay.variant, Math.floor(random() * 9));
    kit.rod('metal', 0x6a5030, [u, opening.top - 0.28, -depth * 0.45], [u, opening.top, -depth * 0.45], 0.008);
    if (opening.sill < floor + 0.2) {
      souk.put('pottery', u - w * 0.22, opening.sill, -depth * 0.55, random() * 6.28, { scale: 0.62 });
      souk.put('basket-tall', u + w * 0.26, opening.sill, -depth * 0.5, random() * 6.28, { scale: 0.8 });
    } else for (let i = -1; i <= 1; i++) jar(souk, u + i * w * 0.27, opening.sill, -depth * 0.55, 0.24 + random() * 0.14, pick(DYES, random));
    return;
  }
  if (bay.kind === 'bike') {
    // Turned side on: the models are long along z.
    if (bay.variant % 2 === 0) souk.put('bicycle', u, opening.sill, -depth * 0.52, Math.PI / 2, { scale: Math.min(1, (w - 0.1) / 1.7) });
    else souk.put('moped', u, opening.sill, -depth * 0.52, Math.PI / 2, { scale: Math.min(0.85, (w - 0.1) / 2) });
    tiledFrame(souk, opening, `zellige${bay.variant}`);
    return;
  }
  if (bay.kind === 'cart') return juiceCart(souk, bay, opening, depth, random);

  // A shop: its frame, its light, and what it sells.
  kit.box('wood', paint, w + 0.22, 0.14, 0.09, u, opening.top - (bay.kind === 'niche' && bay.variant % 2 ? -0.02 : 0.02), 0.02, 0.02);
  if (bay.kind === 'shutter') {
    const red = DOOR_WOOD[bay.variant % DOOR_WOOD.length]!;
    for (const x of [opening.left - 0.035, opening.right + 0.035]) kit.box('wood', red, 0.09, opening.top - floor, 0.08, x, floor, 0.02, 0.01);
    // The panelled double doors stand folded open inside the doorway.
    for (const [x, turn] of [[opening.left + 0.035, Math.PI / 2 - 0.12], [opening.right - 0.035, Math.PI / 2 + 0.12]] as const) kit.with(x, opening.sill, -0.02, turn, () => doorLeaf(souk, Math.min(w / 2, depth * 0.85), 2.25, red));
    carvedLintel(souk, u, opening.top, w, red);
    if (bay.variant % 2 === 0) tiledCanopy(souk, u, opening.top + 0.62, w);
  } else {
    if (opening.sill > floor + 0.3) kit.box('wood', wood, w + 0.16, 0.07, 0.14, u, opening.sill - 0.07, 0.0, 0.02);
    if (bay.variant % 2 === 0) for (const x of [opening.left - 0.03, opening.right + 0.03]) kit.box('wood', paint, 0.07, opening.top - opening.sill, 0.05, x, opening.sill, 0.012);
  }
  kit.box('glow', 0xffd9a0, w * 0.55, 0.035, 0.05, u, Math.min(opening.spring, opening.top) - 0.1, -0.14);
  stock(souk, bay, opening, depth, random);
  // Clothes hung beside the opening, flat against the wall.
  if (random() < 0.3) {
    const x = random() < 0.5 ? opening.left - 0.12 : opening.right + 0.12;
    kit.softly(() => {
      for (let i = 0; i < 3; i++) kit.panel('fabric', pick(DYES, random), 0.24, 0.9 - i * 0.18, x + (i - 1) * 0.03, floor + 1.35 + i * 0.16, 0.03 + i * 0.012);
    });
  }
  if (random() < 0.18) hangingSign(souk, opening.left - 0.05, floor + 2.85, `sign${signFor(bay.theme, random)}`);
  if (bay.kind === 'shutter') return;
  if (random() < 0.35) {
    kit.panel('art', 0xffffff, Math.min(1.3, w), 0.3, u, opening.top + 0.16, 0.03, `sign${signFor(bay.theme, random)}`);
  } else if (random() < 0.3) tiledCanopy(souk, u, opening.top + 0.28, w);
  else if (random() < 0.45) awningShade(souk, bay, opening, random);
  if (random() < 0.3) wovenLamp(souk, opening.right - 0.1, Math.min(opening.spring, floor + 2.5), 0.16, 0.32);
}

const SIGN_OF: Record<Theme, readonly number[]> = {
  spice: [1, 7, 13], leather: [4, 0, 13], lantern: [2, 7, 14], shoe: [0, 5, 6], jewellery: [3, 11, 15], entrance: [12, 14, 10, 9], shop: [8],
};
const signFor = (theme: Theme, random: () => number) => pick(SIGN_OF[theme], random);

// A short striped canvas over a shopfront, well over head height.
function awningShade(souk: Souk, bay: Bay, o: Opening, random: () => number): void {
  const colour = pick(DYES, random);
  const out = 0.55;
  souk.kit.softly(() => {
    souk.kit.add('fabric', new THREE.PlaneGeometry(o.right - o.left + 0.2, out * 1.08), colour, bay.u, o.top + 0.3, out / 2, new THREE.Euler(-Math.PI / 2 + 0.4, 0, 0));
    for (let x = o.left - 0.05; x < o.right; x += 0.17) souk.kit.add('fabric', new THREE.CircleGeometry(0.085, 6, Math.PI, Math.PI), colour, x + 0.08, o.top + 0.09, out, undefined);
  });
}

function signFront(souk: Souk, bay: Bay, floor: number, random: () => number): void {
  const { kit } = souk;
  const u = bay.u;
  const paint = pick(PAINTS, random);
  const w = Math.min(1.1, bay.width - 0.4);
  kit.panel('art', 0xffffff, w, 0.9, u, floor + 1.1, 0.014, 'lattice');
  for (const y of [1.04, 2.0]) kit.box('wood', paint, w + 0.14, 0.08, 0.08, u, floor + y, 0.015, 0.01);
  for (const x of [-w / 2 - 0.035, w / 2 + 0.035]) kit.box('wood', paint, 0.07, 0.96, 0.06, u + x, floor + 1.08, 0.012);
  kit.panel('art', 0xffffff, Math.min(1.5, bay.width - 0.2), 0.36, u, floor + 2.3, 0.03, `sign${signFor(bay.theme, random)}`);
}

// Baskets, woven plates, hats and bags hung in rows against the wall.
function basketWall(souk: Souk, bay: Bay, floor: number, random: () => number): void {
  const { kit } = souk;
  const w = bay.width - 0.2;
  const n = Math.max(2, Math.floor(w / 0.4));
  kit.softly(() => {
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < n; i++) {
        const x = bay.u - w / 2 + ((i + 0.5) * w) / n;
        const y = floor + 0.75 + row * 0.44 + (i % 2) * 0.06;
        const straw = [0xd9b36a, 0xc89c54, 0xe8cc8c, 0xb88a48][Math.floor(random() * 4)]!;
        kit.add('fabric', new THREE.CylinderGeometry(0.11, 0.18, 0.09, 12), straw, x, y, 0.045, new THREE.Euler(Math.PI / 2, 0, 0));
        kit.add('fabric', new THREE.RingGeometry(0.045, 0.08, 12), pick(DYES, random), x, y, 0.092);
        if (row === 1 && i % 3 === 1) kit.add('fabric', new THREE.CircleGeometry(0.05, 8), pick(DYES, random), x, y, 0.093);
      }
    }
    bagRow(souk, bay.u - w / 2, bay.u + w / 2, floor + 2.55, 0.07, random);
  });
}

// A carpet hung on the wall from its rod, or two narrow ones.
function carpet(souk: Souk, bay: Bay, floor: number, random: () => number): void {
  const { kit } = souk;
  const pair = bay.width > 2.2;
  const count = pair ? 2 : 1;
  const w = (bay.width - 0.3) / count - (pair ? 0.1 : 0);
  for (let i = 0; i < count; i++) {
    const x = bay.u + (i - (count - 1) / 2) * (w + 0.14);
    const h = 1.7 + random() * 0.5;
    const top = floor + 2.75;
    kit.softly(() => {
      kit.panel('art', 0xffffff, w, h, x, top - h, 0.05 + i * 0.008, `rug${Math.floor(random() * 8)}`);
      for (let k = -w / 2 + 0.03; k < w / 2; k += 0.07) kit.box('fabric', 0xe8dcc0, 0.018, 0.11, 0.006, x + k, top - h - 0.11, 0.05 + i * 0.008);
    });
    kit.cylinder('wood', 0x6f4426, 0.025, 0.025, w + 0.16, x, top - 0.025, 0.06, 6, new THREE.Euler(0, 0, Math.PI / 2));
  }
}

function juiceCart(souk: Souk, bay: Bay, o: Opening, depth: number, random: () => number): void {
  const { kit } = souk;
  const z = -depth * 0.5;
  souk.put('juice-cart', bay.u, o.sill, z, -Math.PI / 2);
  // Oranges heaped along the front of the cart.
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 9 - row * 2; i++) {
      kit.add('plain', new THREE.SphereGeometry(0.065, 8, 6), pick([0xf08a12, 0xf59a1c, 0xe87d0c], random), bay.u - 0.6 + (i + row) * 0.13, o.sill + 0.79 + row * 0.1, z + 0.5 - row * 0.05);
    }
  }
  for (let i = 0; i < 4; i++) kit.cylinder('glass', 0xffa020, 0.04, 0.033, 0.13, bay.u + 0.48 + i * 0.1, o.sill + 0.8, z + 0.46, 8);
  kit.panel('art', 0xffffff, 1.3, 1.3, bay.u, o.sill + 1.55, -depth + 0.02, 'menu');
  kit.panel('art', 0xffffff, 1.9, 0.44, bay.u, o.top + 0.12, 0.03, 'sign10');
}

// What a shop sells, set on its sill, its shelves and its back wall, all behind the face.
function stock(souk: Souk, bay: Bay, o: Opening, depth: number, random: () => number): void {
  const { kit } = souk;
  const w = o.right - o.left - 0.08;
  const left = o.left + 0.04;
  const u = (o.left + o.right) / 2;
  const ground = o.sill < walkFloorAt(bay.run, bay.u) + 0.25;
  const head = o.spring - 0.12;
  // m above the sill where the first shelf hangs.
  const first = ground ? 0.85 : 0.5;
  const shelf = (y: number, d = depth * 0.55) => kit.box('wood', 0x8a5a34, o.right - o.left, 0.035, d, u, y, -depth + d / 2);
  const along = (pitch: number, make: (x: number, i: number) => void) => {
    // Phones are given fewer of each.
    const n = Math.max(1, Math.floor(w / (pitch * (kit.lite ? 1.75 : 1))));
    for (let i = 0; i < n; i++) make(left + ((i + 0.5) * w) / n, i);
  };
  // The front row stands on the sill, or on a low step where the sill is the floor.
  let front = o.sill;
  if (ground && bay.theme !== 'leather') {
    front = o.sill + 0.34;
    kit.box('wood', 0x7a4c2a, w, 0.34, depth * 0.55, u, o.sill, -depth * 0.62, 0.02);
    kit.softly(() => kit.panel('art', 0xffffff, w, 0.32, u, o.sill + 0.01, -depth * 0.62 + depth * 0.275 + 0.004, `rug${bay.variant}`));
  }
  const frontZ = ground ? -depth * 0.55 : -depth * 0.4;

  switch (bay.theme) {
    case 'spice': {
      along(0.34, (x, i) => spiceCone(souk, x, front, frontZ, 0.13, SPICES[(i + bay.seed % 7 + 7) % SPICES.length]!));
      for (let y = o.sill + first + 0.2; y < head - 0.3; y += 0.45) {
        shelf(y);
        along(0.24, (x) => jar(souk, x, y + 0.035, -depth * 0.72, 0.22 + random() * 0.14, pick(SPICES, random)));
      }
      if (ground) {
        souk.put('sack', o.left + 0.28, o.sill, -depth * 0.2, random(), { scale: 0.7 });
        souk.put('sack', o.right - 0.28, o.sill, -depth * 0.22, 3 + random(), { scale: 0.62, tint: 0xd8b890 });
      }
      break;
    }
    case 'leather': {
      const hides = bay.variant === 2;
      if (hides) along(0.75, (x, i) => kit.panel('art', 0xffffff, 0.72, Math.min(1.25, head - o.sill - 0.2), x, o.sill + 0.25, -depth + 0.012 + i * 0.001, `hide${i % 2}`));
      else {
        shelf(o.sill + first + 0.3);
        along(0.5, (x, i) => souk.put('satchel', x, o.sill + first + 0.335, -depth * 0.7, 0, { tint: LEATHER[(i + bay.variant) % LEATHER.length] }));
      }
      kit.rod('metal', 0x4a3a2a, [o.left, head - 0.02, -depth * 0.45], [o.right, head - 0.02, -depth * 0.45], 0.012);
      if (!hides) along(0.34, (x) => souk.put('shoulder-bag', x, head - 0.78 * 0.62, -depth * 0.45, random() * 0.4 - 0.2, { scale: 0.62, tint: pick(LEATHER, random) }));
      if (ground) along(0.6, (x, i) => {
        pouffe(souk, x, o.sill, -depth * 0.42, 0.25, 0.3, pick(DYES, random));
        if (i % 2 === 0) pouffe(souk, x + 0.06, o.sill + 0.3, -depth * 0.55, 0.21, 0.26, pick([0x9a5a2c, 0x7a3a1c, 0xc98a4a], random));
      });
      else along(0.55, (x) => pouffe(souk, x, o.sill, -depth * 0.55, 0.19, 0.24, pick(DYES, random)));
      break;
    }
    case 'lantern': {
      for (const [row, z] of [[0, -depth * 0.68], [1, -depth * 0.34]] as const) {
        along(0.36, (x, i) => {
          const size = 0.3 + random() * 0.2;
          const top = head - 0.06 - row * 0.45 - random() * 0.2;
          lantern(souk, x + row * 0.08, top, z, size, i + row + bay.variant, Math.floor(random() * 9));
          kit.rod('metal', 0x5a4428, [x + row * 0.08, top, z], [x + row * 0.08, o.top - 0.02, z], 0.006);
        });
      }
      along(0.42, (x, i) => (i % 2 ? souk.put('copper-pot', x, front, frontZ, random() * 6.28, { scale: 0.85 }) : lantern(souk, x, front + 0.4, frontZ, 0.38, i, i + bay.variant)));
      break;
    }
    case 'shoe': {
      if (bay.variant % 2 === 0) {
        const tints = [0xffffff, 0xffffff, 0xffc8b0, 0xfff0a0, 0xc8e0ff, 0xc8ffd0, 0xffb0c8, 0xffa070];
        for (let y = o.sill + 0.5; y < head - 0.08; y += 0.17) along(0.31, (x) => souk.put('babouche', x, y, -depth + 0.015, random() < 0.5 ? 0 : Math.PI, { tip: -Math.PI / 2, tint: pick(tints, random) }));
        along(0.34, (x) => souk.put('sneaker', x, front, frontZ, random() * 0.6 - 0.3, { scale: 0.85, tint: pick([0xffffff, 0xffffff, 0x9ab8ff, 0xffd060, 0x90e0a0, 0xc0c0c0], random) }));
      } else {
        for (let y = o.sill + 0.32; y < head - 0.2; y += 0.34) {
          shelf(y, depth * 0.45);
          along(0.34, (x) => souk.put(random() < 0.6 ? 'sneaker' : 'babouche', x, y + 0.035, -depth * 0.74, random() * 0.5 - 0.25, { scale: 0.85, tint: pick([0xffffff, 0xffffff, 0x9ab8ff, 0xffd060, 0x90e0a0, 0xff9a9a, 0xc0c0c0], random) }));
        }
        along(0.34, (x) => souk.put('babouche', x, front, frontZ, Math.PI / 2 + random() * 0.3, { tint: pick(DYES, random) }));
      }
      break;
    }
    case 'jewellery': {
      const velvet = [0x5a1622, 0x17244a, 0x14382e, 0x2a1438][bay.variant]!;
      kit.panel('fabric', velvet, o.right - o.left, o.top - o.sill, u, o.sill, -depth + 0.012);
      kit.lay('fabric', velvet, w, depth * 0.55, u, front + 0.004, frontZ);
      along(0.34, (x, i) => {
        if (i % 3 === 0) souk.put('jewel-bust', x, front, frontZ - 0.05, 0, { scale: 0.8, tint: i % 2 ? 0x303030 : 0xffffff });
        else if (i % 3 === 1) {
          kit.box('fabric', velvet, 0.26, 0.08, 0.2, x, front, frontZ, 0.03, new THREE.Euler(0.3, 0, 0));
          for (let k = -1; k <= 1; k++) souk.put('watch', x + k * 0.075, front + 0.1, frontZ, 0, { scale: 0.75, tip: 0.3 });
        } else for (let k = -1; k <= 1; k++) souk.put('perfume', x + k * 0.085, front, frontZ + random() * 0.06, random() * 6.28, { scale: 0.75, tint: pick([0xffffff, 0xffc0d0, 0xffe0a0, 0xc0d0ff], random) });
      });
      for (let y = o.sill + first; y < head - 0.32; y += 0.4) {
        kit.box('glass', 0xc8f0ff, o.right - o.left, 0.012, depth * 0.5, u, y, -depth * 0.74);
        along(0.3, (x, i) => {
          if (i % 2) souk.put(i % 4 === 1 ? 'coffee-pot' : 'copper-pot', x, y + 0.012, -depth * 0.74, random() * 6.28, { scale: 0.8, tint: i % 4 === 1 ? 0xffffff : 0xd8dce4 });
          else {
            kit.turned('metal', 0xd9d6cc, [[0.001, 0], [0.11, 0.015], [0.115, 0.03]], x, y + 0.012, -depth * 0.74, 16);
            kit.turned('metal', pick([0xe8c060, 0xd9d6cc], random), [[0.06, 0], [0.085, 0.05], [0.04, 0.12], [0.055, 0.14]], x, y + 0.03, -depth * 0.74, 12);
          }
        });
      }
      // The case's glass and brass.
      kit.panel('glass', 0xdff4ff, o.right - o.left, o.top - o.sill, u, o.sill, -0.06);
      for (const x of [o.left + 0.015, u, o.right - 0.015]) kit.box('metal', 0xd9ae58, 0.028, o.spring - o.sill, 0.028, x, o.sill, -0.055);
      for (const y of [o.sill, o.spring - 0.03]) kit.box('metal', 0xd9ae58, o.right - o.left, 0.03, 0.035, u, y, -0.055);
      break;
    }
    case 'shop': {
      for (let y = o.sill + (ground ? 0.36 : 0.02); y < head - 0.2; y += 0.34) {
        shelf(y - 0.03, depth * 0.7);
        for (let i = 0; i < 3; i++) roll(souk, u, y, -depth + 0.12 + i * 0.03 + (i % 2) * 0.1, w - 0.1 - random() * 0.15, 0.065 + random() * 0.02, pick(DYES, random));
      }
      break;
    }
    case 'entrance': {
      if (bay.variant % 2 === 0) {
        // A basket seller.
        bagRow(souk, o.left + 0.05, o.right - 0.05, head, -0.12, random);
        for (let y = o.sill + 1.0, row = 0; y < head - 0.55; y += 0.34, row++) along(0.36, (x, i) => kit.with(x, y, -depth + 0.03, 0, () => {
          kit.add('fabric', new THREE.CircleGeometry(0.16, 12), [0xd9b36a, 0xc89c54, 0xe8cc8c][(i + row) % 3]!, 0, 0, 0);
          kit.add('fabric', new THREE.RingGeometry(0.06, 0.1, 12), pick(DYES, random), 0, 0, 0.006);
        }));
        along(0.32, (x, i) => conicalBasket(souk, x, front, frontZ, 0.1 + (i % 2) * 0.03, i, pick(DYES, random)));
        along(0.45, (x, i) => wovenPlate(souk, x, front, frontZ + 0.16, 0.13, pick(DYES, random)));
        if (ground) stool(souk, o.right - 0.22, o.sill, -0.22);
        break;
      }
      along(0.5, (x, i) => {
        if (i % 3 === 0) souk.put('pottery', x, front, frontZ - 0.05, random() * 6.28, { scale: 0.55, tint: pick([0xffffff, 0x80b0d0, 0xf0c070], random) });
        else if (i % 3 === 1) wovenPlate(souk, x, front, frontZ, 0.18, pick(DYES, random), 0.1);
        else {
          jar(souk, x - 0.1, front, frontZ, 0.34, pick(DYES, random));
          souk.put('teapot', x + 0.12, front, frontZ + 0.04, random() * 6.28, { scale: 0.7, tint: 0xd8dce0 });
        }
      });
      shelf(o.sill + first + 0.35);
      along(0.28, (x, i) => (i % 2 ? souk.put('fez', x, o.sill + first + 0.385, -depth * 0.72, random() * 6.28) : jar(souk, x, o.sill + first + 0.385, -depth * 0.72, 0.2 + random() * 0.2, pick(DYES, random))));
      kit.softly(() => kit.panel('art', 0xffffff, w * 0.8, 0.6, u, head - 0.66, -depth + 0.012, `rug${(bay.variant + 3) % 8}`));
      break;
    }
  }
}
