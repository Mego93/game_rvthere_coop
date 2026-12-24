import { SOUK_ALLEYS, SOUK_AREAS, SOUK_BOUNDS, SOUK_DOORS, SOUK_ENTRANCE, SOUK_OPEN, SOUK_PASSAGES, SOUK_ROOF, SOUK_SOLIDS, SOUK_SHOP, soukFloor, soukInside, type SoukAreaId, type SoukRect } from '@lodgy/shared';

// Where the souk's dressing goes, by seeded rules on the shared layout; soukScene draws it.

export type Theme = SoukAreaId | 'entrance' | 'shop';
export type BayKind = 'niche' | 'shutter' | 'door' | 'arch' | 'carpet' | 'mirror' | 'sign' | 'bike' | 'cart';

// A stretch of building face: it starts at (x0, z0), runs along (tx, tz) and looks along (nx, nz), into the open.
export interface WallRun {
  id: string;
  x0: number;
  z0: number;
  tx: number;
  tz: number;
  nx: number;
  nz: number;
  length: number;
  yaw: number;
  theme: Theme;
  // Whether it bounds the map: those faces are taller.
  outer: boolean;
}

export interface Bay {
  run: WallRun;
  // The middle, in metres along the run.
  u: number;
  width: number;
  kind: BayKind;
  variant: number;
  theme: Theme;
  // m of building behind the face.
  mass: number;
  seed: number;
}

export const NEAR_AREA = 3;
export const OVERHEAD_CLEARANCE = 2.5;

export const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export const hash = (a: number, b: number): number => Math.imul(Math.round(a * 20) + 7919, 374761393) ^ Math.imul(Math.round(b * 20) + 104729, 668265263);

export const soukOpen = (x: number, z: number): boolean => soukInside(SOUK_BOUNDS, x, z) && SOUK_OPEN.some((r) => soukInside(r, x, z));

export function nearestArea(x: number, z: number): { id: SoukAreaId; distance: number } {
  let best = { id: SOUK_AREAS[0]!.id, distance: Infinity };
  for (const area of SOUK_AREAS) {
    const distance = Math.hypot(Math.max(area.x0 - x, 0, x - area.x1), Math.max(area.z0 - z, 0, z - area.z1));
    if (distance < best.distance) best = { id: area.id, distance };
  }
  return best;
}

export const themeAt = (x: number, z: number): Theme => (soukInside(SOUK_SHOP, x, z) ? 'shop' : soukInside(SOUK_ENTRANCE, x, z) ? 'entrance' : nearestArea(x, z).id);

const cuts = (values: number[]) => [...new Set(values)].sort((a, b) => a - b);

export function wallRuns(): WallRun[] {
  const xs = cuts([SOUK_BOUNDS.x0, SOUK_BOUNDS.x1, ...SOUK_OPEN.flatMap((r) => [r.x0, r.x1])]);
  const zs = cuts([SOUK_BOUNDS.z0, SOUK_BOUNDS.z1, ...SOUK_OPEN.flatMap((r) => [r.z0, r.z1])]);
  const filled = (i: number, j: number) => i >= 0 && j >= 0 && i + 1 < xs.length && j + 1 < zs.length && soukOpen((xs[i]! + xs[i + 1]!) / 2, (zs[j]! + zs[j + 1]!) / 2);
  const out: WallRun[] = [];
  const push = (ax: number, az: number, bx: number, bz: number, nx: number, nz: number) => {
    const tx = nz;
    const tz = -nx || 0;
    // The start is the end the tangent leads away from.
    const [x0, z0] = (bx - ax) * tx + (bz - az) * tz >= 0 ? [ax, az] : [bx, bz];
    const length = Math.abs(bx - ax) + Math.abs(bz - az);
    const mx = x0 + (tx * length) / 2 + nx * 0.1;
    const mz = z0 + (tz * length) / 2 + nz * 0.1;
    const b = SOUK_BOUNDS;
    const outer = (nx === 1 && x0 === b.x0) || (nx === -1 && x0 === b.x1) || (nz === 1 && z0 === b.z0) || (nz === -1 && z0 === b.z1);
    out.push({ id: `run-${out.length}`, x0, z0, tx, tz, nx, nz, length, yaw: Math.atan2(nx, nz), theme: themeAt(mx, mz), outer });
  };
  // Along each grid line, join the edges that separate open from built the same way round.
  const scan = (lines: readonly number[], steps: readonly number[], side: (line: number, step: number, after: boolean) => boolean, emit: (line: number, from: number, to: number, facing: number) => void) => {
    for (let l = 0; l < lines.length; l++) {
      let from = 0;
      let facing = 0;
      for (let s = 0; s < steps.length; s++) {
        let here = 0;
        if (s + 1 < steps.length) {
          const before = side(l, s, false);
          const after = side(l, s, true);
          if (before !== after) here = after ? 1 : -1;
        }
        if (here === facing) continue;
        if (facing !== 0) emit(lines[l]!, steps[from]!, steps[s]!, facing);
        from = s;
        facing = here;
      }
    }
  };
  scan(zs, xs, (j, i, after) => filled(i, after ? j : j - 1), (z, a, b, facing) => push(a, z, b, z, 0, facing));
  scan(xs, zs, (i, j, after) => filled(after ? i : i - 1, j), (x, a, b, facing) => push(x, a, x, b, facing, 0));
  return out;
}

