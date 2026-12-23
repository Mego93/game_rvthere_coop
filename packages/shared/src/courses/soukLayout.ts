import type { Box, Market, SellerPost, Spot } from '../course';
import { IDENTITY, deepFreeze, vec3 } from '../math';
import type { SoukKind } from '../story/souk';

// The souk as data: x east, z south, about 120 x 90 m. What is open is listed; everything else inside the bounds is a building.

export interface SoukRect {
  id: string;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

const rect = (id: string, x0: number, x1: number, z0: number, z1: number): SoukRect => ({ id, x0, x1, z0, z1 });

export const SOUK_BOUNDS = deepFreeze(rect('bounds', -60, 60, -45, 45));
export const SOUK_WALL_HEIGHT = 4.5;
export const SOUK_PERIMETER_HEIGHT = 6;
// The bottom of every building, under the deepest paving.
export const SOUK_BASE = -1.5;

export type SoukAreaId = 'spice' | 'leather' | 'lantern' | 'shoe' | 'jewellery';

export const SOUK_AREAS: readonly (SoukRect & { id: SoukAreaId; label: string })[] = deepFreeze([
  { ...rect('spice', -44, -28, -28, -14), id: 'spice' as const, label: 'Spice square' },
  { ...rect('leather', -53, -49, -8, 24), id: 'leather' as const, label: 'Leather alley' },
  { ...rect('lantern', -16, 18, -37, -32), id: 'lantern' as const, label: 'Lantern street' },
  { ...rect('shoe', 30, 48, -36, -22), id: 'shoe' as const, label: 'Shoe corner' },
  { ...rect('jewellery', 42, 45.6, -6, 35), id: 'jewellery' as const, label: 'Jewellery lane' },
]);

export const SOUK_ENTRANCE = deepFreeze(rect('entrance', -14, 14, 24, 43));
export const SOUK_SHOP = deepFreeze(rect('shop', 16, 28, 28, 40));
export const SOUK_PARKING = deepFreeze({ pos: vec3(-7, 0, 35), yaw: 0 });

export const SOUK_ALLEYS: readonly SoukRect[] = deepFreeze([
  rect('spice-north', -36, -33, -40, -28),
  rect('north-row', -36, -13, -40, -37),
  rect('spice-east', -28, -12, -23, -20),
  rect('lantern-stub', -15, -12, -32, -20),
  rect('spice-south', -40, -36.5, -14, 3),
  rect('leather-link', -49, -36.5, 0, 3),
  rect('spice-west', -53, -44, -24, -21),
  rect('leather-north', -53, -49, -21, -8),
  rect('south-west', -49, -30, 20, 23),
  rect('west-rise', -33, -30, 10, 23),
  rect('west-row', -30, -14, 10, 13),
  rect('square-west', -17.6, -14, 10, 30),
  rect('west-spine', -24, -20.6, -20, 10),
  rect('middle-west', -20.6, -4, -6, -2.6),
  rect('spine', -4, 0, -20, 24),
  rect('upper-row', -15, 16, -20, -17),
  rect('lantern-south', 8, 11, -32, -17),
  rect('lantern-east', 18, 33, -36, -33),
  rect('shoe-south', 33, 36, -22, -6),
  rect('jewel-north', 33, 45.6, -9, -6),
  rect('shoe-east', 44, 48, -22, -12),
  rect('east-bend', 44, 54, -12, -9),
  rect('east-edge', 51, 54, -9, 14),
  rect('east-back', 45.6, 54, 11, 14),
  rect('shop-back', 28, 42, 32, 35),
  rect('south-east', 19, 42, 20, 23),
  rect('square-north-east', 14, 22, 24, 27),
  rect('square-link', 19, 22, 20, 27),
  rect('middle-east', 0, 16, -6, -2.6),
  rect('east-spine', 12.6, 16, -20, 12),
  rect('upper-east', 16, 33, -9, -6),
  rect('lower-row', 0, 28, 9, 12),
  rect('east-fall', 25, 28, -9, 23),
]);

// The narrow ways, 1.6 m.
export const SOUK_PASSAGES: readonly SoukRect[] = deepFreeze([
  rect('pass-spice', -36.5, -24, -9, -7.4),
  rect('pass-east', 16, 25, -2, -0.4),
  rect('pass-north', -12, -10.4, -17, -6),
  rect('pass-jewel', 28, 42, 4, 5.6),
]);

export const SOUK_DOORS: readonly SoukRect[] = deepFreeze([rect('shop-door', 14, 16, 32, 34.6)]);

export interface SoukStair extends SoukRect {
  // The heights at x0 and at x1; the steps run along x.
  from: number;
  to: number;
  steps: number;
}

// The roof shortcut: stairs up from the west spine, a deck over the block, stairs down to the spine.
export const SOUK_ROOF = deepFreeze({
  passage: rect('roof', -20.6, -4, 2, 5),
  deck: rect('roof-deck', -15.6, -9, 2, 5),
  height: 2.5,
  stairs: [
    { ...rect('roof-up', -20.6, -15.6, 2, 5), from: 0, to: 2.5, steps: 10 },
    { ...rect('roof-down', -9, -4, 2, 5), from: 2.5, to: 0, steps: 10 },
  ] as SoukStair[],
});

export interface SoukRamp extends SoukRect {
  // m the paving lies under the alleys round it, and m over which it gets there from each edge.
  depth: number;
  ramp: number;
}

export const SOUK_RAMPS: readonly SoukRamp[] = deepFreeze([
  { ...rect('spice-bowl', -44, -28, -28, -14), depth: 1.2, ramp: 4.5 },
  { ...rect('leather-dip', -60, -42, -2, 16), depth: 0.5, ramp: 3 },
  { ...rect('shoe-pit', 33.5, 44.5, -33.5, -24.5), depth: 0.8, ramp: 3.5 },
  { ...rect('jewel-dip', 36, 60, 0, 19), depth: 0.6, ramp: 3 },
]);

// Kept dead flat: the car's square and the foot of the stairs.
const FLAT = [SOUK_ENTRANCE, SOUK_SHOP, rect('roof-flat', -22, -2.5, 1, 6)];
const UNEVEN = 0.04;

export const soukInside = (r: SoukRect, x: number, z: number): boolean => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;

// The paving's height at a point: the dips, and a little unevenness.
export function soukFloor(x: number, z: number): number {
  let y = 0;
  for (const r of SOUK_RAMPS) {
    const inside = Math.min(x - r.x0, r.x1 - x, z - r.z0, r.z1 - z);
    if (inside > 0) y = Math.min(y, -r.depth * Math.min(1, inside / r.ramp));
  }
  return FLAT.some((r) => soukInside(r, x, z)) ? y : y + UNEVEN * Math.sin(x * 0.7) * Math.sin(z * 0.9);
}

export type SoukSide = 'north' | 'south' | 'east' | 'west';

export interface SoukStall {
  id: string;
  kind: SoukKind;
  areaId: SoukAreaId;
  // The middle of its footprint; `floor` is the paving it stands on.
  x: number;
  z: number;
  floor: number;
  // 0 when the front faces north (-z), turning about +y.
  yaw: number;
  // Width along the front, height and depth, before the turn.
  size: { w: number; h: number; d: number };
}

const STALL = { w: 2.2, h: 1.05, d: 0.9 };
const YAW = { north: 0, west: Math.PI / 2, south: Math.PI, east: -Math.PI / 2 } as const;
const front = (yaw: number) => ({ x: -Math.round(Math.sin(yaw)) || 0, z: -Math.round(Math.cos(yaw)) || 0 });
// The lowest paving under a footprint, to the centimetre.
const footing = (x: number, z: number, w: number, d: number): number => {
  const low = Math.min(...[-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => soukFloor(x + (i * w) / 2, z + (j * d) / 2))));
  return Math.round(low * 100) / 100 || 0;
};

