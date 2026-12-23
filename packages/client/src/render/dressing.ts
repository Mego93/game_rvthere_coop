import type { ModelKey } from './modelManifest';
import type { WaterPlane } from './water';

// Step 43c, Task 3: what makes each stage look like its own place. Decor only, placed by the scatter's own rules.
export interface DressingSite {
  seed: number;
  total: number;
  // The point `along` the route with its unit tangent.
  frameAt(along: number): { x: number; z: number; tx: number; tz: number };
  place(key: ModelKey, x: number, z: number, yaw: number, scale: number, reach: readonly [number, number], radius: number, tint?: number): boolean;
  sizeOf(key: ModelKey): number;
  rivers: readonly (WaterPlane & { depthAt(x: number, z: number): number })[];
}

// m from the centre line: soft plants may stand from here, solid things only from SOLID_FROM.
export const SOFT_FROM = 9;
export const SOLID_FROM = 31;
export const SOFT_MAX_HEIGHT = 1.6;
// Each soft plant's height at scale 1, measured on its model.
export const SOFT_HEIGHT: Partial<Record<ModelKey, number>> = {
  'decor.bush.dry': 1, 'decor.bush.thorn': 0.8, 'decor.bush.sage': 0.95, 'decor.grass.dry': 0.51, 'decor.grass.green': 0.43, 'decor.grass.tall': 0.89,
  'decor.grass.reeds': 1.71, 'decor.grass.poppy': 0.56, 'decor.crop.wheat': 0.95, 'decor.crop.maize': 2, 'decor.crop.alfalfa': 0.45, 'decor.agave': 1,
};
// m from the centre line of the rows of palms along the town's pavements, as near as the lamps and as free of colliders.
export const PALM_ROW = 9;

// Which way an item turns: its front to the road, its length along it, its length across it, or any way.
type Turn = 'road' | 'along' | 'across' | 'any';
// A model, its offset along the road and away from it (m), and optionally its scale and turn.
type Item = readonly [key: ModelKey, along: number, out: number, scale?: number, turn?: Turn];
type Group = readonly Item[];

const row = (key: ModelKey, count: number, step: number, out = 0, scale = 1, turn: Turn = 'along'): Item[] => Array.from({ length: count }, (_, i) => [key, i * step, out, scale, turn] as const);

const DESERT = {
  acacia: [['decor.tree.acaciaA', 0, 3, 0.8], ['decor.bush.dry', 3, -2], ['decor.bush.thorn', -3, -1], ['decor.stone.a', 4, 1], ['decor.grass.dry', -4, -3]],
  acacias: [['decor.tree.acaciaB', 0, 1], ['decor.tree.acaciaA', 8, 8, 0.7], ['decor.tree.acaciaB', -9, 6, 0.8], ['decor.rock.boulderD', 3, -1, 1.3], ['decor.bush.thorn', -3, -2]],
  rocks: [['decor.rock.groupA', 0, 1, 1.4], ['decor.cactus.pear', 4, -2], ['decor.cactus.tall', 6, 0], ['decor.agave', -4, -3], ['decor.rock.boulderA', -5, 2]],
  ruin: [['decor.ruin', 0, 2, 1, 'road'], ['decor.palm.dead', 7, 0], ['decor.bush.dry', -6, -2], ['decor.stone.b', 3, -3]],
  tyres: [['decor.tyres', 0, -2, 1.4], ['decor.tyres', 0.2, -2, 1.3], ['decor.tyres', 1.3, -2.2, 1.4], ['decor.tyres', 2.6, -2, 1.4], ['decor.sign.bend', -2.5, -2, 1, 'along'], ['decor.works.barrier', 5, -1, 1, 'along']],
  well: [['decor.street.well', 0, -1], ['decor.street.hay', 3, 1], ['decor.palm.young', -3, 2], ['decor.grass.dry', 1, -3], ['decor.fence.wall', 0, 4, 1]],
  camp: [['decor.tent', 0, 4, 1, 'along'], ['decor.camel', 6, -1], ['decor.street.hay', 4, -3], ['decor.palm.young', -8, 5]],
  palms: [['decor.palm.young', 0, 0, 1.3], ['decor.palm.young', 5, 3], ['decor.palm.young', -4, 4, 1.15], ['decor.palm.young', 9, 1, 0.8], ['decor.grass.tall', 2, -3], ['decor.grass.tall', -3, -2], ['decor.bush.thorn', 6, -3]],
} satisfies Record<string, Group>;

