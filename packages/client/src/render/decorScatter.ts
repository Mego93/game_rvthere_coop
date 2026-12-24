import { CORRIDOR_BERM_FADE, CORRIDOR_BERM_MARGIN, CORRIDOR_OUTER, ROAD_WIDTH, STAGE_IDS, corridorHeightAt, corridorOf, rotate, routeFrame, segmentRanges, type BuiltCourse, type Box, type CourseDef, type Placed, type SegmentDef, TOWN_LENGTH } from '@lodgy/shared';
import { landmarkPoses, RUIN_RADIUS } from './agafayLayout';
import { STONY_COURSE } from './stonyHills';
import { dressStage } from './dressing';
import { stopBuildingBox } from './stopBuilding';
import { waterPlanes } from './water';
import { MODEL_MANIFEST, type ModelKey } from './modelManifest';
import { mountainLand } from './mountainLand';
import { mountainPlants } from './mountainPlants';
import { mountainTown } from './mountainTown';
import { landHeight, routeDistance, surfaceYAt, terrainHeight } from './terrain';

export interface DecorPlacement {
  model: ModelKey;
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
  // Multiplies the model's colour, for buildings that would otherwise all look alike.
  tint?: number;
}

export interface ScatterOptions {
  // Length of the built-up end of the route; courses shorter than twice this have no city.
  cityLength?: number;
  // Off leaves the stages' landmarks, groups and strip plants out: the themes' own tables alone.
  dressing?: boolean;
}

export const CITY_LENGTH = 600;
const NEAR_MIN = 5;
const NEAR_MAX = 30;
// m, the least distance round a piece of mountain decor that is checked for a sheer drop.
const SHEER_REACH = 5;
// m from the road, within which the mountain's scattered decor gives way to the town.
const TOWN_REACH = 30;
const FAR_MIN = 31;
const STOP_MARGIN = 3;
const OBJECT_CLEARANCE = 3;
const WATER_MARGIN = 2;
export const SHOP_APART = 150;
// m kept clear round a stop's building.
const BUILDING_MARGIN = 0.5;
const MUD_MARGIN = 1;
const WALL_MARGIN = 1;
const LIGHT_OFFSET = 7;
const BUILDING_MAX = 45;
// Near items are the only decor a vehicle drives over: nothing taller than this (metres, longest side).
export const NEAR_MAX_SIZE = 0.7;
const HILL_MIN = 60;
const HILL_MAX = 250;
const HILL_CLEARANCE = 70;
// The cliff models are 1:1:1 blocks; sunk into the ground they become mesas of this visible height (metres).
const HILL_RISE: readonly [number, number] = [8, 20];
// Height of each cliff model relative to its longest side.
const CLIFF_HEIGHT: Partial<Record<ModelKey, number>> = { 'decor.cliff.a': 0.74, 'decor.cliff.b': 0.71, 'decor.cliff.c': 0.74 };
const SIGNATURE_MIN = 2;
// Corridor courses (step 32): the land beside the road is drawn from the shared heights; the hills move out beyond the ridge.
// Share of the table's scrub density the band adds beyond the shoulders.
export const BAND_SHRUBS = 0.12;
export const HILL_BEYOND = CORRIDOR_OUTER + 10;
export const BAND: readonly [number, number] = [FAR_MIN + 3, CORRIDOR_OUTER];
// Step 33 decor on corridor courses (distances from the centre line, metres).
export const VILLAGE_SPACING: readonly [number, number] = [1500, 2300];
export const VILLAGE_HALF = 120;
export const KASBAH_ZONE: readonly [number, number] = [48, 84];
export const MOSQUE_ZONE: readonly [number, number] = [50, 95];
export const STALL_ZONE: readonly [number, number] = [32.6, 37];
export const STALL_REACH = 24;
export const ROADSIDE_ZONE: readonly [number, number] = [32.6, 36];
export const CLIFFS_ZONE: readonly [number, number] = [CORRIDOR_OUTER + 12, 210];
export const MOUNTAINS_ZONE: readonly [number, number] = [450, 800];
// Rocks on the berms around obstacles: lateral band and how far past the berm they continue.
export const BERM_ROCK_ZONE: readonly [number, number] = [33.5, 38.5];
export const BERM_ROCK_REACH = CORRIDOR_BERM_MARGIN + CORRIDOR_BERM_FADE;
// Agafay's camps (step 41c): a Bedouin tent with camels around it, a camp every CAMP_SPACING m of road, at this distance from the centre line; decor only, no colliders.
export const CAMP_SPACING: readonly [number, number] = [330, 520];
export const CAMP_FIRST: readonly [number, number] = [160, 320];
export const CAMP_ZONE: readonly [number, number] = [40, 66];
export const CAMP_CAMELS: readonly [number, number] = [2, 3];

// Per 100 m of route per side; lights and poles alternate, 2 each = one structure per 25 m.
export const DECOR_DENSITY = {
  road: { scrub: 12, grass: 25, stones: 6, rocks: 2, palms: 1.2, cactus: 0.6, fields: 0.35, hills: 0.6 },
  sand: { scrub: 10, grass: 4, stones: 6, rocks: 1, palms: 4, cactus: 1.5, fields: 0, hills: 0.6 },
  ford: { scrub: 6, grass: 30, stones: 14, rocks: 4, palms: 1.5, cactus: 0, fields: 0, hills: 0.6 },
  pit: { scrub: 12, grass: 25, stones: 6, rocks: 2, palms: 1.2, cactus: 0.6, fields: 0.35, hills: 0.6 },
  bank: { scrub: 8, grass: 12, stones: 8, rocks: 4, palms: 0.6, cactus: 0.6, fields: 0, hills: 0.6 },
  roadworks: { scrub: 6, grass: 12, stones: 6, rocks: 1.5, palms: 0.6, cactus: 0, fields: 0, hills: 0.6 },
  city: { scrub: 6, grass: 8, stones: 2, palms: 2.5, trees: 1.2, buildings: 7, houses: 4, lights: 4, poles: 5, fences: 2, hills: 0.6 },
} as const;

type Density = Partial<Record<string, number>>;