const stall = (i: number, areaId: SoukAreaId, kind: SoukKind, x: number, z: number, facing: keyof typeof YAW): SoukStall => {
  const yaw = YAW[facing];
  const turned = facing === 'east' || facing === 'west';
  return { id: `stall-${i}`, kind, areaId, x, z, floor: footing(x, z, turned ? STALL.d : STALL.w, turned ? STALL.w : STALL.d), yaw, size: { ...STALL } };
};

export const SOUK_STALLS: readonly SoukStall[] = deepFreeze([
  stall(0, 'spice', 'spices', -38, -23, 'south'),
  stall(1, 'spice', 'spices', -33, -21, 'west'),
  stall(2, 'spice', 'spices', -37.5, -18.9, 'north'),
  stall(3, 'leather', 'bags', -52.55, -5, 'east'),
  stall(4, 'leather', 'slippers', -52.55, 8, 'east'),
  stall(5, 'leather', 'bags', -52.55, 18, 'east'),
  stall(6, 'lantern', 'lanterns', -8, -36.55, 'south'),
  stall(7, 'lantern', 'lanterns', 3, -36.55, 'south'),
  stall(8, 'lantern', 'lanterns', 13, -36.55, 'south'),
  stall(9, 'shoe', 'sneakers', 36, -35.55, 'south'),
  stall(10, 'shoe', 'slippers', 42, -35.55, 'south'),
  stall(11, 'shoe', 'sneakers', 47.55, -29, 'west'),
  stall(12, 'jewellery', 'watches', 42.45, -2, 'east'),
  stall(13, 'jewellery', 'watches', 42.45, 9, 'east'),
  stall(14, 'jewellery', 'perfume', 45.15, 26, 'west'),
]);