const CITY = {
  palms: [['decor.palm.tall', 0, 2], ['decor.palm.tall', 6, 2], ['decor.palm.tall', 12, 2], ...row('decor.fence.iron', 4, 3.2, -1)],
  market: [['decor.street.crates', 0, -1.5, 1, 'along'], ['decor.stop.food', 4, 0, 1, 'road'], ['decor.street.crates', 8, -1.5, 1, 'along'], ['decor.street.bin', -2, -1.5], ['decor.stall', 13, 0, 1, 'road'], ['decor.moped', -5, -2, 1, 'across']],
  mopeds: [['decor.moped', 0, -2, 1, 'across'], ['decor.moped', 2.4, -2.1, 1, 'across'], ['decor.car.hatchback', 8, -1, 1, 'across'], ['decor.street.bin', -2, -1]],
  rampart: [...row('decor.fence.wall', 5, 9.1, 1, 2), ['decor.palm.tall', 4, -2.5], ['decor.palm.tall', 22, -2.5]],
  square: [['decor.stall', 0, 0, 1.2, 'road'], ['decor.palm.tall', -5, 3], ['decor.palm.tall', 5, 3], ['decor.stall', 7, -1, 1, 'road'], ['decor.stall', -7, -1, 1, 'road'], ['decor.street.crates', 3, -3]],
  works: [['decor.works.barrier', 0, -2, 1, 'along'], ['decor.works.cone', 2, -2.2], ['decor.works.cone', 3.5, -2.2], ['decor.works.gravel', 6, 0]],
} satisfies Record<string, Group>;

const VALLEY = {
  poplars: [['decor.tree.poplarA', 0, 1], ['decor.tree.poplarB', 4, 1.3], ['decor.tree.poplarA', 8, 1, 0.9], ['decor.tree.poplarB', 12, 1.2], ['decor.grass.tall', 2, -2], ['decor.grass.poppy', 6, -2.5]],
  farm: [['decor.house.ochreA', 0, 8, 1, 'road'], ...row('decor.fence.wall', 3, 4.5, 0), ['decor.street.cart', -6, 1, 1, 'along'], ['decor.street.hay', 10, 3], ['decor.tree.olive', -9, 7]],
  terraces: [...row('decor.fence.wall', 6, 4.5, 0), ...row('decor.crop.wheat', 6, 4.5, 3), ...row('decor.fence.wall', 6, 4.5, 6), ...row('decor.crop.alfalfa', 6, 4.5, 9), ['decor.tree.olive', 8, 13]],
  olives: [['decor.tree.olive', 0, 2], ['decor.tree.olive', 7, 5], ['decor.tree.olive', -7, 4], ['decor.rock.groupB', 3, -1], ['decor.grass.tall', -3, -2]],
  cafe: [['decor.building.shopB', 0, 6, 1, 'road'], ['decor.stall', 7, -1, 1, 'road'], ['decor.stall', -7, -1, 1, 'road'], ['decor.street.crates', 4, -2], ['decor.palm.young', -10, 3], ['decor.moped', 10, -2, 1, 'across'], ['decor.tree.poplarA', 12, 6]],
  well: [['decor.street.well', 0, -1], ['decor.tree.olive', 3, 4], ['decor.grass.tall', -2, -2], ['decor.street.hay', -4, 1]],
} satisfies Record<string, Group>;

const MOUNTAIN = {
  village: [['decor.house.mountainA', 0, 5, 1, 'road'], ['decor.house.mountainB', 12, 8, 1, 'road'], ['decor.house.mountainC', -12, 10, 1, 'road'], ['decor.house.mountainB', 4, 20, 1, 'road'], ...row('decor.fence.wall', 4, 4.5, -1)],
  pines: [['decor.pine', 0, 3, 0.8], ['decor.rock.boulderA', 9, 1], ['decor.rock.boulderB', -3, -1, 1.2], ['decor.bush.sage', 3, -2]],
  scree: [['decor.rock.boulderA', 0, 0, 1.8], ['decor.rock.boulderC', 3, 2, 1.5], ['decor.rock.groupA', -5, 1], ['decor.stone.b', 4, -3], ['decor.stone.a', -2, -3], ['decor.bush.sage', 7, 4]],
  stall: [['decor.stop.food', 0, 1, 1, 'road'], ['decor.street.crates', 5, -1, 1, 'along'], ['decor.moped', -4, -1, 1, 'across'], ['decor.sign.direction', -8, -2, 1, 'along']],
  walls: [...row('decor.fence.wall', 5, 4.5, 0), ...row('decor.fence.wall', 4, 4.5, 6), ['decor.bush.sage', 3, 3]],
} satisfies Record<string, Group>;