const RECESS: Record<BayKind, number> = { niche: 0.6, shutter: 0.8, door: 0.22, arch: 0.55, carpet: 0, mirror: 0, sign: 0, bike: 0.85, cart: 1.45 };

// How deep a bay is cut into the building.
export const recessDepth = (bay: Bay): number => Math.max(0, Math.min(RECESS[bay.kind], bay.mass / 2 - 0.04));

function massBehind(run: WallRun, u: number, width: number): number {
  let mass = 3.2;
  for (const du of [-width / 2 + 0.03, 0, width / 2 - 0.03]) {
    for (let d = 0.1; d < mass; d += 0.1) {
      if (soukOpen(run.x0 + run.tx * (u + du) - run.nx * d, run.z0 + run.tz * (u + du) - run.nz * d)) mass = d;
    }
  }
  return mass;
}

const WEIGHTS: Record<Theme, Partial<Record<BayKind, number>>> = {
  spice: { niche: 5, shutter: 3, door: 1.2, arch: 1.5, carpet: 1, sign: 1 },
  leather: { niche: 5, shutter: 3, door: 1, arch: 1, carpet: 2, sign: 1 },
  lantern: { niche: 4, shutter: 2, door: 1.5, arch: 4, carpet: 1, sign: 1 },
  shoe: { niche: 7, shutter: 3, door: 0.7, arch: 0.7, carpet: 0.5, sign: 1 },
  jewellery: { niche: 6, shutter: 2, door: 1.2, arch: 1.5, carpet: 0.7, sign: 1 },
  entrance: { niche: 2, shutter: 1, door: 3, arch: 2.5, carpet: 3, sign: 1 },
  shop: { niche: 4, mirror: 3, arch: 1.5, carpet: 2 },
};

const DOORWAY = 0.3;
const blocked = (x: number, z: number): boolean => soukInside(SOUK_ROOF.passage, x, z) || SOUK_DOORS.some((d) => x >= d.x0 - DOORWAY && x <= d.x1 + DOORWAY && z >= d.z0 - DOORWAY && z <= d.z1 + DOORWAY);