// Step 40 themes: the densities a stage changes in its open (non-city) zones, per 100 m of route per side.
export const THEME_DENSITY: Partial<Record<NonNullable<CourseDef['theme']>, Density>> = {
  desert: { palms: 3, cactus: 1.5, fields: 0 },
  valley: { palms: 0, cactus: 0, scrub: 8, grass: 25, trees: 22, rocks: 1, fields: 0 },
  mountain: { palms: 0.3, cactus: 0, scrub: 14, grass: 6, stones: 5, rocks: 4, trees: 0, fields: 0 },
};
// Agafay is bare: stones and rocks, a few dry plants, nothing tall.
const AGAFAY_DENSITY: Density = { palms: 0, trees: 0, cactus: 0, hills: 0, fields: 0, scrub: 1.5, grass: 2.5, stones: 12, rocks: 1.6 };
// The share of the airport stage, from its start, that is built up.
export const AIRPORT_CITY_SHARE = 0.4;
// Parked cars stand this far from the centre line (the lane edge is ROAD_WIDTH / 2) and are decor only.
// Beyond the drivable strip: driving through a parked car looks broken.
export const PARKED_LATERAL = 32.2;
export const PARKED_SPACING: readonly [number, number] = [14, 34];
// Mountain houses come in clusters beside the road, at this distance from the centre line.
export const ADOBE_ZONE: readonly [number, number] = [34, 52];
export const ADOBE_CLUSTER_SPACING: readonly [number, number] = [280, 520];
export const KASBAH_LANDMARK_ZONE: readonly [number, number] = [60, 110];
// m, half the landmark's footprint at scale 1 (its width and depth, measured on the model).
export const KASBAH_HALF_FOOTPRINT = { x: 20, z: 16.5 };
const FOOTPRINT_SAMPLES = 9;
const KASBAH_DISTANCE_COST = 0.05;
// m of relief under the kasbah's footprint that its base still hides.
const KASBAH_MAX_RELIEF = 3;
// m above the road, higher than which the kasbah is perched on the ridge, out of sight behind its lip.
const KASBAH_MAX_ABOVE = 6;
// m from the road, the nearest the kasbah stands.
const KASBAH_NEAREST = 56;

// The ground heights under a footprint turned by `yaw` (the way the renderer turns a model), sampled on a grid.
function footprintHeights(groundAt: (x: number, z: number) => number, x: number, z: number, yaw: number, halfX: number, halfZ: number): number[] {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const heights: number[] = [];
  for (let i = 0; i < FOOTPRINT_SAMPLES; i++) {
    for (let j = 0; j < FOOTPRINT_SAMPLES; j++) {
      const lx = (i / (FOOTPRINT_SAMPLES - 1) - 0.5) * 2 * halfX;
      const lz = (j / (FOOTPRINT_SAMPLES - 1) - 0.5) * 2 * halfZ;
      heights.push(groundAt(x + lx * cos + lz * sin, z - lx * sin + lz * cos));
    }
  }
  return heights;
}

// The highest ground under the footprint, so an upright model on it never sinks.
export function footprintTop(groundAt: (x: number, z: number) => number, x: number, z: number, yaw: number, halfX: number, halfZ: number): number {
  return Math.max(...footprintHeights(groundAt, x, z, yaw, halfX, halfZ));
}

function footprintBottom(groundAt: (x: number, z: number) => number, x: number, z: number, yaw: number, halfX: number, halfZ: number): number {
  return Math.min(...footprintHeights(groundAt, x, z, yaw, halfX, halfZ));
}

const keys = <T extends string>(...list: T[]) => list;
const ochre = keys<ModelKey>('decor.house.ochreA', 'decor.house.ochreB', 'decor.house.ochreC', 'decor.house.ochreD', 'decor.house.ochreE');
const boulders = keys<ModelKey>('decor.rock.boulderA', 'decor.rock.boulderB', 'decor.rock.boulderC', 'decor.rock.boulderD', 'decor.rock.groupA', 'decor.rock.groupB');
const shops = keys<ModelKey>('decor.building.shopA', 'decor.building.shopB', 'decor.building.shopC');
const MODELS = {
  scrub: keys<ModelKey>('decor.bush.dry', 'decor.bush.sage', 'decor.bush.thorn'),
  grass: keys<ModelKey>('decor.grass.dry', 'decor.grass.green'),
  stones: keys<ModelKey>('decor.stone.a', 'decor.stone.b'),
  rocks: boulders,
  palms: keys<ModelKey>('decor.palm.young', 'decor.palm.tall', 'decor.palm.slim'),
  cactus: keys<ModelKey>('decor.cactus.pear', 'decor.cactus.tall'),
  trees: keys<ModelKey>('decor.tree.olive', 'decor.tree.acaciaB'),
  crops: keys<ModelKey>('decor.crop.wheat', 'decor.crop.maize', 'decor.crop.alfalfa'),
  buildings: [...shops, ...ochre],
  houses: ochre,
  hills: keys<ModelKey>('decor.cliff.a', 'decor.cliff.b', 'decor.cliff.c'),
  lights: keys<ModelKey>('decor.light.single'),
  poles: keys<ModelKey>('decor.pole'),
  fences: keys<ModelKey>('decor.fence.iron', 'decor.fence.wall'),
};

// Each stage's own set, so that a course fetches and shows only what belongs there.
const THEME_MODELS: Partial<Record<NonNullable<CourseDef['theme']>, Partial<typeof MODELS>>> = {
  desert: {
    scrub: ['decor.bush.dry', 'decor.bush.thorn'],
    grass: ['decor.grass.dry'],
    rocks: ['decor.rock.boulderA', 'decor.rock.boulderD', 'decor.rock.groupA'],
    palms: ['decor.palm.dead', 'decor.palm.young', 'decor.tree.acaciaA', 'decor.tree.acaciaB'],
  },
  valley: {
    scrub: ['decor.bush.sage', 'decor.bush.thorn'],
    grass: ['decor.grass.green', 'decor.grass.tall', 'decor.grass.poppy', 'decor.grass.reeds'],
    rocks: ['decor.rock.groupB', 'decor.rock.boulderD'],
    palms: ['decor.palm.young'],
    trees: ['decor.tree.poplarA', 'decor.tree.poplarB', 'decor.tree.olive'],
    houses: ['decor.house.ochreA', 'decor.house.ochreC'],
  },
  mountain: {
    scrub: ['decor.bush.sage'],
    grass: ['decor.grass.dry'],
    rocks: ['decor.rock.boulderA', 'decor.rock.boulderB', 'decor.rock.boulderC'],
    palms: ['decor.pine'],
  },
  city: {
    // Few kinds: the street itself takes most of the phone's download budget.
    scrub: ['decor.bush.sage', 'decor.bush.thorn'],
    rocks: ['decor.rock.boulderD'],
    trees: ['decor.tree.olive'],
    palms: ['decor.palm.tall'],
  },
  airport: {
    scrub: ['decor.bush.sage'],
    grass: ['decor.grass.dry'],
    palms: ['decor.palm.slim', 'decor.palm.pair'],
    buildings: ['decor.building.modernA', 'decor.building.modernB'],
    houses: ['decor.building.modernA', 'decor.building.modernB'],
    lights: ['decor.light.double'],
  },
};
const MOUNTAIN_HOUSES = keys<ModelKey>('decor.house.mountainA', 'decor.house.mountainB', 'decor.house.mountainC');