// A round garden: a ring of low fence, a ring of palms and a pair in the middle.
const ROUNDABOUT: Group = [
  ['decor.palm.pair', 0, 9],
  ...Array.from({ length: 8 }, (_, i) => ['decor.palm.slim', Math.cos((i * Math.PI) / 4) * 7, 9 + Math.sin((i * Math.PI) / 4) * 7] as const),
  ...Array.from({ length: 16 }, (_, i) => ['decor.fence.iron', Math.cos((i * Math.PI) / 8) * 11, 9 + Math.sin((i * Math.PI) / 8) * 11, 1, 'any'] as const),
  ...Array.from({ length: 6 }, (_, i) => ['decor.grass.poppy', Math.cos((i * Math.PI) / 3) * 4, 9 + Math.sin((i * Math.PI) / 3) * 4] as const),
];

const AIRPORT = {
  garden: [['decor.palm.pair', 0, 4], ['decor.palm.slim', 6, 2], ['decor.palm.slim', -6, 2], ['decor.palm.slim', 0, 10], ['decor.grass.poppy', 3, -1], ['decor.grass.poppy', -3, -1], ['decor.agave', 6, -2], ['decor.agave', -6, -2], ...row('decor.fence.iron', 4, 3.2, -3)],
  hotel: [['decor.building.modernA', 0, 16, 0.9, 'road'], ...row('decor.fence.wall', 6, 4.5, 0), ['decor.palm.slim', 6, 3], ['decor.palm.slim', 20, 3], ['decor.car.taxi', 12, -3, 1, 'along']],
  taxis: [['decor.car.taxi', 0, -1.5, 1, 'along'], ['decor.car.taxi', 6, -1.5, 1, 'along'], ['decor.car.taxi', 12, -1.5, 1, 'along'], ['decor.sign.direction', -4, -2, 1, 'along'], ['decor.palm.slim', 6, 3]],
  works: [['decor.works.digger', 0, 4, 1, 'along'], ['decor.works.gravel', 7, 2], ['decor.works.fence', -5, -2, 1, 'along'], ['decor.works.fence', -2, -2, 1, 'along'], ['decor.works.barrier', 5, -2, 1, 'along'], ['decor.works.cone', 8, -2], ['decor.works.light', 10, -2]],
  garage: [['decor.stop.garage', 0, 7, 1, 'road'], ['decor.car.hatchback', -8, -1, 1, 'across'], ['decor.moped', 7, -1, 1, 'across'], ['decor.sign.speed', 10, -2, 1, 'along']],
} satisfies Record<string, Group>;

interface StageLook {
  // Repeated down both sides, a group about every `every` m.
  groups: readonly Group[];
  every: number;
  // Fixed places: the share of the route, the side and the group.
  landmarks: readonly (readonly [share: number, side: 1 | -1, group: Group])[];
  // Soft plants of the strip, and clumps of them per 100 m per side.
  soft: readonly ModelKey[];
  clumps: number;
  // Fields of crop rows in the strip per 100 m per side.
  fields: number;
  // Places a traveller remembers, one every `spotEvery` m on alternate sides, and dense drifts of plants per 100 m per side.
  spots?: readonly Group[];
  spotEvery?: number;
  drifts?: number;
  // m from the centre line of the recurring places, where not at the strip's edge.
  spotLateral?: number;
  // Stands of trees behind the strip, per 100 m per side.
  woods?: readonly ModelKey[];
  stands?: number;
  // Banks of tall shrubs in the middle distance, per 100 m per side.
  thickets?: number;
}