export function bays(): Bay[] {
  const out: Bay[] = [];
  const taken: Record<'bike' | 'cart', { x: number; z: number }[]> = { bike: [], cart: [] };
  for (const run of wallRuns()) {
    if (run.length < 1.6) continue;
    const random = seeded(hash(run.x0 + run.nx, run.z0 + run.nz));
    let u = 0.3 + random() * 0.2;
    let previous = '';
    while (run.length - 0.3 - u >= 1.2) {
      let width = Math.min(1.6 + random() * 1.3, run.length - 0.3 - u);
      const at = (d: number) => ({ x: run.x0 + run.tx * d + run.nx * 0.05, z: run.z0 + run.tz * d + run.nz * 0.05 });
      let special: 'bike' | 'cart' | null = null;
      // The juice cart stands in a deep arch on the entrance square's west side; a bicycle and a scooter in two alleys.
      const roomy = Math.min(2.6, run.length - 0.3 - u);
      const mid = at(u + roomy / 2);
      if (run.theme === 'entrance' && run.nx === 1 && taken.cart.length === 0 && roomy >= 2.4 && mid.z > 30 && massBehind(run, u + roomy / 2, roomy) >= 3) special = 'cart';
      else if (run.theme !== 'shop' && run.theme !== 'entrance' && taken.bike.length < 2 && roomy >= 2.2 && massBehind(run, u + roomy / 2, roomy) >= 1.8 && taken.bike.every((p) => Math.hypot(p.x - mid.x, p.z - mid.z) > 40) && random() < 0.3) special = 'bike';
      if (special) width = roomy;
      const centre = u + width / 2;
      const gap = 0.22 + random() * 0.5;
      if ([u, centre, u + width].some((d) => blocked(at(d).x, at(d).z))) {
        u += 0.5;
        continue;
      }
      const mass = massBehind(run, centre, width);
      const p = at(centre);
      const theme = themeAt(p.x, p.z);
      let kind: BayKind = special ?? 'niche';
      if (!special) {
        const entries = Object.entries(WEIGHTS[theme]) as [BayKind, number][];
        let pick = random() * entries.reduce((sum, [, w]) => sum + w, 0);
        kind = entries.find(([, w]) => (pick -= w) < 0)?.[0] ?? 'niche';
        if (mass < 0.5 && RECESS[kind] > 0.3) kind = random() < 0.5 ? 'carpet' : 'door';
        if (width < 1.5 && (kind === 'shutter' || kind === 'carpet')) kind = 'niche';
      }
      let variant = Math.floor(random() * 4);
      if (`${kind}${variant}` === previous) variant = (variant + 1) % 4;
      previous = `${kind}${variant}`;
      if (special) taken[special].push(p);
      out.push({ run, u: centre, width, kind, variant, theme, mass, seed: hash(p.x, p.z) });
      u += width + gap;
    }
  }
  return out;
}

// The paving as it is stood on: the shared terrain's metre cells, split as its triangles are.
export function paveHeight(x: number, z: number): number {
  const i = Math.floor(x - SOUK_BOUNDS.x0);
  const j = Math.floor(z - SOUK_BOUNDS.z0);
  const x0 = SOUK_BOUNDS.x0 + i;
  const z0 = SOUK_BOUNDS.z0 + j;
  const [fx, fz] = [x - x0, z - z0];
  if (fx + fz <= 1) {
    const h = soukFloor(x0, z0);
    return h + (soukFloor(x0 + 1, z0) - h) * fx + (soukFloor(x0, z0 + 1) - h) * fz;
  }
  const h = soukFloor(x0 + 1, z0 + 1);
  return h + (soukFloor(x0, z0 + 1) - h) * (1 - fx) + (soukFloor(x0 + 1, z0) - h) * (1 - fz);
}

export function walkHeight(x: number, z: number): number {
  const { passage, deck, height, stairs } = SOUK_ROOF;
  if (soukInside(passage, x, z)) {
    if (x >= deck.x0 && x <= deck.x1) return height;
    const stair = stairs.find((s) => x >= s.x0 && x <= s.x1);
    if (stair) {
      const k = Math.min(stair.steps - 1, Math.floor((x - stair.x0) / ((stair.x1 - stair.x0) / stair.steps)));
      const rise = Math.abs(stair.to - stair.from) / stair.steps;
      return stair.to > stair.from ? stair.from + (k + 1) * rise : stair.from - k * rise;
    }
  }
  return paveHeight(x, z);
}

const overlaps = (a: { x0: number; x1: number; z0: number; z1: number }, b: SoukRect) => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;
const floorUnder = (x0: number, x1: number, z0: number, z1: number) => Math.max(...[x0, (x0 + x1) / 2, x1].flatMap((x) => [z0, (z0 + z1) / 2, z1].map((z) => walkHeight(x, z))));