const NEAR_KINDS = ['scrub', 'grass', 'stones', 'lights', 'poles'] as const;
export const NEAR_ALLOWED_MODELS: ReadonlySet<string> = new Set(NEAR_KINDS.flatMap((kind) => [MODELS, ...Object.values(THEME_MODELS)].flatMap((set) => set[kind] ?? [])));

type Facing = 'random' | 'face' | 'along';
interface Spec {
  keys: readonly ModelKey[];
  scale: readonly [number, number];
  // Collision spacing between decor, metres.
  radius: number;
  zone: readonly [min: number, max: number];
  facing: Facing;
}

const NEAR: readonly [number, number] = [NEAR_MIN + 0.5, NEAR_MAX - 0.5];
const SPECS: Record<string, Spec> = {
  hills: { keys: MODELS.hills, scale: [1, 2], radius: 0, zone: [HILL_MIN, HILL_MAX], facing: 'random' },
  buildings: { keys: MODELS.buildings, scale: [0.9, 1.1], radius: 7, zone: [FAR_MIN + 0.5, BUILDING_MAX - 1], facing: 'face' },
  houses: { keys: MODELS.houses, scale: [0.9, 1.1], radius: 6, zone: [FAR_MIN + 0.5, BUILDING_MAX - 1], facing: 'face' },
  trees: { keys: MODELS.trees, scale: [0.8, 1.2], radius: 3, zone: [FAR_MIN + 1, 60], facing: 'random' },
  rocks: { keys: MODELS.rocks, scale: [0.8, 1.8], radius: 2, zone: [FAR_MIN + 1, 130], facing: 'random' },
  palms: { keys: MODELS.palms, scale: [0.85, 1.25], radius: 2.2, zone: [FAR_MIN + 1, 110], facing: 'random' },
  cactus: { keys: MODELS.cactus, scale: [0.8, 1.3], radius: 1, zone: [FAR_MIN + 1, 90], facing: 'random' },
  scrub: { keys: MODELS.scrub, scale: [0.6, 1], radius: 0.6, zone: NEAR, facing: 'random' },
  grass: { keys: MODELS.grass, scale: [0.6, 1], radius: 0.4, zone: NEAR, facing: 'random' },
  stones: { keys: MODELS.stones, scale: [0.6, 1], radius: 0.4, zone: NEAR, facing: 'random' },
  fences: { keys: MODELS.fences, scale: [1, 1], radius: 1.2, zone: [FAR_MIN + 2, FAR_MIN + 8], facing: 'along' },
  crops: { keys: MODELS.crops, scale: [0.9, 1.2], radius: 0.6, zone: [FAR_MIN + 4, 90], facing: 'random' },
};
// Larger decor is placed first so smaller decor makes way for it.
const ORDER = ['hills', 'buildings', 'houses', 'trees', 'rocks', 'palms', 'cactus', 'fences', 'scrub', 'stones', 'grass'] as const;
const SIGNATURE: Record<string, string> = { sand: 'palms', ford: 'rocks', bank: 'rocks' };

const FENCE_RUN = 5;
const FIELD_ROWS = 5;
const FIELD_COLUMNS = 6;
// m, along and across the road: the crop cards are 4 m long rows.
const FIELD_SPACING = 4;
const FIELD_ROW_SPACING = 1.3;

export function seedFromId(id: string): number {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619);
  return hash >>> 0;
}

// mulberry32
function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const sizeOf = (key: ModelKey): number => {
  const target = MODEL_MANIFEST[key].targetSize;
  return typeof target === 'number' ? target : Math.max(target.x, target.y, target.z);
};

interface Frame {
  x: number;
  z: number;
  // Unit tangent and the unit normal on the +side.
  tx: number;
  tz: number;
}

interface Zone {
  type: SegmentDef['type'];
  from: number;
  to: number;
  city: boolean;
}

function localBox(box: Box, x: number, z: number): { x: number; z: number } {
  const local = rotate({ x: -box.rot.x, y: -box.rot.y, z: -box.rot.z, w: box.rot.w }, { x: x - box.center.x, y: 0, z: z - box.center.z });
  return { x: local.x, z: local.z };
}