export const STAGE_LOOKS: Readonly<Record<string, StageLook>> = {
  desert: {
    // The camp is a landmark only: a tent and its camels are far the heaviest models.
    groups: [DESERT.acacia, DESERT.acacias, DESERT.palms, DESERT.rocks, DESERT.acacias, DESERT.palms, DESERT.well], every: 34,
    spots: [DESERT.tyres, DESERT.ruin, DESERT.camp, DESERT.tyres, DESERT.ruin], spotEvery: 250, drifts: 1.5,
    woods: ['decor.tree.acaciaA', 'decor.palm.young'], stands: 0.9, thickets: 1.6,
    landmarks: [[0.12, 1, DESERT.camp], [0.38, -1, [...DESERT.ruin, ['decor.ruin', 14, 8, 1.2, 'across']]], [0.64, 1, [...DESERT.well, ['decor.palm.young', 8, 5, 1.3], ['decor.palm.young', -8, 8, 1.2], ['decor.grass.reeds', 2, -3]]], [0.86, -1, [['decor.kasbah', 0, 18], ...DESERT.acacias]]],
    soft: ['decor.grass.dry', 'decor.grass.dry', 'decor.grass.dry', 'decor.grass.dry', 'decor.grass.tall', 'decor.bush.thorn', 'decor.agave'], clumps: 3.5, fields: 0,
  },
  valley: {
    groups: [VALLEY.poplars, VALLEY.farm, VALLEY.olives, VALLEY.poplars, VALLEY.well, VALLEY.terraces], every: 36,
    landmarks: [[0.1, -1, VALLEY.cafe], [0.33, 1, [...VALLEY.farm, ['decor.house.ochreC', 16, 12, 1, 'road']]], [0.6, -1, VALLEY.terraces], [0.84, 1, [['decor.mosque', 0, 16], ...VALLEY.poplars]]],
    soft: ['decor.grass.green', 'decor.grass.green', 'decor.grass.tall', 'decor.grass.poppy', 'decor.grass.dry', 'decor.grass.dry', 'decor.bush.sage'], clumps: 4, fields: 0.9,
  },
  mountain: {
    groups: [MOUNTAIN.pines, MOUNTAIN.scree, MOUNTAIN.walls, MOUNTAIN.village, MOUNTAIN.scree, MOUNTAIN.walls, MOUNTAIN.stall], every: 40,
    spots: [MOUNTAIN.village], spotEvery: 220, spotLateral: 46,
    woods: ['decor.pine'], stands: 1.6, thickets: 1.6,
    landmarks: [[0.15, 1, [...MOUNTAIN.village, ['decor.house.mountainA', 24, 14, 1, 'road']]], [0.4, -1, MOUNTAIN.stall], [0.58, -1, [...MOUNTAIN.village, ['decor.house.mountainC', -22, 18, 1, 'road']]], [0.75, 1, [['decor.cliff.a', 0, 14, 1, 'road'], ['decor.cliff.b', 22, 15, 1, 'road'], ['decor.cliff.c', -22, 15, 1, 'road'], ...MOUNTAIN.scree]]],
    soft: ['decor.grass.dry', 'decor.grass.dry', 'decor.grass.dry', 'decor.bush.sage'], clumps: 2.5, fields: 0,
  },
  city: {
    groups: [CITY.palms, CITY.market, CITY.mopeds, CITY.market, CITY.works], every: 55,
    landmarks: [[0.2, 1, CITY.square], [0.45, -1, CITY.rampart], [0.7, 1, [['decor.mosque', 0, 16], ...CITY.square]], [0.9, -1, CITY.rampart]],
    soft: ['decor.bush.sage', 'decor.grass.dry', 'decor.agave'], clumps: 0.9, fields: 0,
  },
  'airport-road': {
    groups: [AIRPORT.garden, AIRPORT.hotel, AIRPORT.taxis, AIRPORT.works, AIRPORT.garage], every: 45,
    spots: [AIRPORT.hotel, ROUNDABOUT, AIRPORT.hotel, AIRPORT.taxis], spotEvery: 130,
    woods: ['decor.palm.slim'], stands: 0.9, thickets: 1.4,
    landmarks: [[0.2, 1, AIRPORT.garage], [0.48, -1, AIRPORT.works], [0.68, 1, [...AIRPORT.garden, ['decor.palm.pair', 12, 8], ['decor.palm.pair', -12, 8]]], [0.88, -1, AIRPORT.hotel]],
    soft: ['decor.bush.sage', 'decor.grass.dry', 'decor.grass.green', 'decor.grass.poppy'], clumps: 2, fields: 0,
  },
};