const openSky = () => [SOUK_ENTRANCE, SOUK_SHOP, SOUK_ROOF.passage, ...SOUK_AREAS.filter((a) => a.id === 'spice' || a.id === 'shoe')];
const COVERED = () => [...SOUK_ALLEYS, ...SOUK_PASSAGES, ...SOUK_AREAS.filter((a) => a.id === 'leather' || a.id === 'jewellery')];

export interface Awning {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  y: number;
  kind: 'reed' | 'cloth' | 'slats';
  variant: number;
  // Whether the alley runs along x.
  alongX: boolean;
}

export function awnings(): Awning[] {
  const out: Awning[] = [];
  const skip = openSky();
  for (const r of COVERED()) {
    const alongX = r.x1 - r.x0 >= r.z1 - r.z0;
    const [from, to] = alongX ? [r.x0, r.x1] : [r.z0, r.z1];
    const random = seeded(hash(r.x0, r.z0) ^ 77);
    let at = from + random() * 1.5;
    while (at < to - 1.2) {
      const long = Math.min(to - at, 1.8 + random() * 2.2);
      const piece = alongX ? { x0: at, x1: at + long, z0: r.z0, z1: r.z1 } : { x0: r.x0, x1: r.x1, z0: at, z1: at + long };
      const y = floorUnder(piece.x0, piece.x1, piece.z0, piece.z1) + 3.35 + random() * 0.5;
      const kind = random() < 0.4 ? 'reed' : random() < 0.65 ? 'cloth' : 'slats';
      if (!skip.some((s) => overlaps(piece, s)) && !out.some((other) => overlaps(piece, { id: '', ...other }))) out.push({ ...piece, y, kind, variant: Math.floor(random() * 5), alongX });
      at += long + 0.9 + random() * 2.4;
    }
  }
  return out;
}

export interface Hung {
  kind: 'lanterns' | 'wire' | 'washing';
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  // The ends' height, how far the middle sags, and how far what hangs reaches below the line.
  y: number;
  sag: number;
  drop: number;
  count: number;
}

export function strings(): Hung[] {
  const out: Hung[] = [];
  const across = (r: { x0: number; x1: number; z0: number; z1: number }, at: number, alongX: boolean, lean: number) =>
    alongX ? { x0: at - lean, z0: r.z0, x1: at + lean, z1: r.z1 } : { x0: r.x0, z0: at - lean, x1: r.x1, z1: at + lean };
  const add = (kind: Hung['kind'], line: { x0: number; z0: number; x1: number; z1: number }, lift: number, sag: number, drop: number, count: number) => {
    const floor = floorUnder(Math.min(line.x0, line.x1), Math.max(line.x0, line.x1), Math.min(line.z0, line.z1), Math.max(line.z0, line.z1));
    out.push({ kind, ...line, y: floor + lift, sag, drop, count });
  };
  const lantern = SOUK_AREAS.find((a) => a.id === 'lantern')!;
  const random = seeded(4111);
  for (let x = lantern.x0 + 0.5; x < lantern.x1; x += 0.95) add('lanterns', across(lantern, x, true, random() * 0.4 - 0.2), 4.15 + random() * 0.2, 0.25, 0.55 + random() * 0.35, 7);
  for (const r of [...SOUK_ALLEYS, ...SOUK_PASSAGES, ...SOUK_AREAS.filter((a) => a.id === 'leather' || a.id === 'jewellery'), SOUK_ENTRANCE]) {
    const alongX = r.x1 - r.x0 >= r.z1 - r.z0;
    const [from, to] = alongX ? [r.x0, r.x1] : [r.z0, r.z1];
    const own = seeded(hash(r.x0, r.z0) ^ 1234);
    const square = r === SOUK_ENTRANCE;
    for (let at = from + 1 + own() * 2; at < to - 0.8; at += 2.2 + own() * 2.4) {
      const line = across(r, at, alongX, own() * 0.8 - 0.4);
      if (overlaps({ x0: Math.min(line.x0, line.x1) - 0.1, x1: Math.max(line.x0, line.x1) + 0.1, z0: Math.min(line.z0, line.z1) - 0.1, z1: Math.max(line.z0, line.z1) + 0.1 }, SOUK_ROOF.passage)) continue;
      const pick = own();
      if (pick < 0.4) add('lanterns', line, square ? 4.5 : 4.1, 0.2, 0.55, 2 + Math.floor(own() * 3));
      else if (pick < 0.65 && !square) add('washing', line, 4.25, 0.18, 0.75, 4);
      else add('wire', line, 4.0 + own() * 0.4, 0.3, 0, 0);
    }
  }
  return out;
}