// Every solid thing that is not a building, with the key of what the client draws on it: `w` and `d` along x and z, `h` above `floor`.
export interface SoukSolid {
  key: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  floor: number;
}

const solid = (key: string, x: number, z: number, w: number, d: number, h: number): SoukSolid => ({ key, x, z, w, d, h, floor: footing(x, z, w, d) });

const stallSolid = (s: SoukStall): SoukSolid => {
  const turned = front(s.yaw).x !== 0;
  return { key: `souk.stall.${s.kind}`, x: s.x, z: s.z, w: turned ? s.size.d : s.size.w, d: turned ? s.size.w : s.size.d, h: s.size.h, floor: s.floor };
};

const shop: SoukSolid[] = [
  solid('tailor.counter', 23, 28.45, 3, 0.9, 1),
  solid('tailor.cloths', 18.5, 28.3, 3, 0.6, 2.2),
  solid('tailor.mannequin', 26, 28.3, 0.6, 0.6, 1.8),
  solid('tailor.mannequin', 27.7, 28.3, 0.6, 0.6, 1.8),
  solid('tailor.couch', 20, 39.5, 2.8, 1, 0.9),
  solid('tailor.lowTable', 20, 37.6, 1.2, 0.6, 0.45),
  solid('tailor.teaTable', 24, 39.55, 1.2, 0.9, 0.75),
  solid('tailor.laptopDesk', 27.2, 39.6, 1.6, 0.8, 0.75),
];

const goods: SoukSolid[] = [
  solid('souk.fountain', 3, 31, 2.4, 2.4, 0.7),
  solid('souk.atm', 10, 42.6, 0.9, 0.8, 2),
  solid('souk.planter', -13.4, 41, 1.2, 1.2, 0.8),
  solid('souk.planter', 13.4, 41, 1.2, 1.2, 0.8),
  solid('souk.carpetRolls', -13.6, 26, 0.8, 2.4, 1.1),
  solid('souk.poufs', -49.4, 12, 0.8, 1.6, 0.8),
  solid('souk.hides', -49.4, -4, 0.8, 1.8, 1.3),
  solid('souk.lanternStand', -3, -32.4, 1.6, 0.8, 1.6),
  solid('souk.lanternStand', 16, -32.4, 1.6, 0.8, 1.6),
  solid('souk.shoeRack', 30.4, -26, 0.8, 2.4, 2.2),
  solid('souk.spiceSacks', -43.3, -27.3, 1.4, 1.4, 0.9),
  solid('souk.spiceSacks', -28.7, -14.7, 1.4, 1.4, 0.9),
  solid('souk.crates', -39.6, -12, 0.8, 1.6, 1.2),
  solid('souk.brass', 45.2, 1.5, 0.8, 1.6, 1),
];

export const SOUK_SOLIDS: readonly SoukSolid[] = deepFreeze([...SOUK_STALLS.map(stallSolid), ...shop, ...goods]);

export const soukSolidBox = (s: SoukSolid): Box => ({ center: vec3(s.x, s.floor + s.h / 2, s.z), halfExtents: vec3(s.w / 2, s.h / 2, s.d / 2), rot: IDENTITY });

export const SOUK_OPEN: readonly SoukRect[] = deepFreeze([SOUK_ENTRANCE, SOUK_SHOP, SOUK_ROOF.passage, ...SOUK_AREAS.map((a) => rect(a.id, a.x0, a.x1, a.z0, a.z1)), ...SOUK_ALLEYS, ...SOUK_PASSAGES, ...SOUK_DOORS]);