// The scatter as steps (one per placement attempt), so a caller can spread it over time; scatterDecor drains it.
export function* scatterDecorSteps(course: BuiltCourse, def: CourseDef | null, seed: number, options: ScatterOptions = {}): Generator<void, DecorPlacement[]> {
  if (!def || course.route.length < 2) return [];
  const corridor = corridorOf(course);
  const rng = prng(seed);
  const between = (a: number, b: number) => a + (b - a) * rng();

  const cumulative = [0];
  for (let i = 1; i < course.route.length; i++) {
    cumulative.push(cumulative[i - 1]! + Math.hypot(course.route[i]![0] - course.route[i - 1]![0], course.route[i]![1] - course.route[i - 1]![1]));
  }
  const total = cumulative[cumulative.length - 1]!;
  const frameAt = (along: number): Frame => {
    let lo = 0;
    let hi = cumulative.length - 2;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (cumulative[mid]! <= along) lo = mid;
      else hi = mid - 1;
    }
    const [x0, z0] = course.route[lo]!;
    const [x1, z1] = course.route[lo + 1]!;
    const length = cumulative[lo + 1]! - cumulative[lo]! || 1;
    const t = Math.min(1, Math.max(0, (along - cumulative[lo]!) / length));
    return { x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t, tx: (x1 - x0) / length, tz: (z1 - z0) / length };
  };

  // Zones: each segment, split where the city begins (and ends, for the airport stage); the finish pad counts as road.
  const cityLength = options.cityLength ?? CITY_LENGTH;
  const theme = def.theme;
  const cityFrom = theme === 'city' || theme === 'airport' ? 0 : theme === 'desert' || theme === 'valley' || theme === 'mountain' ? Infinity : total >= 2 * cityLength ? total - cityLength : Infinity;
  const cityTo = theme === 'airport' ? AIRPORT_CITY_SHARE * total : Infinity;
  const ranges = segmentRanges(def);
  const spans = [...ranges, { type: 'road' as const, from: ranges[ranges.length - 1]!.to, to: total }];
  const zones: Zone[] = [];
  for (const span of spans) {
    if (span.type === 'alley' || span.to - span.from < 1) continue;
    const city = span.type === 'road' || span.type === 'roadworks';
    const cuts = [cityFrom, cityTo].filter((c) => city && c > span.from && c < span.to);
    const edges = [span.from, ...cuts, span.to];
    for (let i = 0; i + 1 < edges.length; i++) zones.push({ type: span.type, from: edges[i]!, to: edges[i + 1]!, city: city && edges[i]! >= cityFrom && edges[i]! < cityTo });
  }
  const tableFor = (zone: Zone): Density => {
    if (zone.city) return DECOR_DENSITY.city;
    const base: Density = DECOR_DENSITY[zone.type as keyof typeof DECOR_DENSITY] ?? DECOR_DENSITY.road;
    const over = theme ? THEME_DENSITY[theme] : undefined;
    return { ...base, ...over, ...(def.id === STONY_COURSE ? AGAFAY_DENSITY : undefined) };
  };
  const sets: typeof MODELS = { ...MODELS, ...(theme ? THEME_MODELS[theme] : undefined) };

  const blockers: { x: number; z: number }[] = [...course.props, ...course.pickups, ...course.anchors, ...course.coins].map((p: Placed) => ({ x: p.pose.pos.x, z: p.pose.pos.z }));
  const water = course.decor.filter((d) => d.kind === 'water' && d.size).map((d): Box => ({ center: d.pose.pos, halfExtents: d.size!, rot: d.pose.rot }));
  // The rivers under the bridges: nothing but reeds stands where their bed is under water.
  const rivers = corridor ? waterPlanes(course) : [];
  const submerged = (x: number, z: number): boolean => rivers.some((r) => {
    const dx = x - r.x;
    const dz = z - r.z;
    const u = dx * Math.cos(r.yaw) - dz * Math.sin(r.yaw);
    const v = dx * Math.sin(r.yaw) + dz * Math.cos(r.yaw);
    return Math.abs(u) <= r.length / 2 && Math.abs(v) <= r.width / 2 && landHeight(course, x, z) < r.y + 0.15;
  });

  // Mud patches (decor stays 1 m clear of them) and the hidden obstacle walls (1 m clear), the walls bucketed by 32 m cells.
  const mud = course.ground.filter((g) => g.surface === 'mud');
  const WALL_CELL = 32;
  // A square's number, from its column and row; small enough that the engine keeps it as a whole number.
  const squareKey = (i: number, j: number) => (i + 8192) * 16384 + (j + 8192);
  const blockerCells = new Map<number, { x: number; z: number }[]>();
  for (const b of blockers) {
    const key = squareKey(Math.floor(b.x / WALL_CELL), Math.floor(b.z / WALL_CELL));
    const list = blockerCells.get(key);
    if (list) list.push(b);
    else blockerCells.set(key, [b]);
  }
  const wallCells = new Map<number, Box[]>();
  for (const box of course.corridor ? course.walls.slice(course.corridor.wallsFrom) : []) {
    const reach = Math.hypot(box.halfExtents.x, box.halfExtents.z) + 1;
    for (let i = Math.floor((box.center.x - reach) / WALL_CELL); i <= Math.floor((box.center.x + reach) / WALL_CELL); i++) {
      for (let j = Math.floor((box.center.z - reach) / WALL_CELL); j <= Math.floor((box.center.z + reach) / WALL_CELL); j++) {
        const list = wallCells.get(squareKey(i, j));
        if (list) list.push(box);
        else wallCells.set(squareKey(i, j), [box]);
      }
    }
  }
  const inBox = (box: Box, x: number, z: number, margin: number): boolean => {
    const local = localBox(box, x, z);
    return Math.abs(local.x) <= box.halfExtents.x + margin && Math.abs(local.z) <= box.halfExtents.z + margin;
  };

  const out: DecorPlacement[] = [];
  const taken: { x: number; z: number; r: number }[] = [];
  const grid = new Map<number, { x: number; z: number; r: number }[]>();
  const CELL = 24;
  const cellKey = (x: number, z: number) => squareKey(Math.floor(x / CELL), Math.floor(z / CELL));
  const BIG = 12;

  const crowded = (x: number, z: number, r: number): boolean => {
    for (const o of taken) if (Math.abs(x - o.x) < r + o.r && Math.hypot(x - o.x, z - o.z) < r + o.r) return true;
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    // What stands in the grid is no wider than BIG.
    const cells = Math.ceil((r + BIG) / CELL);
    for (let i = cx - cells; i <= cx + cells; i++) {
      for (let j = cz - cells; j <= cz + cells; j++) {
        const list = grid.get(squareKey(i, j));
        if (list) for (const o of list) if (Math.abs(x - o.x) < r + o.r && Math.hypot(x - o.x, z - o.z) < r + o.r) return true;
      }
    }
    return false;
  };
  const claim = (x: number, z: number, r: number) => {
    const entry = { x, z, r };
    if (r > BIG) taken.push(entry);
    else {
      const key = cellKey(x, z);
      const list = grid.get(key);
      if (list) list.push(entry);
      else grid.set(key, [entry]);
    }
  };

  const buildings = course.stops.map(stopBuildingBox);
  // Tries one placement; `reach` is the distance band from the centre line the item's own rules allow.
  const land = theme === 'mountain' && corridor ? mountainLand(course) : null;
  const sheer = (x: number, z: number, r: number, ground: number): boolean =>
    Math.abs(landHeight(course, x + r, z) - ground) > r || Math.abs(landHeight(course, x - r, z) - ground) > r || Math.abs(landHeight(course, x, z + r) - ground) > r || Math.abs(landHeight(course, x, z - r) - ground) > r;

  const place = (key: ModelKey, x: number, z: number, yaw: number, scale: number, reach: readonly [number, number], radius: number): boolean => {
    const { distance } = routeDistance(course, x, z);
    if (distance < reach[0] || distance > reach[1]) return false;
    for (const box of buildings) if (inBox(box, x, z, BUILDING_MARGIN)) return false;
    for (const stop of course.stops) {
      const local = localBox(stop.zone, x, z);
      if (Math.abs(local.x) <= stop.zone.halfExtents.x + STOP_MARGIN && Math.abs(local.z) <= stop.zone.halfExtents.z + STOP_MARGIN) return false;
    }
    for (let i = Math.floor((x - OBJECT_CLEARANCE) / WALL_CELL); i <= Math.floor((x + OBJECT_CLEARANCE) / WALL_CELL); i++) {
      for (let j = Math.floor((z - OBJECT_CLEARANCE) / WALL_CELL); j <= Math.floor((z + OBJECT_CLEARANCE) / WALL_CELL); j++) {
        const list = blockerCells.get(squareKey(i, j));
        if (list) for (const b of list) if (Math.abs(x - b.x) < OBJECT_CLEARANCE && Math.hypot(x - b.x, z - b.z) < OBJECT_CLEARANCE) return false;
      }
    }
    for (const w of water) {
      const local = localBox(w, x, z);
      if (Math.abs(local.x) <= w.halfExtents.x + WATER_MARGIN && Math.abs(local.z) <= w.halfExtents.z + WATER_MARGIN) return false;
    }
    for (const box of mud) if (inBox(box, x, z, MUD_MARGIN)) return false;
    for (const box of wallCells.get(squareKey(Math.floor(x / WALL_CELL), Math.floor(z / WALL_CELL))) ?? []) if (inBox(box, x, z, WALL_MARGIN)) return false;
    if (crowded(x, z, radius)) return false;
    if (key !== 'decor.grass.reeds' && rivers.length > 0 && submerged(x, z)) return false;
    // No shop stands within sight of another with the same sign.
    if (key.startsWith('decor.building.shop') && out.some((o) => o.model === key && Math.hypot(o.x - x, o.z - z) < SHOP_APART)) return false;
    const near = distance <= NEAR_MAX;
    const ground = corridor ? landHeight(course, x, z) : terrainHeight(course, x, z);
    // Where the mountain's land is drawn other than the physics has it, or past the land's edge, nothing of the physics height belongs.
    if (land && corridor && (corridorHeightAt(corridor, x, z) === null || Math.abs(land.drawn(x, z, ground) - ground) > 0.6)) return false;
    // The town at the foot has its own buildings.
    if (theme === 'mountain' && distance < TOWN_REACH && routeFrame(course).nearest(x, z).along < TOWN_LENGTH) return false;
    // Nothing stands on, or at the lip of, a sheer face, such as the bank between two legs of a hairpin.
    if (theme === 'mountain' && corridor && (sheer(x, z, SHEER_REACH, ground) || sheer(x, z, Math.max(SHEER_REACH, radius), ground))) return false;
    const y = near ? (surfaceYAt(course, x, z) ?? ground) : ground;
    out.push({ model: key, x, y, z, yaw, scale });
    claim(x, z, radius);
    return true;
  };

  const pick = (list: readonly ModelKey[]) => list[Math.floor(rng() * list.length)]!;
  const count = (expected: number) => Math.floor(expected + rng());

  // The town and the growth are laid out by their own rules; the scattered things make way for the town by distance.
  const add = (p: DecorPlacement, radius: number) => {
    out.push(p);
    claim(p.x, p.z, radius);
  };
  if (theme === 'mountain' && corridor) for (const p of mountainTown(course)) add(p, 2);
  // The mountain landmarks go first, so that the rest makes way for them.
  if (theme === 'mountain') yield* scatterMountain();
  if (theme === 'mountain' && corridor) {
    for (const p of mountainPlants(course)) if (p.model === 'decor.bush.sage') add(p, 0.3);
      else if (!crowded(p.x, p.z, 1)) add(p, 1);
  }
  // So are Agafay's camps, which keep clear of the ruins.
  if (corridor && def.id === STONY_COURSE) for (const ruin of landmarkPoses(course).ruins) claim(ruin.x, ruin.z, RUIN_RADIUS);
  if (corridor && def.id === 'agafay') yield* scatterCamps();
  // And the stages' landmarks, groups and the soft plants of the strip.
  if (corridor && STAGE_IDS.includes(def.id) && def.id !== STONY_COURSE && options.dressing !== false) {
    yield* dressStage(def.id, {
      seed,
      total,
      frameAt: (along) => frameAt(Math.min(total, Math.max(0, along))),
      place: (key, x, z, yaw, scale, reach, radius, tint) => {
        const placed = place(key, x, z, yaw, scale, reach, radius);
        if (placed && tint !== undefined) out[out.length - 1]!.tint = tint;
        return placed;
      },
      sizeOf,
      rivers: rivers.map((r) => ({ ...r, depthAt: (x: number, z: number) => r.y - landHeight(course, x, z) })),
    });
  }
  for (const zone of zones) {
    const table = tableFor(zone);
    const length = zone.to - zone.from;
    for (const side of [-1, 1]) {
      const at = (along: number, lateral: number) => {
        const f = frameAt(along);
        return { x: f.x - f.tz * lateral * side, z: f.z + f.tx * lateral * side, f };
      };
      const yawFor = (facing: Facing, f: Frame): number => {
        if (facing === 'random') return rng() * Math.PI * 2;
        // The model's front (+Z) looks at the route.
        if (facing === 'face') return Math.atan2(f.tz * side, -f.tx * side);
        return Math.atan2(-f.tz, f.tx);
      };

      for (const name of ORDER) {
        const spec = SPECS[name]!;
        const density = table[name] ?? 0;
        let n = count((density * length) / 100);
        if (n === 0 && SIGNATURE[zone.type] === name && !zone.city && density > 0) n = SIGNATURE_MIN;
        else if (SIGNATURE[zone.type] === name && !zone.city && density > 0) n = Math.max(n, SIGNATURE_MIN);
        for (let i = 0; i < n; i++) {
          yield;
          if (name === 'fences') {
            const start = between(zone.from, Math.max(zone.from, zone.to - FENCE_RUN * 3));
            const lateral = between(spec.zone[0], spec.zone[1]);
            const key = pick(sets.fences);
            const step = sizeOf(key);
            for (let k = 0; k < FENCE_RUN; k++) {
              const along = start + k * step;
              if (along > zone.to) break;
              const p = at(along, lateral);
              place(key, p.x, p.z, yawFor('along', p.f), 1, [FAR_MIN, 80], spec.radius);
            }
            continue;
          }
          const list = name in sets ? sets[name as keyof typeof sets] : spec.keys;
          const key = pick(list);
          const along = between(zone.from, zone.to);
          let scale = between(spec.scale[0], spec.scale[1]);
          let [low, high] = spec.zone;
          let reach: [number, number] = name === 'buildings' || name === 'houses' ? [FAR_MIN, BUILDING_MAX + 1] : low < FAR_MIN ? [NEAR_MIN, NEAR_MAX] : [FAR_MIN, Infinity];
          let radius = spec.radius;
          if (low < FAR_MIN) scale *= Math.min(1, NEAR_MAX_SIZE / sizeOf(key));
          if (name === 'buildings' || name === 'houses') {
            // A wide building stands further back and takes more room, so that it neither overhangs the drivable strip nor its neighbour.
            const half = (sizeOf(key) * scale) / 2;
            low = Math.min(BUILDING_MAX, Math.max(low, FAR_MIN + half));
            high = Math.max(low, high);
            radius = Math.max(radius, half * 0.8);
          }
          if (name === 'hills') {
            const half = (sizeOf(key) * scale) / 2;
            low = Math.max(HILL_MIN, half + HILL_CLEARANCE);
            high = Math.max(low, HILL_MAX);
            reach = [low - 5, Infinity];
            if (corridor) {
              low = HILL_BEYOND + half;
              high = low + HILL_MAX - HILL_MIN;
              reach = [HILL_BEYOND, Infinity];
            }
            radius = half * 0.8;
          }
          const p = at(along, between(low, high));
          const yaw = yawFor(spec.facing, p.f);
          if (name === 'hills') {
            // The visible face is a rock block: sink its base so it rises from the terrain.
            const placed = place(key, p.x, p.z, yaw, scale, reach, radius);
            if (placed) out[out.length - 1]!.y -= Math.max(0, sizeOf(key) * scale * (CLIFF_HEIGHT[key] ?? 1) - between(HILL_RISE[0], HILL_RISE[1]));
            continue;
          }
          place(key, p.x, p.z, yaw, scale, reach, radius);
        }
      }

      // Fields: a patch of one crop in rows beside rural roads.
      const fields = count(((table.fields ?? 0) * length) / 100);
      for (let i = 0; i < fields; i++) {
        const base = between(zone.from, zone.to);
        const lateral = between(SPECS.crops!.zone[0], SPECS.crops!.zone[1]);
        const key = pick(sets.crops);
        const origin = at(base, lateral);
        const f = origin.f;
        for (let r = 0; r < FIELD_ROWS; r++) {
          for (let c = 0; c < FIELD_COLUMNS; c++) {
            const x = origin.x + f.tx * c * FIELD_SPACING - f.tz * side * r * FIELD_ROW_SPACING;
            const z = origin.z + f.tz * c * FIELD_SPACING + f.tx * side * r * FIELD_ROW_SPACING;
            place(key, x, z, Math.atan2(-f.tz, f.tx), between(0.9, 1.1), [FAR_MIN, Infinity], SPECS.crops!.radius);
          }
        }
      }

      // Street lights and poles at fixed spacing, 7 m off the centre line.
      for (const name of ['lights', 'poles'] as const) {
        const per100 = table[name] ?? 0;
        // Lamps run down one side and the wired poles down the other.
        if (per100 <= 0 || side !== (name === 'lights' ? 1 : -1)) continue;
        const spacing = 100 / per100;
        const shift = name === 'poles' ? spacing / 2 : 0;
        for (let along = Math.ceil((zone.from - shift) / spacing) * spacing + shift; along < zone.to; along += spacing) {
          const p = at(along, LIGHT_OFFSET);
          const key = pick(sets[name]);
          // A lamp's arm (+X) reaches over the road; a pole's wires (±Z) run along it.
          const yaw = name === 'lights' ? yawFor('face', p.f) - Math.PI / 2 : Math.atan2(p.f.tx, p.f.tz);
          place(key, p.x, p.z, yaw, 1, [LIGHT_OFFSET - 0.5, LIGHT_OFFSET + 0.5], 0.5);
        }
      }
    }
  }
  if (corridor) yield* scatterCorridor();
  if (theme === 'city') yield* scatterParkedCars();
  return out;

  // Tents and camels beside Agafay's road, from their own random stream so the rest of the scatter is unchanged.
  function* scatterCamps(): Generator<void> {
    const rk = prng((seed ^ 0x1f123bb5) >>> 0);
    const betweenK = (a: number, b: number) => a + (b - a) * rk();
    const spot = (along: number, lateral: number, s: number) => {
      const f = frameAt(Math.min(total, Math.max(0, along)));
      return { x: f.x - f.tz * lateral * s, z: f.z + f.tx * lateral * s, f };
    };
    for (let along = betweenK(CAMP_FIRST[0], CAMP_FIRST[1]); along < total - 120; along += betweenK(CAMP_SPACING[0], CAMP_SPACING[1])) {
      yield;
      const s = rk() < 0.5 ? -1 : 1;
      const lateral = betweenK(CAMP_ZONE[0], CAMP_ZONE[1]);
      const tent = spot(along, lateral, s);
      // The tent's long side lies along the road.
      if (!place('decor.tent', tent.x, tent.z, yawFor('along', tent.f) + (rk() < 0.5 ? 0 : Math.PI), betweenK(1, 1.3), [FAR_MIN, Infinity], 6)) continue;
      const camels = CAMP_CAMELS[0] + Math.floor(rk() * (CAMP_CAMELS[1] - CAMP_CAMELS[0] + 1));
      for (let k = 0; k < camels; k++) {
        const p = spot(along + betweenK(-9, 9), lateral - betweenK(6, 10), s);
        place('decor.camel', p.x, p.z, rk() * Math.PI * 2, betweenK(0.9, 1.15), [FAR_MIN, Infinity], 1.6);
      }
    }
    function yawFor(_facing: 'along', f: Frame): number {
      return Math.atan2(-f.tz, f.tx);
    }
  }

  // The step 32 and 33 decor of a corridor course, from its own random stream so the rest of the scatter is unchanged.
  function* scatterCorridor(): Generator<void> {
    const rc = prng((seed ^ 0x5bd1e995) >>> 0);
    const betweenC = (a: number, b: number) => a + (b - a) * rc();
    const pickC = (list: readonly ModelKey[]) => list[Math.floor(rc() * list.length)]!;
    const countC = (expected: number) => Math.floor(expected + rc());
    const side = [-1, 1] as const;
    const spot = (along: number, lateral: number, s: number) => {
      const f = frameAt(Math.min(total, Math.max(0, along)));
      return { x: f.x - f.tz * lateral * s, z: f.z + f.tx * lateral * s, f };
    };
    const face = (f: Frame, s: number) => Math.atan2(f.tz * s, -f.tx * s);
    const sink = (placed: boolean, amount: number) => {
      if (placed) out[out.length - 1]!.y -= amount;
    };
    // Plain road, with neighbouring road segments joined into one run.
    const roadZones: { from: number; to: number }[] = [];
    for (const z of zones) {
      if (z.type !== 'road' || z.city) continue;
      const last = roadZones[roadZones.length - 1];
      if (last && z.from <= last.to + 0.5) last.to = z.to;
      else roadZones.push({ from: z.from, to: z.to });
    }
    const cityZones = zones.filter((z) => z.city);

    // Villages: clusters of kasbahs and a mosque on the plain road, and in the city stretch.
    const village = (from: number, to: number, mosques: number, kasbahs: number) => {
      for (let m = 0; m < mosques; m++) {
        const s = side[Math.floor(rc() * 2)]!;
        const p = spot(betweenC(from, to), betweenC(MOSQUE_ZONE[0], MOSQUE_ZONE[1]), s);
        sink(place('decor.mosque', p.x, p.z, face(p.f, s) + (rc() - 0.5) * 0.4, betweenC(0.8, 1.1), [FAR_MIN, Infinity], 17), 1);
      }
      for (const s of side) {
        for (let k = 0; k < kasbahs; k++) {
          const p = spot(betweenC(from, to), betweenC(KASBAH_ZONE[0], KASBAH_ZONE[1]), s);
          sink(place('decor.kasbah', p.x, p.z, face(p.f, s) + (rc() - 0.5) * 0.6, betweenC(0.8, 1.25), [FAR_MIN, Infinity], 14), 1);
        }
      }
    };
    let along = betweenC(800, 1400);
    // The valley and the mountains have their own settlements.
    while (along < total && theme !== 'valley' && theme !== 'mountain' && def!.id !== STONY_COURSE) {
      const zone = roadZones.find((z) => along - VILLAGE_HALF >= z.from && along + VILLAGE_HALF <= z.to);
      if (zone) {
        village(along - VILLAGE_HALF, along + VILLAGE_HALF, 1, 2 + Math.floor(rc() * 2));
        along += betweenC(VILLAGE_SPACING[0], VILLAGE_SPACING[1]);
      } else along += 150;
    }
    // A built-up stage is all city zones: landmarks scale with the length instead of repeating per zone.
    const builtUp = theme === 'city' || theme === 'airport';
    for (const zone of cityZones) {
      if (!builtUp) village(zone.from, zone.to, 2, 2);
      else if (zone.to - zone.from >= 200) village(zone.from, zone.to, Math.floor((zone.to - zone.from) / 500), Math.floor((zone.to - zone.from) / 800));
    }

    // Stalls near each fuel stop, on its side of the road, behind the shoulders.
    const frame = routeFrame(course);
    for (const stop of course.stops) {
      if (stop.kind !== 'fuel') continue;
      const hit = frame.nearest(stop.operatePoint.x, stop.operatePoint.z);
      const f = frameAt(hit.along);
      const s = Math.sign(-f.tz * (stop.operatePoint.x - f.x) + f.tx * (stop.operatePoint.z - f.z)) || 1;
      for (const offset of [-STALL_REACH, -STALL_REACH / 2.5, STALL_REACH / 2.5, STALL_REACH]) {
        const p = spot(hit.along + offset + betweenC(-2, 2), betweenC(STALL_ZONE[0], STALL_ZONE[1]), s);
        place('decor.stall', p.x, p.z, face(p.f, s) + (rc() - 0.5) * 0.5, betweenC(0.9, 1.2), [FAR_MIN, Infinity], 2.6);
      }
    }

    // Rocks on the berms beside each obstacle.
    for (const span of course.corridor!.obstacles) {
      for (let a = Math.max(0, span.from - BERM_ROCK_REACH); a <= Math.min(total, span.to + BERM_ROCK_REACH); a += 5) {
        yield;
        for (const s of side) {
          if (rc() > 0.75) continue;
          const p = spot(a + betweenC(-2, 2), betweenC(BERM_ROCK_ZONE[0], BERM_ROCK_ZONE[1]), s);
          place(pickC(sets.rocks), p.x, p.z, rc() * Math.PI * 2, betweenC(0.9, 1.7), [FAR_MIN, Infinity], 1.6);
        }
      }
    }

    // Per zone and side: the corridor band's own shrubs, rocks, palms and cacti (the table's density again, doubling the decor beyond the shoulders), agaves and tyres by the road edge, cliffs and mountains beyond the ridge.
    for (const zone of zones) {
      const table = tableFor(zone);
      const length = zone.to - zone.from;
      for (const s of side) {
        const scatter = function* (keys: readonly ModelKey[], density: number, zoneLateral: readonly [number, number], scale: readonly [number, number], radius: number, sunk = 0): Generator<void> {
          for (let i = countC((density * length) / 100); i > 0; i--) {
            yield;
            const p = spot(betweenC(zone.from, zone.to), betweenC(zoneLateral[0], zoneLateral[1]), s);
            sink(place(pickC(keys), p.x, p.z, rc() * Math.PI * 2, betweenC(scale[0], scale[1]), [zoneLateral[0] - 0.5, Infinity], radius), sunk);
          }
        };
        yield* scatter(sets.rocks, table.rocks ?? 0, [BAND[0], 130], [0.8, 1.8], 2);
        yield* scatter(sets.palms, table.palms ?? 0, [BAND[0], 110], [0.85, 1.25], 2.2);
        yield* scatter(sets.cactus, table.cactus ?? 0, [BAND[0], 90], [0.8, 1.3], 1);
        if (theme === 'valley') yield* scatter(sets.trees, table.trees ?? 0, [BAND[0], 124], [0.8, 1.3], 3);
        yield* scatter(sets.scrub, (table.scrub ?? 0) * BAND_SHRUBS, BAND, [0.9, 1.8], 1);
        if (def!.id === STONY_COURSE) continue;
        if (!zone.city) {
          yield* scatter(['decor.agave'], 0.8, ROADSIDE_ZONE, [0.9, 1.4], 0.8);
          for (let i = countC((0.35 * length) / 100); i > 0; i--) {
            yield;
            const base = betweenC(zone.from, zone.to);
            const lateral = betweenC(ROADSIDE_ZONE[0], ROADSIDE_ZONE[1] - 1);
            for (let k = 0, stack = 1 + Math.floor(rc() * 3); k < stack; k++) {
              const p = spot(base + k * 1.1, lateral + (rc() - 0.5) * 0.4, s);
              place('decor.tyres', p.x, p.z, rc() * Math.PI * 2, betweenC(0.9, 1.2), [FAR_MIN, Infinity], 0.5);
            }
          }
        }
        yield* scatter(['decor.cliffs'], 0.8, CLIFFS_ZONE, [1.5, 3], 8, 0.3);
        yield* scatter(['decor.mountains'], 0.5, MOUNTAINS_ZONE, [7, 12], 120, 8);
      }
    }
  }
  // Houses in clusters beside the mountain road, and the kasbah on the last flat straight before the finish.
  function* scatterMountain(): Generator<void> {
    const rm = prng((seed ^ 0x2545f491) >>> 0);
    const betweenM = (a: number, b: number) => a + (b - a) * rm();
    const spot = (along: number, lateral: number, s: number) => {
      const f = frameAt(Math.min(total, Math.max(0, along)));
      return { x: f.x - f.tz * lateral * s, z: f.z + f.tx * lateral * s, f };
    };
    const face = (f: Frame, s: number) => Math.atan2(f.tz * s, -f.tx * s);
    const sink = (placed: boolean, amount: number) => {
      if (placed) out[out.length - 1]!.y -= amount;
    };
    const flats = ranges.filter((r, i) => {
      const segment = def!.segments[i]!;
      return segment.type === 'road' && !segment.slope && !segment.curve && r.to - r.from >= 20;
    });
    const last = flats.filter((r) => r.to - r.from >= 40).pop() ?? flats[flats.length - 1];
    let landmark: { from: number; to: number } | undefined;
    if (last) {
      landmark = last;
      const middle = (last.from + last.to) / 2;
      // The road winds, so a spot may be near another stretch of it: try many, the flattest first.
      const ground = (gx: number, gz: number) => (corridor ? landHeight(course, gx, gz) : terrainHeight(course, gx, gz));
      const spots: { p: ReturnType<typeof spot>; s: 1 | -1; score: number; rough: boolean }[] = [];
      const search = function* (near: number, far: number): Generator<void> {
        for (let attempt = 0; attempt < 80; attempt++) {
          yield;
          const s = attempt % 2 === 0 ? 1 : -1;
          const lateral = betweenM(near, far) + attempt;
          const p = spot(middle + betweenM(-(last.to - last.from) / 2, (last.to - last.from) / 2), lateral, s);
          const yaw = face(p.f, s);
          const relief = footprintTop(ground, p.x, p.z, yaw, KASBAH_HALF_FOOTPRINT.x, KASBAH_HALF_FOOTPRINT.z) - footprintBottom(ground, p.x, p.z, yaw, KASBAH_HALF_FOOTPRINT.x, KASBAH_HALF_FOOTPRINT.z);
          // Each metre of distance from the road costs 5 cm of relief, so the site stays within sight of the road.
          const above = footprintTop(ground, p.x, p.z, yaw, KASBAH_HALF_FOOTPRINT.x, KASBAH_HALF_FOOTPRINT.z) - ground(p.f.x, p.f.z);
          const redrawn = !!land && Math.abs(land.drawn(p.x, p.z, ground(p.x, p.z)) - ground(p.x, p.z)) > 0.6;
          spots.push({ p, s, score: KASBAH_DISTANCE_COST * lateral + relief, rough: redrawn || relief >= KASBAH_MAX_RELIEF || above > KASBAH_MAX_ABOVE });
        }
      };
      yield* search(KASBAH_LANDMARK_ZONE[0], KASBAH_LANDMARK_ZONE[1]);
      // Where the whole zone is rough (air under the base, or up on the ridge), look nearer the road too.
      if (spots.every((c) => c.rough)) yield* search(KASBAH_NEAREST, KASBAH_LANDMARK_ZONE[0]);
      spots.sort((a, b) => Number(a.rough) - Number(b.rough) || a.score - b.score);
      for (const { p, s } of spots) {
        yield;
        if (place('decor.kasbah.landmark', p.x, p.z, face(p.f, s), 1, [KASBAH_NEAREST, Infinity], 22)) {
          // Upright, with its base at the highest ground under the footprint.
          out[out.length - 1]!.y = footprintTop(ground, p.x, p.z, face(p.f, s), KASBAH_HALF_FOOTPRINT.x, KASBAH_HALF_FOOTPRINT.z);
          break;
        }
      }
    }
    const road = routeFrame(course);
    for (let along = betweenM(150, 400); along < total; along += betweenM(ADOBE_CLUSTER_SPACING[0], ADOBE_CLUSTER_SPACING[1])) {
      // The kasbah has the last flat to itself.
      if (landmark && along > landmark.from - 60 && along < landmark.to + 60) continue;
      const s = rm() < 0.5 ? -1 : 1;
      const lateral = betweenM(ADOBE_ZONE[0], ADOBE_ZONE[1]);
      for (let k = 0, n = 4 + Math.floor(rm() * 3); k < n; k++) {
        yield;
        const p = spot(along + k * 13 + betweenM(-1.5, 1.5), lateral + 4 + betweenM(-3, 5), s);
        const key = MOUNTAIN_HOUSES[Math.floor(rm() * MOUNTAIN_HOUSES.length)]!;
        // A cluster runs some 70 m from its start and the road winds, so each house is checked too.
        const nearest = road.nearest(p.x, p.z).along;
        if (landmark && nearest > landmark.from - 55 && nearest < landmark.to + 55) continue;
        sink(place(key, p.x, p.z, face(p.f, s) + (rm() - 0.5) * 0.7, betweenM(0.9, 1.1), [FAR_MIN, Infinity], 5), 0.4);
      }
    }
  }

  // Cars parked at the road edge, outside the lane, on both sides of every built-up zone. Decor only: nothing here is physical.
  function* scatterParkedCars(): Generator<void> {
    const rp = prng((seed ^ 0x3c6ef372) >>> 0);
    const betweenP = (a: number, b: number) => a + (b - a) * rp();
    for (const zone of zones) {
      if (!zone.city) continue;
      for (const s of [-1, 1] as const) {
        for (let along = zone.from + betweenP(0, PARKED_SPACING[1]); along < zone.to; along += betweenP(PARKED_SPACING[0], PARKED_SPACING[1])) {
          yield;
          if (rp() < 0.3) continue;
          const key: ModelKey = rp() < 0.5 ? 'decor.car.hatchback' : 'decor.car.minicab';
          const f = frameAt(along);
          const lateral = PARKED_LATERAL + betweenP(-0.3, 0.3);
          const x = f.x - f.tz * lateral * s;
          const z = f.z + f.tx * lateral * s;
          // The hatchback's long side is its Z axis, the minicab's its X axis; cars on the far side point the other way.
          const flip = s > 0 ? Math.PI : 0;
          const yaw = (key === 'decor.car.hatchback' ? Math.atan2(f.tx, f.tz) : Math.atan2(-f.tz, f.tx)) + flip + betweenP(-0.05, 0.05);
          place(key, x, z, yaw, 1, [PARKED_LATERAL - 1.2, PARKED_LATERAL + 1.2], 2.4);
        }
      }
    }
  }
}

export function scatterDecor(course: BuiltCourse, def: CourseDef | null, seed: number, options: ScatterOptions = {}): DecorPlacement[] {
  const steps = scatterDecorSteps(course, def, seed, options);
  for (;;) {
    const next = steps.next();
    if (next.done) return next.value;
  }
}