// Heights and tints that keep a row of the same block from reading as one.
const BLOCK_SCALES = [0.7, 0.85, 1.02];
const BLOCK_TINTS = [0xffffff, 0xf2c9a8, 0xe9e2c4, 0xd9a58c, 0xcfdbe0];
const HOUSES: readonly ModelKey[] = ['decor.house.ochreA', 'decor.house.ochreB', 'decor.house.ochreC', 'decor.house.ochreD', 'decor.house.ochreE'];
const SHOPS: readonly ModelKey[] = ['decor.building.shopA', 'decor.building.shopB', 'decor.building.shopC'];
const BLOCKS: readonly ModelKey[] = ['decor.building.modernA', 'decor.building.modernB'];
const DOORSTEP: readonly (readonly [ModelKey, Turn, number])[] = [
  ['decor.moped', 'across', 1], ['decor.street.bin', 'road', 1], ['decor.street.crates', 'along', 1], ['decor.street.crates', 'any', 0.8],
  ['decor.stall', 'road', 0.9], ['decor.street.bin', 'road', 1], ['decor.street.cart', 'along', 0.9], ['decor.agave', 'any', 0.9],
];
// The share of the airport road that is a built street.
const AIRPORT_STREET = 0.4;

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function* dressStage(id: string, site: DressingSite): Generator<void> {
  const look = STAGE_LOOKS[id];
  if (!look) return;
  const random = seeded(site.seed ^ 0x6c8e9cf5);
  const between = (a: number, b: number) => a + (b - a) * random();
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)]!;

  const put = (key: ModelKey, along: number, lateral: number, side: number, turn: Turn, scale: number, tint?: number, radius?: number): boolean => {
    if (along < 0 || along > site.total) return false;
    const f = site.frameAt(along);
    const x = f.x - f.tz * lateral * side;
    const z = f.z + f.tx * lateral * side;
    const yaw = turn === 'road' ? Math.atan2(f.tz * side, -f.tx * side) : turn === 'along' ? Math.atan2(-f.tz, f.tx) : turn === 'across' ? Math.atan2(f.tx, f.tz) + Math.PI / 2 * side : random() * Math.PI * 2;
    const soft = SOFT_HEIGHT[key] !== undefined;
    // A shrub grown past the strip's height stays out of it.
    const reach: [number, number] = soft && SOFT_HEIGHT[key]! * scale <= SOFT_MAX_HEIGHT ? [SOFT_FROM, Infinity] : [SOLID_FROM, Infinity];
    return site.place(key, x, z, yaw, scale, reach, radius ?? Math.min(1.6, site.sizeOf(key) * scale * 0.2), tint);
  };

  // The group's first item is tried at a few places near the asked one; the others stand where it stands.
  const group = (items: Group, along: number, side: number, base = 35): boolean => {
    for (let attempt = 0; attempt < 8; attempt++) {
      const at = along + (attempt % 2 === 0 ? 1 : -1) * attempt * 4;
      const where = attempt < 6 ? side : -side;
      const lateral = base + between(-0.5, 2) + (attempt % 3);
      const [first] = items;
      const [key, dAlong, dOut, scale = 1, turn = 'any'] = first!;
      if (!put(key, at + dAlong, lateral + dOut, where, turn, scale)) continue;
      // Crops never stand level.
      for (const [k, da, dd, s = 1, t = 'any'] of items.slice(1)) put(k, at + da, lateral + dd, where, t, s * (k.startsWith('decor.crop') ? between(0.65, 1.25) : t === 'any' ? between(0.9, 1.1) : 1));
      return true;
    }
    return false;
  };

  // Reeds in the shallows and pebbles along the banks of each river.
  for (const river of site.rivers) {
    for (let u = -river.length / 2 - 2; u <= river.length / 2 + 2; u += 1.5) {
      yield;
      for (let v = -river.width / 2; v <= river.width / 2; v += 1.5) {
        const x = river.x + u * Math.cos(river.yaw) + v * Math.sin(river.yaw) + between(-0.6, 0.6);
        const z = river.z - u * Math.sin(river.yaw) + v * Math.cos(river.yaw) + between(-0.6, 0.6);
        const depth = river.depthAt(x, z);
        if (depth > -0.15 && depth < 0.35 && random() < 0.45) site.place('decor.grass.reeds', x, z, random() * Math.PI * 2, between(0.55, 0.9), [SOFT_FROM, Infinity], 0.4);
        else if (depth > -0.8 && depth < -0.15 && random() < 0.3) site.place('decor.stone.a', x, z, random() * Math.PI * 2, between(0.25, 0.33), [SOFT_FROM, Infinity], 0.3);
      }
    }
  }

  for (const [share, side, items] of look.landmarks) {
    yield;
    group(items, share * site.total, side);
  }

  // The last building of each side, so that a gap on the outside of a bend can be walled off.
  let last: { x: number; z: number; half: number } | null = null;
  const frontage = (side: number, along: number, lateral: number, half: number) => {
    const f = site.frameAt(along);
    const here = { x: f.x - f.tz * lateral * side, z: f.z + f.tx * lateral * side, half };
    if (last) {
      const dx = here.x - last.x;
      const dz = here.z - last.z;
      const length = Math.hypot(dx, dz);
      const gap = length - last.half - half;
      if (gap > 2.5 && gap < 30) {
        const count = Math.ceil(gap / 4.5);
        for (let i = 0; i < count; i++) {
          const t = (last.half + ((i + 0.5) * gap) / count) / length;
          site.place('decor.fence.wall', last.x + dx * t, last.z + dz * t, Math.atan2(-dz, dx), 1, [SOLID_FROM, Infinity], 0.3);
        }
      }
    }
    last = here;
  };

  // The street rows: houses and shops shoulder to shoulder, set at the edge of the drivable strip.
  const street = id === 'city' ? site.total : id === 'airport-road' ? site.total * AIRPORT_STREET : 0;
  for (const side of [-1, 1]) {
    last = null;
    for (let along = between(4, 12); along < street; ) {
      yield;
      const modern = id === 'airport-road';
      const roll = random();
      if (roll < (modern ? 0.35 : 0.22)) {
        const key = pick(SHOPS);
        const width = site.sizeOf(key);
        if (put(key, along + width / 2, SOLID_FROM + 6.6, side, 'road', 1, undefined, width * 0.45)) frontage(side, along + width / 2, SOLID_FROM + 6.6, width / 2);
        along += width + between(0.4, 1.4);
      } else if (modern) {
        const key = pick(BLOCKS);
        const scale = pick(BLOCK_SCALES);
        const width = site.sizeOf(key) * scale * (key === 'decor.building.modernB' ? 0.42 : 1);
        const set = SOLID_FROM + site.sizeOf(key) * scale * 0.5 + 3;
        if (put(key, along + width / 2, set, side, 'road', scale, pick(BLOCK_TINTS), width * 0.45)) frontage(side, along + width / 2, set, width / 2);
        along += width + between(1, 3);
      } else {
        const key = pick(HOUSES);
        const width = site.sizeOf(key);
        if (put(key, along + width / 2, SOLID_FROM + 7.8, side, 'road', between(0.92, 1.06), undefined, width * 0.4)) frontage(side, along + width / 2, SOLID_FROM + 7.8, width / 2);
        along += width + (roll > 0.88 ? between(6, 10) : between(0.3, 1.2));
      }
    }
  }

  // What stands on the doorsteps, between the fronts and the edge of the drivable strip.
  for (const side of [-1, 1]) {
    for (let along = between(3, 9); along < street; along += id === 'city' ? between(4, 8) : between(8, 14)) {
      yield;
      const [key, turn, scale] = pick(DOORSTEP);
      put(key, along, SOLID_FROM + between(0.3, 1.8), side, turn, scale, undefined, 0.5);
    }
  }

  // Rows of palms along the pavements.
  if (id === 'city' || id === 'airport-road') {
    for (const side of [-1, 1]) {
      for (let along = id === 'city' ? 12 : site.total * AIRPORT_STREET; along < site.total; along += 16) {
        yield;
        const f = site.frameAt(along);
        const x = f.x - f.tz * PALM_ROW * side;
        const z = f.z + f.tx * PALM_ROW * side;
        site.place(id === 'city' ? 'decor.palm.tall' : 'decor.palm.slim', x, z, random() * Math.PI * 2, between(0.75, 0.95), [PALM_ROW - 0.6, PALM_ROW + 0.6], 0.4);
      }
    }
  }

  // The groups down both sides, turn about, so that no stretch is empty.
  for (const side of [-1, 1]) {
    let turn = Math.floor(random() * look.groups.length);
    for (let along = side < 0 ? 10 : 10 + look.every / 2; along < site.total; along += look.every) {
      yield;
      group(look.groups[turn++ % look.groups.length]!, along + between(-4, 4), side);
    }
  }

  if (look.spots) {
    let n = 0;
    for (let along = look.spotEvery! / 2; along < site.total; along += look.spotEvery!, n++) {
      yield;
      group(look.spots[n % look.spots.length]!, along + between(-30, 30), n % 2 === 0 ? 1 : -1, look.spotLateral);
    }
  }

  // Woods: the far card is four triangles, so trees behind the strip cost next to nothing.
  if (look.woods) {
    for (const side of [-1, 1]) {
      for (let from = 0; from < site.total; from += 100) {
        for (let k = Math.floor(look.stands! + random()); k > 0; k--) {
          yield;
          const along = from + between(0, 100);
          // Past the far-version switch as seen from the road.
          const lateral = between(72, 100);
          for (let i = 10 + Math.floor(random() * 10); i > 0; i--) put(pick(look.woods), along + between(-12, 12), lateral + between(-9, 9), side, 'any', between(0.45, 1.15), undefined, 0.9);
        }
      }
    }
  }

  // Shrubs are a dozen triangles each: the cheap way to fill what lies between the verge and the woods.
  for (const side of [-1, 1]) {
    for (let from = 0; from < site.total && look.thickets; from += 100) {
      for (let k = Math.floor(look.thickets + random()); k > 0; k--) {
        yield;
        const along = from + between(0, 100);
        const lateral = between(36, 62);
        const key = pick(['decor.bush.sage', 'decor.bush.thorn'] as const);
        for (let i = 14 + Math.floor(random() * 14); i > 0; i--) put(key, along + (random() + random() - 1) * 14, lateral + (random() + random() - 1) * 8, side, 'any', between(1.5, 2.8), undefined, 0.4);
      }
    }
  }

  // Soft plants in the strip: clumps, and in the fields rows of one crop.
  const soft = (key: ModelKey, along: number, lateral: number, side: number, turn: Turn, radius: number, grow = 1) => {
    const height = SOFT_HEIGHT[key]!;
    put(key, along, lateral, side, turn, Math.min(SOFT_MAX_HEIGHT / height, between(0.85, 1.25) * grow), undefined, radius);
  };
  for (const side of [-1, 1]) {
    for (let from = 0; from < site.total; from += 100) {
      for (let k = Math.floor(look.fields + random()); k > 0; k--) {
        yield;
        const crop = pick(['decor.crop.wheat', 'decor.crop.maize', 'decor.crop.alfalfa'] as const);
        const start = from + between(0, 60);
        const near = between(10.5, 16);
        for (let line = 0; line < 8; line++) for (let c = 0; c < 8; c++) soft(crop, start + c * 4, near + line * 1.4, side, 'along', 0.6);
      }
      for (let k = Math.floor((look.drifts ?? 0) + random()); k > 0; k--) {
        yield;
        // A long narrow tongue of tufts, thickest in its middle, lying at a slant to the road.
        const along = from + between(0, 100);
        const lateral = between(SOFT_FROM + 1.5, 26);
        const slant = between(-0.25, 0.25);
        const key = pick(look.soft);
        for (let i = Math.floor(between(30, 55)); i > 0; i--) {
          const u = (random() + random() - 1) * 16;
          soft(random() < 0.7 ? 'decor.grass.dry' : key, along + u, lateral + u * slant + (random() + random() - 1) * 3.5, side, 'any', 0.25, 1.8);
        }
      }
      for (let k = Math.floor(look.clumps + random()); k > 0; k--) {
        yield;
        const along = from + between(0, 100);
        const lateral = between(SOFT_FROM + 1, 29);
        const key = pick(look.soft);
        for (let i = 4 + Math.floor(random() * 6); i > 0; i--) soft(i % 4 === 0 ? pick(look.soft) : key, along + between(-4, 4), lateral + between(-2.5, 2.5), side, 'any', 0.3);
      }
    }
  }
}