// The buildings: what no open rectangle covers, as strips along x joined along z.
function buildings(): SoukRect[] {
  const cuts = (values: number[]) => [...new Set(values)].sort((a, b) => a - b);
  const xs = cuts([SOUK_BOUNDS.x0, SOUK_BOUNDS.x1, ...SOUK_OPEN.flatMap((r) => [r.x0, r.x1])]);
  const zs = cuts([SOUK_BOUNDS.z0, SOUK_BOUNDS.z1, ...SOUK_OPEN.flatMap((r) => [r.z0, r.z1])]);
  const out: SoukRect[] = [];
  let open = new Map<string, SoukRect>();
  for (let j = 0; j + 1 < zs.length; j++) {
    const next = new Map<string, SoukRect>();
    let from: number | null = null;
    for (let i = 0; i < xs.length; i++) {
      const built = i + 1 < xs.length && !SOUK_OPEN.some((r) => soukInside(r, (xs[i]! + xs[i + 1]!) / 2, (zs[j]! + zs[j + 1]!) / 2));
      if (built) from ??= xs[i]!;
      else if (from !== null) {
        const key = `${from}:${xs[i]}`;
        const above = open.get(key);
        if (above) above.z1 = zs[j + 1]!;
        const block = above ?? rect(`block-${out.length}`, from, xs[i]!, zs[j]!, zs[j + 1]!);
        if (!above) out.push(block);
        next.set(key, block);
        from = null;
      }
    }
    open = next;
  }
  return out;
}

export const SOUK_BUILDINGS: readonly SoukRect[] = deepFreeze(buildings());

// Stall sellers stand a step in front of their counters.
const POST_GAP = 0.6;
export const SOUK_POSTS: readonly SellerPost[] = deepFreeze(
  SOUK_STALLS.map((s, i) => {
    const out = front(s.yaw);
    const x = s.x + out.x * (s.size.d / 2 + POST_GAP);
    const z = s.z + out.z * (s.size.d / 2 + POST_GAP);
    return { id: `s${i}`, areaId: s.areaId, goods: s.kind, pos: vec3(x, soukFloor(x, z), z), yaw: s.yaw };
  }),
);

export const SOUK_LOOPS: Market['loops'] = deepFreeze([
  [[-51, 1.5], [-51, 21.5], [-31.5, 21.5], [-31.5, 11.5], [-22.3, 11.5], [-22.3, -8.2], [-38.2, -8.2], [-38.2, 1.5]],
  [[-2, 22], [-2, 10.5], [26.5, 10.5], [26.5, 21.5], [20.5, 21.5], [20.5, 25.5], [13, 25.5], [-2, 28]],
  [[-34.5, -38.5], [-14.5, -38.5], [-14.5, -34.5], [9.5, -34.5], [9.5, -18.5], [-13.5, -18.5], [-13.5, -21.5], [-28, -21.5], [-34.5, -24.5]],
  [[34.5, -24], [34.5, -7.5], [43.8, -7.5], [43.8, 12.5], [52.5, 12.5], [52.5, -10.5], [46, -10.5], [46, -24]],
  [[26.5, -7.5], [26.5, 4.8], [43.8, 4.8], [43.8, 21.5], [26.5, 21.5]],
]) as Market['loops'];

const spot = (id: string, kind: Spot['kind'], x: number, z: number, radius: number): Spot => ({ id, kind, pos: vec3(x, soukFloor(x, z), z), radius });

export const SOUK_SPOTS: readonly Spot[] = deepFreeze([
  spot('souk-atm', 'atm', 10, 41.4, 1.5),
  spot('souk-tailor', 'tailor', 23, 30, 1.8),
  spot('souk-couch', 'couch', 20, 38.5, 1.2),
  spot('souk-tea', 'shop', 24, 38.3, 1.2),
  spot('souk-laptop', 'laptop', 26.8, 38.3, 1.2),
]);

export const soukLayout = deepFreeze({
  bounds: SOUK_BOUNDS,
  areas: SOUK_AREAS,
  entrance: SOUK_ENTRANCE,
  shop: SOUK_SHOP,
  parking: SOUK_PARKING,
  alleys: SOUK_ALLEYS,
  passages: SOUK_PASSAGES,
  doors: SOUK_DOORS,
  buildings: SOUK_BUILDINGS,
  roof: SOUK_ROOF,
  ramps: SOUK_RAMPS,
  stalls: SOUK_STALLS,
  solids: SOUK_SOLIDS,
  posts: SOUK_POSTS,
  loops: SOUK_LOOPS,
  spots: SOUK_SPOTS,
  wallHeight: SOUK_WALL_HEIGHT,
  perimeterHeight: SOUK_PERIMETER_HEIGHT,
});