export interface Lamp {
  x: number;
  z: number;
  y: number;
  radius: number;
  strength: number;
}

export function lamps(): Lamp[] {
  const out: Lamp[] = [];
  const skip = new Set<string>(['roof']);
  for (const r of SOUK_OPEN) {
    if (skip.has(r.id)) continue;
    const nx = Math.ceil((r.x1 - r.x0) / 5.5);
    const nz = Math.ceil((r.z1 - r.z0) / 5.5);
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < nz; j++) {
        const x = r.x0 + ((i + 0.5) * (r.x1 - r.x0)) / nx;
        const z = r.z0 + ((j + 0.5) * (r.z1 - r.z0)) / nz;
        if (out.some((o) => Math.hypot(o.x - x, o.z - z) < 2.5)) continue;
        const bright = r === SOUK_SHOP || soukInside(SOUK_SHOP, x, z) ? 1.1 : nearestArea(x, z).id === 'lantern' && nearestArea(x, z).distance < 1 ? 1.2 : 0.9;
        out.push({ x, z, y: walkHeight(x, z) + 3, radius: 5.5, strength: bright });
      }
    }
  }
  for (const s of SOUK_SOLIDS) if (s.key === 'souk.isle.lamp') out.push({ x: s.x, z: s.z, y: s.floor + 4.5, radius: 8, strength: 1.2 });
  const { deck, height, stairs } = SOUK_ROOF;
  const z = (deck.z0 + deck.z1) / 2;
  out.push({ x: (deck.x0 + deck.x1) / 2, z, y: height + 2.6, radius: 5.5, strength: 1 });
  for (const s of stairs) out.push({ x: (s.x0 + s.x1) / 2, z, y: 4, radius: 5.5, strength: 0.9 });
  return out;
}

export interface Decal {
  kind: 'drain' | 'mat' | 'stain' | 'puddle';
  x: number;
  z: number;
  w: number;
  d: number;
  turn: number;
  variant: number;
}

export function decals(): Decal[] {
  const out: Decal[] = [];
  const random = seeded(90210);
  const inset = (from: number, to: number, size: number) => from + size / 2 + random() * Math.max(0, to - from - size);
  for (const r of SOUK_OPEN) {
    if (r.id === 'roof' || r === SOUK_SHOP) continue;
    const area = (r.x1 - r.x0) * (r.z1 - r.z0);
    const count = Math.ceil(area / 16);
    const alongX = r.x1 - r.x0 >= r.z1 - r.z0;
    for (let i = 0; i < count; i++) {
      const pick = random();
      const kind = pick < 0.14 ? 'drain' : pick < 0.3 ? 'mat' : pick < 0.82 ? 'stain' : 'puddle';
      const size = kind === 'drain' ? 0.5 : kind === 'mat' ? 0.8 : kind === 'puddle' ? 0.7 + random() * 0.8 : 0.6 + random() * 1.4;
      const w = Math.min(kind === 'mat' && alongX ? 1.3 : size, r.x1 - r.x0 - 0.1);
      const d = Math.min(kind === 'mat' && !alongX ? 1.3 : kind === 'drain' ? size : size * (kind === 'mat' ? 0.65 : 0.8), r.z1 - r.z0 - 0.1);
      out.push({ kind, x: inset(r.x0, r.x1, w), z: inset(r.z0, r.z1, d), w, d, turn: kind === 'mat' || kind === 'drain' ? 0 : random() * 6.28, variant: Math.floor(random() * 4) });
    }
  }
  return out;
}
