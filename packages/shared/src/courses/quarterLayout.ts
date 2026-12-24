import type { Box } from '../course';
import { IDENTITY, deepFreeze, quatFromAxisAngle, vec3 } from '../math';

// The rich quarter as data: metres, x east, z south. Everything solid is in QUARTER_BLOCKS or QUARTER_SOLIDS; the rest is open.

export interface QuarterRect {
  id: string;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

const rect = (id: string, x0: number, x1: number, z0: number, z1: number): QuarterRect => ({ id, x0, x1, z0, z1 });
export const quarterInside = (r: QuarterRect, x: number, z: number): boolean => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;

export const QUARTER_BOUNDS = deepFreeze(rect('bounds', -270, 310, -310, 340));
export const QUARTER_KERB = 0.12;
// The bottom of every block, under the lowest ground.
export const QUARTER_BASE = -2;
export const QUARTER_WALL_HEIGHT = 3.5;
export const QUARTER_STREET = 9;
export const QUARTER_AVENUE = 12;
const pavementOf = (width: number): number => (width >= QUARTER_AVENUE ? 4 : 3);
const halfOf = (width: number): number => width / 2 + pavementOf(width);

export interface QuarterEdge {
  id: string;
  from: string;
  to: string;
  width: number;
  name: string;
  nameAr: string;
  closed?: true;
}

const NODES: Record<string, [number, number]> = {
  start: [40, 290],
  gate: [40, 50],
  north: [40, -30],
  westCorner: [-200, 50],
  roundA: [-200, -120],
  roundB: [-130, -120],
  bigRound: [-130, -255],
  avenue: [-60, -120],
  restaurantWest: [-60, -30],
  cross: [60, -120],
  bay: [60, -30],
  towerNorth: [60, -180],
  northEast: [60, -255],
  tower: [240, -180],
  eastCorner: [240, 50],
  // The ends of the short streets that gates and building sites close.
  startEnd: [40, 320],
  westEnd: [-245, -120],
  bigEnd: [-130, -290],
  southEnd: [-200, 90],
  towerEnd: [285, -180],
};

const STREETS = {
  orangers: ["Boulevard des Orangers", 'شارع البرتقال'],
  remparts: ['Avenue des Remparts', 'شارع الأسوار'],
  jasmin: ['Rue du Jasmin', 'زنقة الياسمين'],
  fontaines: ['Rue des Deux Fontaines', 'زنقة النافورتين'],
  oliviers: ['Avenue des Oliviers', 'شارع الزيتون'],
  palmiers: ['Avenue des Grands Palmiers', 'شارع النخيل'],
  safran: ['Rue du Safran', 'زنقة الزعفران'],
  lanternes: ['Rue des Lanternes', 'زنقة الفوانيس'],
  cigognes: ['Rue des Cigognes', 'زنقة اللقالق'],
  roses: ['Rue des Roses', 'زنقة الورود'],
  tour: ['Avenue de la Tour', 'شارع الصومعة'],
  amandier: ["Rue de l'Amandier", 'زنقة اللوز'],
} as const;

const edge = (id: string, from: string, to: string, width: number, street: keyof typeof STREETS, closed?: true): QuarterEdge => ({ id, from, to, width, name: STREETS[street][0], nameAr: STREETS[street][1], ...(closed ? { closed } : {}) });
const S = QUARTER_STREET;
const A = QUARTER_AVENUE;

export const QUARTER_ROADS: { nodes: Record<string, [number, number]>; edges: QuarterEdge[] } = deepFreeze({
  nodes: NODES,
  edges: [
    edge('boulevard-end', 'startEnd', 'start', A, 'orangers'),
    edge('boulevard', 'start', 'gate', A, 'orangers'),
    edge('remparts-west', 'westCorner', 'gate', A, 'remparts'),
    edge('remparts-east', 'gate', 'eastCorner', A, 'remparts'),
    // The roadworks: the map draws it, nothing passes.
    edge('roadworks', 'gate', 'north', S, 'orangers', true),
    edge('jasmin', 'westCorner', 'roundA', S, 'jasmin'),
    edge('jasmin-end', 'southEnd', 'westCorner', S, 'jasmin'),
    edge('fontaines-end', 'westEnd', 'roundA', S, 'fontaines'),
    edge('fontaines', 'roundA', 'roundB', S, 'fontaines'),
    edge('oliviers-west', 'roundB', 'avenue', A, 'oliviers'),
    edge('oliviers-east', 'avenue', 'cross', A, 'oliviers'),
    edge('palmiers', 'roundB', 'bigRound', A, 'palmiers'),
    edge('palmiers-end', 'bigRound', 'bigEnd', A, 'palmiers'),
    edge('roses', 'bigRound', 'northEast', S, 'roses'),
    edge('cigognes-north', 'northEast', 'towerNorth', S, 'cigognes'),
    edge('cigognes', 'towerNorth', 'cross', S, 'cigognes'),
    edge('cigognes-south', 'cross', 'bay', S, 'cigognes'),
    edge('safran-west', 'restaurantWest', 'north', S, 'safran'),
    edge('safran-east', 'north', 'bay', S, 'safran'),
    edge('lanternes', 'avenue', 'restaurantWest', S, 'lanternes'),
    edge('tour', 'towerNorth', 'tower', A, 'tour'),
    edge('tour-end', 'tower', 'towerEnd', A, 'tour'),
    edge('amandier', 'tower', 'eastCorner', S, 'amandier'),
  ],
});

// `half` is the half side of the square of asphalt, `island` the apothem of the eight-sided island, `lane` the radius the traffic circles at.
export const QUARTER_ROUNDABOUTS = deepFreeze([
  { id: 'roundA', x: -200, z: -120, half: 14, island: 5, lane: 9 },
  { id: 'roundB', x: -130, z: -120, half: 14, island: 5, lane: 9 },
  { id: 'bigRound', x: -130, z: -255, half: 20, island: 10, lane: 15 },
]);
const ROUND_PAVEMENT = 3;

// The ground's height by z: flats and grades of 2.5 % at most, climbing to the north. Every turn of grade is on an even metre, the patch's grid.
const PROFILE: readonly (readonly [z: number, y: number])[] = [[-310, 5.6], [-230, 5.6], [-140, 3.4], [-90, 3.4], [-50, 2.4], [100, 2.4], [200, 0], [340, 0]];
export function quarterHeight(z: number): number {
  for (let i = 1; i < PROFILE.length; i++) {
    const [z1, y1] = PROFILE[i]!;
    const [z0, y0] = PROFILE[i - 1]!;
    if (z <= z1) return y0 + ((y1 - y0) * (z - z0)) / (z1 - z0);
  }
  return PROFILE[PROFILE.length - 1]![1];
}

export const QUARTER_PARK = deepFreeze(rect('park', -120, 52.5, -247.5, -130));
// The park's winding paths, as points along each from 0 to 1.
export const QUARTER_PARK_PATHS: readonly ((t: number) => [number, number])[] = Object.freeze([
  (t: number): [number, number] => [QUARTER_PARK.x0 + t * (QUARTER_PARK.x1 - QUARTER_PARK.x0), (QUARTER_PARK.z0 + QUARTER_PARK.z1) / 2 + Math.sin(t * Math.PI * 3) * 24],
  (t: number): [number, number] => [(QUARTER_PARK.x0 + QUARTER_PARK.x1) / 2 + Math.sin(t * Math.PI * 2.5) * 38, QUARTER_PARK.z0 + t * (QUARTER_PARK.z1 - QUARTER_PARK.z0)],
  (t: number): [number, number] => [(QUARTER_PARK.x0 + QUARTER_PARK.x1) / 2 + Math.cos(t * Math.PI * 2) * 26, (QUARTER_PARK.z0 + QUARTER_PARK.z1) / 2 + Math.sin(t * Math.PI * 2) * 20],
]);
const UNEVEN = 0.05;
const UNEVEN_FADE = 4;

// The asphalt and earth at a point, the park's unevenness included; pavements lie QUARTER_KERB above it.
export function quarterFloor(x: number, z: number): number {
  const p = QUARTER_PARK;
  const inside = Math.min(x - p.x0, p.x1 - x, z - p.z0, p.z1 - z);
  if (inside <= 0) return quarterHeight(z);
  return quarterHeight(z) + UNEVEN * Math.min(1, inside / UNEVEN_FADE) * Math.sin(x * 0.45) * Math.sin(z * 0.55);
}

// The parallel parking space, in a lay-by on the north kerb of the restaurant's street. `yaw` is a car heading west, the side's direction of travel.
export const QUARTER_BAY = deepFreeze({ x: 20, z: -35.7, length: 6.5, width: 2.4, yaw: Math.PI / 2 });
export const QUARTER_LAYBY = deepFreeze(rect('layby', 12, 28, -36.9, -34.5));
const LAYBY_PAVEMENT = rect('layby-pavement', 8, 32, -39.9, -37.5);
export const QUARTER_DOOR = deepFreeze(vec3(20, quarterHeight(-39.9) + QUARTER_KERB, -39.9));
// The closed way north, between its two fences; never open to anyone.
export const QUARTER_WORKS = deepFreeze(rect('works', 32.5, 47.5, -22.5, 40));

const at = (id: string): [number, number] => NODES[id]!;
const along = (e: QuarterEdge, half: number): QuarterRect => {
  const [ax, az] = at(e.from);
  const [bx, bz] = at(e.to);
  return rect(e.id, Math.min(ax, bx) - half, Math.max(ax, bx) + half, Math.min(az, bz) - half, Math.max(az, bz) + half);
};
const open = QUARTER_ROADS.edges.filter((e) => !e.closed);
const square = (id: string, x: number, z: number, half: number): QuarterRect => rect(id, x - half, x + half, z - half, z + half);

export const QUARTER_ASPHALT: readonly QuarterRect[] = deepFreeze([
  ...open.map((e) => along(e, e.width / 2)),
  ...QUARTER_ROUNDABOUTS.map((r) => square(r.id, r.x, r.z, r.half)),
  QUARTER_LAYBY,
]);

// Where anyone can be: streets with their pavements, the roundabouts, the lay-by and the park.
export const QUARTER_OPEN: readonly QuarterRect[] = deepFreeze([
  ...open.map((e) => along(e, halfOf(e.width))),
  ...QUARTER_ROUNDABOUTS.map((r) => square(`${r.id}-round`, r.x, r.z, r.half + ROUND_PAVEMENT)),
  LAYBY_PAVEMENT,
  rect('layby-open', QUARTER_LAYBY.x0, QUARTER_LAYBY.x1, QUARTER_LAYBY.z0, -34.5),
  QUARTER_PARK,
]);

// What the given rectangles leave of the bounds, as strips along x joined along z.
export function complement(taken: readonly QuarterRect[], id: string): QuarterRect[] {
  const b = QUARTER_BOUNDS;
  const cuts = (values: number[], low: number, high: number) => [...new Set(values.map((v) => Math.min(high, Math.max(low, v))))].sort((p, q) => p - q);
  const xs = cuts([b.x0, b.x1, ...taken.flatMap((r) => [r.x0, r.x1])], b.x0, b.x1);
  const zs = cuts([b.z0, b.z1, ...taken.flatMap((r) => [r.z0, r.z1])], b.z0, b.z1);
  const out: QuarterRect[] = [];
  let last = new Map<string, QuarterRect>();
  for (let j = 0; j + 1 < zs.length; j++) {
    const next = new Map<string, QuarterRect>();
    const cz = (zs[j]! + zs[j + 1]!) / 2;
    const row = taken.filter((r) => cz > r.z0 && cz < r.z1);
    let from: number | null = null;
    for (let i = 0; i < xs.length; i++) {
      const built = i + 1 < xs.length && !row.some((r) => quarterInside(r, (xs[i]! + xs[i + 1]!) / 2, cz));
      if (built) from ??= xs[i]!;
      else if (from !== null) {
        const key = `${from}:${xs[i]}`;
        const above = last.get(key);
        if (above) above.z1 = zs[j + 1]!;
        const block = above ?? rect(`${id}-${out.length}`, from, xs[i]!, zs[j]!, zs[j + 1]!);
        if (!above) out.push(block);
        next.set(key, block);
        from = null;
      }
    }
    last = next;
  }
  return out;
}

export const QUARTER_PAVEMENTS: readonly QuarterRect[] = deepFreeze(
  complement([...QUARTER_ASPHALT, QUARTER_PARK, QUARTER_WORKS, ...complement(QUARTER_OPEN, 'closed')], 'pavement'),
);

export type QuarterBlockKind = 'hotel' | 'garden' | 'wall' | 'rampart' | 'casino' | 'restaurant' | 'gate' | 'site';

export interface QuarterBlock extends QuarterRect {
  kind: QuarterBlockKind;
  // The highest paving along it; the top is `floor + h`, the bottom QUARTER_BASE.
  floor: number;
  h: number;
}

const block = (r: QuarterRect, kind: QuarterBlockKind, h: number): QuarterBlock => ({ ...r, kind, h, floor: Math.max(quarterHeight(r.z0), quarterHeight(r.z1)) + QUARTER_KERB });

const NAMED: readonly QuarterBlock[] = [
  block(rect('casino', -232, -207.5, -100, -70), 'casino', 10),
  block(rect('restaurant', 8, 32, -56, -39.9), 'restaurant', 6),
  block(rect('rampart-west', -192.5, 32.5, 34, 40), 'rampart', 7),
  block(rect('rampart-east', 47.5, 232.5, 34, 40), 'rampart', 7),
  block(rect('tower-garden', 250, 300, -240, -190), 'garden', QUARTER_WALL_HEIGHT),
  block(rect('gate-west', -258.5, -252.5, -127.5, -112.5), 'gate', 4),
  block(rect('gate-south', -207.5, -192.5, 97.5, 103.5), 'gate', 4),
  block(rect('gate-start', 30, 50, 330, 336), 'gate', 4),
  block(rect('site-north', -140, -120, -306, -300), 'site', 4),
  block(rect('site-east', 295, 301, -190, -170), 'site', 4),
];

// Joins rectangles that share a whole side, to leave fewer slivers.
function merged(rects: QuarterRect[]): QuarterRect[] {
  const out = rects.map((r) => ({ ...r }));
  for (let changed = true; changed; ) {
    changed = false;
    for (let i = 0; i < out.length; i++) {
      for (let j = out.length - 1; j > i; j--) {
        const a = out[i]!;
        const b = out[j]!;
        const alongX = a.z0 === b.z0 && a.z1 === b.z1 && (a.x1 === b.x0 || b.x1 === a.x0);
        const alongZ = a.x0 === b.x0 && a.x1 === b.x1 && (a.z1 === b.z0 || b.z1 === a.z0);
        if (!alongX && !alongZ) continue;
        out[i] = rect(a.id, Math.min(a.x0, b.x0), Math.max(a.x1, b.x1), Math.min(a.z0, b.z0), Math.max(a.z1, b.z1));
        out.splice(j, 1);
        changed = true;
      }
    }
  }
  return out;
}

// Parcels in the way of the tower's sightlines from the roads: a lower hotel, or garden walls only.
const TOWER_VIEW: Readonly<Record<string, number>> = {
  ...Object.fromEntries([19, 36, 47, 54, 87, 114, 131, 132, 171, 189, 219, 221, 222, 224].map((n) => [`parcel-${n}`, QUARTER_WALL_HEIGHT])),
  'parcel-177': 9,
  'parcel-179': 9,
  'parcel-227': 17,
};

// The longest side of a parcel, and the narrowest that can carry a hotel.
const PARCEL = 40;
const HOTEL_WIDTH = 10;

function parcels(): QuarterBlock[] {
  const out: QuarterBlock[] = [];
  const split = (from: number, to: number, cuts: number[] = []): [number, number][] => {
    const marks = [from, ...cuts.filter((c) => c > from && c < to), to];
    return marks.slice(1).flatMap((end, i) => {
      const start = marks[i]!;
      const n = Math.max(1, Math.ceil((end - start) / PARCEL));
      return Array.from({ length: n }, (_, k): [number, number] => [start + (k * (end - start)) / n, k === n - 1 ? end : start + ((k + 1) * (end - start)) / n]);
    });
  };
  for (const r of merged(complement([...QUARTER_OPEN, QUARTER_WORKS, ...NAMED], 'lot'))) {
    // Cut where the grade turns too, so a parcel's ground climbs one way.
    for (const [x0, x1] of split(r.x0, r.x1)) {
      for (const [z0, z1] of split(r.z0, r.z1, PROFILE.map(([z]) => z))) {
        const narrow = Math.min(x1 - x0, z1 - z0) < HOTEL_WIDTH;
        const n = out.length;
        const planned: QuarterBlockKind = narrow ? 'wall' : (n * 7) % 5 < 2 ? 'garden' : 'hotel';
        const low = TOWER_VIEW[`parcel-${n}`];
        const h = low ?? (planned === 'hotel' ? 9 + ((n * 5) % 4) * 3 : QUARTER_WALL_HEIGHT);
        const kind = planned === 'hotel' && h === QUARTER_WALL_HEIGHT ? 'garden' : planned;
        out.push(block(rect(`parcel-${n}`, x0, x1, z0, z1), kind, h));
      }
    }
  }
  return out;
}

export const QUARTER_BLOCKS: readonly QuarterBlock[] = deepFreeze([...NAMED, ...parcels()]);

export const quarterBlockBox = (b: QuarterBlock): Box => ({
  center: vec3((b.x0 + b.x1) / 2, (b.floor + b.h + QUARTER_BASE) / 2, (b.z0 + b.z1) / 2),
  halfExtents: vec3((b.x1 - b.x0) / 2, (b.floor + b.h - QUARTER_BASE) / 2, (b.z1 - b.z0) / 2),
  rot: IDENTITY,
});

// Every solid thing that is not a block: `w` and `d` along x and z before turning by `yaw` about +y, `h` above `floor`.
export interface QuarterSolid {
  key: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  floor: number;
  yaw?: number;
}

const paved = (x: number, z: number): boolean => QUARTER_PAVEMENTS.some((r) => quarterInside(r, x, z));
const floorAt = (x: number, z: number): number => quarterFloor(x, z) + (paved(x, z) ? QUARTER_KERB : 0);
const solid = (key: string, x: number, z: number, w: number, d: number, h: number, yaw?: number): QuarterSolid => ({ key, x, z, w, d, h, floor: floorAt(x, z), ...(yaw ? { yaw } : {}) });

export const quarterSolidBox = (s: QuarterSolid): Box => ({
  // Sunk a little, so that no gap opens under it on a slope.
  center: vec3(s.x, s.floor + s.h / 2 - 0.1, s.z),
  halfExtents: vec3(s.w / 2, s.h / 2 + 0.1, s.d / 2),
  rot: s.yaw ? quatFromAxisAngle(vec3(0, 1, 0), s.yaw) : IDENTITY,
});

// The two parked cars the space lies between.
const NEIGHBOUR = { w: 4.6, d: 1.9, h: 1.5 };
export const QUARTER_NEIGHBOURS: readonly QuarterSolid[] = deepFreeze(
  [-1, 1].map((side) => solid(side < 0 ? 'quarter.parked.west' : 'quarter.parked.east', QUARTER_BAY.x + (side * (QUARTER_BAY.length + NEIGHBOUR.w)) / 2, QUARTER_BAY.z, NEIGHBOUR.w, NEIGHBOUR.d, NEIGHBOUR.h)),
);

export interface QuarterSign {
  id: string;
  node: string;
  x: number;
  z: number;
  floor: number;
  // The streets named, in French and Arabic.
  streets: { fr: string; ar: string }[];
}

const edgesAt = (node: string): QuarterEdge[] => QUARTER_ROADS.edges.filter((e) => e.from === node || e.to === node);
const runsEast = (e: QuarterEdge): boolean => at(e.from)[1] === at(e.to)[1];
export const QUARTER_JUNCTIONS: readonly string[] = deepFreeze(Object.keys(NODES).filter((node) => edgesAt(node).length >= 3));

export const QUARTER_SIGNS: readonly QuarterSign[] = deepFreeze(
  QUARTER_JUNCTIONS.flatMap((node) => {
    const [x, z] = at(node);
    const edges = edgesAt(node);
    const round = QUARTER_ROUNDABOUTS.find((r) => r.id === node);
    const reach = (east: boolean) => (round ? round.half : Math.max(...edges.filter((e) => runsEast(e) === east).map((e) => e.width / 2), 0)) + 1.2;
    const streets = [...new Map(edges.map((e) => [e.name, { fr: e.name, ar: e.nameAr }])).values()];
    return [-1, 1].map((side, i) => {
      const sx = x + side * reach(false);
      const sz = z + side * reach(true);
      return { id: `${node}-${i}`, node, x: sx, z: sz, floor: floorAt(sx, sz), streets };
    });
  }),
);

export type QuarterLandmarkKind = 'tower' | 'ramparts' | 'park' | 'casino' | 'restaurant' | 'roadworks' | 'hotel';

export interface QuarterLandmark {
  id: string;
  kind: QuarterLandmarkKind;
  label: string;
  x: number;
  z: number;
}

export const QUARTER_TOWER = deepFreeze({ x: 275, z: -215, size: 12, height: 88 });

export const QUARTER_LANDMARKS: readonly QuarterLandmark[] = deepFreeze([
  { id: 'tower', kind: 'tower', label: 'Mosque tower and gardens', x: QUARTER_TOWER.x, z: QUARTER_TOWER.z },
  { id: 'ramparts', kind: 'ramparts', label: 'Ramparts', x: -60, z: 37 },
  { id: 'park', kind: 'park', label: 'Park', x: -34, z: -189 },
  { id: 'casino', kind: 'casino', label: 'Casino Thé à la Menthe', x: -207.5, z: -85 },
  { id: 'restaurant', kind: 'restaurant', label: 'Palais Jade Mahalle', x: QUARTER_DOOR.x, z: QUARTER_DOOR.z },
  { id: 'roadworks', kind: 'roadworks', label: 'Roadworks', x: 40, z: 9 },
  { id: 'hotel-snooze', kind: 'hotel', label: 'Hôtel Sidi Snooze', x: -95, z: -75 },
  { id: 'hotel-oreiller', kind: 'hotel', label: 'Grand Hôtel Oreiller Royal', x: 150, z: -70 },
  { id: 'hotel-siestes', kind: 'hotel', label: 'Riad Les Trois Siestes', x: -165, z: -40 },
  { id: 'hotel-palmier', kind: 'hotel', label: 'Hôtel Le Palmier Fatigué', x: 90, z: 150 },
]);

// Lamps stand a little in from the kerb, palms at the back of the avenues' pavements.
const LAMP_GAP = 30;
const LAMP = { w: 0.3, h: 6 };
const PALM = { w: 0.5, h: 7 };
const CLEAR_OF_NODE = 18;

function street(): QuarterSolid[] {
  const out: QuarterSolid[] = [];
  const clear = (x: number, z: number) =>
    paved(x, z) &&
    !QUARTER_ROUNDABOUTS.some((r) => Math.abs(x - r.x) <= r.half + ROUND_PAVEMENT && Math.abs(z - r.z) <= r.half + ROUND_PAVEMENT) &&
    !(Math.abs(x - QUARTER_BAY.x) < 16 && z < -30 && z > -45) &&
    // Both of its sides lie in this pavement, not in a mouth of a side street.
    [[-0.6, 0], [0.6, 0], [0, -0.6], [0, 0.6]].every(([dx, dz]) => !QUARTER_ASPHALT.some((r) => quarterInside(r, x + dx!, z + dz!)));
  for (const e of open) {
    const [ax, az] = at(e.from);
    const [bx, bz] = at(e.to);
    const length = Math.hypot(bx - ax, bz - az);
    const [tx, tz] = [(bx - ax) / length, (bz - az) / length];
    for (let s = CLEAR_OF_NODE, i = 0; s <= length - CLEAR_OF_NODE; s += LAMP_GAP / 2, i++) {
      const lamp = i % 2 === 0;
      if (!lamp && e.width < QUARTER_AVENUE) continue;
      const side = lamp ? (i % 4 === 0 ? -1 : 1) : i % 4 === 1 ? -1 : 1;
      const offset = lamp ? e.width / 2 + 0.9 : halfOf(e.width) - PALM.w / 2;
      const x = ax + tx * s - tz * side * offset;
      const z = az + tz * s + tx * side * offset;
      if (clear(x, z)) out.push(solid(lamp ? 'quarter.lamp' : 'quarter.palm', x, z, lamp ? LAMP.w : PALM.w, lamp ? LAMP.w : PALM.w, lamp ? LAMP.h : PALM.h));
    }
  }
  return out;
}

// The park's trees on a loose grid, far enough apart to drive between.
function trees(): QuarterSolid[] {
  const p = QUARTER_PARK;
  const out: QuarterSolid[] = [];
  let n = 0;
  for (let x = p.x0 + 12; x <= p.x1 - 10; x += 17) {
    for (let z = p.z0 + 12; z <= p.z1 - 10; z += 17) {
      n += 1;
      const tx = x + ((n * 37) % 9) - 4;
      const tz = z + ((n * 53) % 9) - 4;
      if (QUARTER_ROUNDABOUTS.some((r) => Math.abs(tx - r.x) <= r.half + 5 && Math.abs(tz - r.z) <= r.half + 5)) continue;
      out.push(solid(n % 3 === 0 ? 'quarter.palm' : 'quarter.tree', tx, tz, n % 3 === 0 ? PALM.w : 0.8, n % 3 === 0 ? PALM.w : 0.8, n % 3 === 0 ? PALM.h : 4));
    }
  }
  return out;
}

// An island is four crossed slabs, which make an eight-sided block.
const ISLAND_HEIGHT = 0.6;
const islands = (): QuarterSolid[] =>
  QUARTER_ROUNDABOUTS.flatMap((r) => [0, 1, 2, 3].map((k) => solid('quarter.island', r.x, r.z, r.island * 2, r.island * 2 * Math.tan(Math.PI / 8), ISLAND_HEIGHT, (k * Math.PI) / 4)));

const FENCE = { d: 0.3, h: 3.5 };
const works = (): QuarterSolid[] =>
  [QUARTER_WORKS.z0 + FENCE.d / 2, QUARTER_WORKS.z1 - FENCE.d / 2].map((z) => solid('quarter.works.fence', (QUARTER_WORKS.x0 + QUARTER_WORKS.x1) / 2, z, QUARTER_WORKS.x1 - QUARTER_WORKS.x0, FENCE.d, FENCE.h));

// Beside the paths, clear of them and of the trees.
const park = (): QuarterSolid[] => [
  solid('quarter.kiosk', -34, -192, 3, 3, 3.6),
  ...([[-48, -186], [-20, -190], [-34, -176], [-70, -160], [10, -200], [-80, -205], [20, -160], [-10, -228]] as const).map(([x, z]) => solid('quarter.bench', x, z, 2.4, 0.7, 0.9)),
  ...([[-90, -134], [-45, -134], [-25, -134], [25, -134], [45, -170], [-98.5, -172]] as const).map(([x, z]) => solid('quarter.hedge', x, z, 7, 0.8, 1)),
  ...([[-96.5, -163], [2.5, -232.5], [-79.5, -174], [-1.5, -220], [-52.5, -196], [-24, -201], [-37, -215], [-64, -191], [-6.5, -196], [-66.5, -173], [5.5, -172], [-50.5, -163], [33.5, -164.5], [-7.5, -145.5]] as const).map(([x, z]) => solid('quarter.lamp', x, z, LAMP.w, LAMP.w, LAMP.h)),
];

export const QUARTER_SOLIDS: readonly QuarterSolid[] = deepFreeze([
  ...QUARTER_NEIGHBOURS,
  ...works(),
  ...islands(),
  ...street(),
  ...trees(),
  ...park(),
  ...QUARTER_SIGNS.map((s) => solid('quarter.signPole', s.x, s.z, 0.2, 0.2, 3.2)),
  solid('quarter.tower', QUARTER_TOWER.x, QUARTER_TOWER.z, QUARTER_TOWER.size, QUARTER_TOWER.size, QUARTER_TOWER.height),
]);

// The open roads as a graph, with the parking space as one more node on its street.
const GOAL: [number, number] = [QUARTER_BAY.x, -30];
const links: { a: [number, number]; b: [number, number] }[] = open.flatMap((e) => {
  const a = at(e.from);
  const b = at(e.to);
  return a[1] === GOAL[1] && b[1] === GOAL[1] && (a[0] - GOAL[0]) * (b[0] - GOAL[0]) < 0 ? [{ a, b: GOAL }, { a: GOAL, b }] : [{ a, b }];
});
const keyOf = (p: [number, number]): string => `${p[0]},${p[1]}`;
const toBay = (() => {
  const dist = new Map<string, number>([[keyOf(GOAL), 0]]);
  for (let changed = true; changed; ) {
    changed = false;
    for (const { a, b } of links) {
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (const [from, to] of [[a, b], [b, a]] as const) {
        const next = (dist.get(keyOf(from)) ?? Infinity) + length;
        if (next < (dist.get(keyOf(to)) ?? Infinity) - 1e-9) {
          dist.set(keyOf(to), next);
          changed = true;
        }
      }
    }
  }
  return dist;
})();

// m by open road to the restaurant's parking space, from the nearest point of the nearest open road, the way to it included.
export function roadDistance(x: number, z: number): number {
  let nearest = Infinity;
  let best = Infinity;
  for (const { a, b } of links) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const t = Math.max(0, Math.min(1, ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / (length * length)));
    const gap = Math.hypot(x - a[0] - (b[0] - a[0]) * t, z - a[1] - (b[1] - a[1]) * t);
    const rest = gap + Math.min(t * length + (toBay.get(keyOf(a)) ?? Infinity), (1 - t) * length + (toBay.get(keyOf(b)) ?? Infinity));
    if (gap < nearest - 1e-6 || (gap < nearest + 1e-6 && rest < best)) {
      nearest = gap;
      best = rest;
    }
  }
  return best;
}
