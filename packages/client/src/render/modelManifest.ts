import { ANIMAL_HALF_GOAT, COIN_RADIUS, ITEM_KINDS, PROP_KINDS } from '@lodgy/shared';

export type ModelTarget = number | { x: number; y: number; z: number };

// targetSize: a number is the longest side in metres (uniform scale); an object gives each axis in metres (non-uniform).
export interface ModelEntry {
  // The near version.
  file: string;
  // Drawn past the switch distance; without one the near version is drawn at every distance.
  far?: string;
  // A lighter near version for phones and software GL.
  phone?: string;
  targetSize: ModelTarget;
  pack: string;
}

// The longest side of a collision box in metres; the prop, item and animal code stretches the model to the other sides.
const longest = (half: { x: number; y: number; z: number }) => 2 * Math.max(half.x, half.y, half.z);

const model = (pack: string, name: string, targetSize: ModelTarget): ModelEntry => ({ file: `${pack}/${name}.glb`, targetSize, pack });

export const MODEL_MANIFEST = {
  // vehicle
  'vehicle.lodgy': model('car-kit', 'van', 4.5),
  'vehicle.rv': model('car-kit', 'delivery', 6.8),
  // CC BY models; the vehicle fit measures them again, so the size is only a starting scale
  'vehicle.lodgy.real': model('real', 'lodgy-merc_tv', 4.5),
  'vehicle.rv.real': model('real', 'camper-libau', 6.8),
  // prop
  'prop.crate': model('sketchfab', 'crate', longest(PROP_KINDS.crate.halfExtents)),
  'prop.cart': model('sketchfab', 'cart', longest(PROP_KINDS.cart.halfExtents)),
  'prop.barrier': model('sketchfab', 'barrier', longest(PROP_KINDS.barrier.halfExtents)),
  'prop.cone': model('sketchfab', 'cone', 0.7),
  'prop.scooter': model('sketchfab', 'scooter', longest(PROP_KINDS.scooter.halfExtents)),
  'prop.fence': model('city-roads', 'construction-fence', 2),
  'prop.light': model('city-roads', 'construction-light', 1.2),
  // the handgun: in a player's hand, and as the gun item; the longest side in metres
  'prop.gun': model('sketchfab', 'gun', 0.4),
  // first person: both forearms posed round the handgun, in its frame (muzzle +z, an empty node 'grip' at the pistol grip); the size is the file's own, so it is not rescaled
  'view.arms': model('sketchfab', 'arms', 0.659),
  // anchor
  'anchor.palm': model('nature', 'tree_palm', 6),
  'anchor.boulder': model('sketchfab', 'rocks', 2.2),
  'anchor.milestone': model('nature', 'statue_obelisk', 2),
  // item
  'item.jerrycan': model('sketchfab', 'jerrycan', longest(ITEM_KINDS.jerrycan.halfExtents)),
  'item.toolbox': model('sketchfab', 'toolbox', longest(ITEM_KINDS.toolbox.halfExtents)),
  'item.healthKit': model('sketchfab', 'first-aid', longest(ITEM_KINDS.healthKit.halfExtents)),
  'item.tajine': model('sketchfab', 'tajine', longest(ITEM_KINDS.tajine.halfExtents)),
  'item.treedent': model('sketchfab', 'treedent', longest(ITEM_KINDS.treedent.halfExtents)),
  'item.fromageBlanc': model('sketchfab', 'fromage-blanc', longest(ITEM_KINDS.fromageBlanc.halfExtents)),
  'item.kokeZero': model('sketchfab', 'koke-zero', longest(ITEM_KINDS.kokeZero.halfExtents)),
  'item.ammo': model('sketchfab', 'ammo', longest(ITEM_KINDS.ammo.halfExtents)),
  coin: model('sketchfab', 'coin', COIN_RADIUS * 2),
  // enemy: the blades in an enemy's hand and the plate vest and ski mask on one outfit, the longest side in metres
  'enemy.knife': model('sketchfab', 'knife', 0.3),
  'enemy.karambit': model('sketchfab', 'karambit', 0.2),
  'enemy.vest': model('sketchfab', 'vest', 0.5),
  'enemy.skimask': model('sketchfab', 'skimask', 0.34),
  // animal
  'animal.goat': model('sketchfab', 'goat', longest(ANIMAL_HALF_GOAT)),
  'animal.scooter': model('sketchfab', 'scooter', longest(PROP_KINDS.scooter.halfExtents)),
  // souleyman
  'souleyman.headdress': model('sketchfab', 'headdress', 0.74),
  // stop
  'stop.fuel': model('city-commercial', 'low-detail-building-wide-a', 12),
  'stop.garage': model('city-commercial', 'low-detail-building-wide-b', 12),
  'stop.awning': model('city-commercial', 'detail-awning-wide', 5),
  'stop.overhang': model('city-commercial', 'detail-overhang-wide', 5),
  'stop.parasol': model('city-commercial', 'detail-parasol-a', 3),
  // decor (the longest side in metres; placed in step 33 task 2)
  'decor.agave': model('sketchfab', 'agave', 1.2),
  'decor.kasbah': model('sketchfab', 'kasbah', 24),
  'decor.mosque': model('sketchfab', 'mosque', 30),
  // Step 40 models. The pine, the hatchback and the kasbah come in the author's units, so the size is the real one in metres (the longest side: pine height, car length, kasbah width).
  'decor.pine': model('sketchfab', 'pine', 12),
  'decor.broadleaf': model('sketchfab', 'broadleaf', 9),
  'decor.adobe': model('sketchfab', 'adobe-house', 9),
  'decor.kasbah.landmark': model('sketchfab', 'kasbah-abh', 40),
  'decor.car.hatchback': model('sketchfab', 'car-hatchback', 4),
  'decor.car.minicab': model('sketchfab', 'car-minicab', 3.6),
  'decor.stall': model('sketchfab', 'stall', 3.2),
  'decor.tyres': model('sketchfab', 'tyres', 1),
  'decor.cliffs': model('sketchfab', 'cliffs', 10),
  'decor.mountains': model('sketchfab', 'mountains', 30),
  'decor.palm.a': model('nature', 'tree_palm', 7),
  'decor.palm.b': model('nature', 'tree_palmTall', 9),
  'decor.palm.c': model('nature', 'tree_palmBend', 7),
  'decor.palm.d': model('nature', 'tree_palmShort', 5.5),
  'decor.palm.e': model('nature', 'tree_palmDetailedTall', 9),
  'decor.cactus.short': model('nature', 'cactus_short', 1.2),
  'decor.cactus.tall': model('nature', 'cactus_tall', 2.8),
  'decor.rock.large.a': model('nature', 'rock_largeB', 2.5),
  'decor.rock.large.b': model('nature', 'rock_largeC', 2.5),
  'decor.rock.large.c': model('nature', 'rock_largeD', 2.5),
  'decor.rock.small.a': model('nature', 'rock_smallA', 0.8),
  'decor.rock.small.b': model('nature', 'rock_smallD', 0.8),
  'decor.rock.small.c': model('nature', 'rock_smallFlatA', 0.8),
  'decor.rock.tall.a': model('nature', 'rock_tallA', 4),
  'decor.rock.tall.b': model('nature', 'rock_tallC', 3.5),
  'decor.stone.large.a': model('nature', 'stone_largeA', 2),
  'decor.stone.large.b': model('nature', 'stone_largeC', 2),
  'decor.stone.small.a': model('nature', 'stone_smallA', 0.7),
  'decor.stone.small.b': model('nature', 'stone_smallE', 0.7),
  'decor.stone.tall': model('nature', 'stone_tallB', 3),
  'decor.bush.a': model('nature', 'plant_bush', 1.2),
  'decor.bush.large': model('nature', 'plant_bushLarge', 1.8),
  'decor.bush.small': model('nature', 'plant_bushSmall', 0.8),
  'decor.bush.detailed': model('nature', 'plant_bushDetailed', 1.4),
  'decor.scrub': model('nature', 'plant_flatTall', 0.8),
  'decor.grass.a': model('nature', 'grass', 0.7),
  'decor.grass.large': model('nature', 'grass_large', 1),
  'decor.grass.leafs': model('nature', 'grass_leafs', 0.6),
  'decor.crop.wheatA': model('nature', 'crops_wheatStageA', 1),
  'decor.crop.wheatB': model('nature', 'crops_wheatStageB', 1),
  'decor.crop.cornC': model('nature', 'crops_cornStageC', 1.4),
  'decor.crop.cornD': model('nature', 'crops_cornStageD', 1.6),
  'decor.tree.small': model('city-suburban', 'tree-small', 5),
  'decor.tree.large': model('city-suburban', 'tree-large', 8),
  'decor.tree.oak': model('nature', 'tree_oak', 7),
  'decor.building.a': model('city-commercial', 'low-detail-building-a', 10),
  'decor.building.b': model('city-commercial', 'low-detail-building-b', 10),
  'decor.building.c': model('city-commercial', 'low-detail-building-c', 10),
  'decor.building.d': model('city-commercial', 'low-detail-building-d', 10),
  'decor.building.e': model('city-commercial', 'low-detail-building-e', 10),
  'decor.building.h': model('city-commercial', 'low-detail-building-h', 10),
  'decor.building.k': model('city-commercial', 'low-detail-building-k', 10),
  'decor.building.n': model('city-commercial', 'low-detail-building-n', 10),
  'decor.house.a': model('city-suburban', 'building-type-a', 9),
  'decor.house.c': model('city-suburban', 'building-type-c', 9),
  'decor.house.h': model('city-suburban', 'building-type-h', 9),
  'decor.house.m': model('city-suburban', 'building-type-m', 9),
  'decor.fence.suburban': model('city-suburban', 'fence', 3),
  'decor.fence.low': model('city-suburban', 'fence-low', 3),
  'decor.fence.simple': model('nature', 'fence_simple', 2),
  'decor.fence.planks': model('nature', 'fence_planks', 2),
  'decor.pole': model('city-roads', 'electricity-pole', 9),
  'decor.pole.wide': model('city-roads', 'electricity-pole-wide', 9),
  'decor.pole.wires': model('city-roads', 'electricity-wires', 6),
  'decor.light.square': model('city-roads', 'light-square', 6),
  'decor.light.curved': model('city-roads', 'light-curved', 6),
  'decor.light.double': model('city-roads', 'light-square-double', 6),
  'decor.sign.warning': model('city-roads', 'road-sign-warning', 3),
  'decor.sign.highway': model('city-roads', 'sign-highway', 6),
  'decor.cliff.large': model('nature', 'cliff_large_rock', 40),
  'decor.cliff.plain': model('nature', 'cliff_rock', 40),
  'decor.cliff.half': model('nature', 'cliff_half_rock', 30),
  'decor.cliff.block': model('nature', 'cliff_block_rock', 30),
  'decor.cliff.top': model('nature', 'cliff_top_rock', 30),
  'decor.cliff.diagonal': model('nature', 'cliff_blockDiagonal_rock', 30),
  'decor.cliff.corner': model('nature', 'cliff_cornerLarge_rock', 40),
  // Step 41 villa models (the longest side in metres; the villa fits each to its place).
  'villa.couch': model('sketchfab', 'couch', 2.4),
  'villa.kitchenIsland': model('sketchfab', 'kitchen-island', 4),
  'villa.diningSet': model('sketchfab', 'dining-set', 3),
  'villa.bed': model('sketchfab', 'bed', 2.1),
  'villa.laptop': model('sketchfab', 'laptop', 0.34),
  'villa.lounger': model('sketchfab', 'pool-lounger', 2),
  'villa.parasol': model('sketchfab', 'parasol', 2.6),
  'villa.atm': model('sketchfab', 'atm', 2),
  'villa.kiosk': model('sketchfab', 'shop-kiosk', 3.5),
  'villa.court': model('sketchfab', 'tennis-court-net', 20),
  'villa.treadmill': model('sketchfab', 'treadmill', 1.8),
  // Step 41b: PrimeGolf and the arrival (the longest side in metres; the ball is its real 42.7 mm and the scene draws it larger).
  'golf.ball': model('sketchfab', 'golf-ball', 0.0427),
  'golf.driver': model('sketchfab', 'golf-driver', 1.12),
  'golf.flag': model('sketchfab', 'range-flag', 2.2),
  'golf.screen': model('sketchfab', 'range-screen', 8.06),
  'arrival.booth': model('sketchfab', 'rental-booth', 4.07),
  'arrival.terminal': model('sketchfab', 'terminal', 23.8),
  // Step 41c: the buggy is built at its own size in metres (ground at y 0, wheels at the config's track and wheelbase, so the size is the file's real 4.016 m); the tent, camel, table and cushion are fitted by the scenes.
  'vehicle.buggy': model('sketchfab', 'buggy', 4.2411),
  'vehicle.buggy.phone': model('sketchfab', 'buggy-phone', 4.2167),
  'decor.tent': model('sketchfab', 'desert-tent', 7.4),
  'decor.camel': model('sketchfab', 'camel', 2.9),
  'camp.table': model('sketchfab', 'low-table', 1.05),
  'camp.cushion': model('sketchfab', 'floor-cushion', 1.98),
  // Step 43a: the airport theme's props and buildings (metres, origin at the footprint centre, vehicles face -Z); the number is the longest side in metres.
  'airport.luggageTrolley': model('sketchfab', 'luggage-trolley', 1.7),
  'airport.suitcaseRolling': model('sketchfab', 'suitcase-rolling', 0.75),
  'airport.suitcaseStack': model('sketchfab', 'suitcase-stack', 1),
  'airport.baggageCart': model('sketchfab', 'baggage-cart', 2.6),
  'airport.cafeSet': model('sketchfab', 'cafe-set', 2),
  'airport.bin': model('sketchfab', 'bin', 1),
  'airport.trafficCone': model('sketchfab', 'traffic-cone', 0.7),
  'airport.crowdBarrier': model('sketchfab', 'crowd-barrier', 2.1),
  'airport.turnstile': model('sketchfab', 'turnstile', 1.2),
  'airport.boomGate': model('sketchfab', 'boom-gate', 3.5),
  'airport.bench': model('sketchfab', 'bench-modern', 1.8),
  'airport.seatsRow': model('sketchfab', 'seats-row', 2),
  'airport.bollard': model('sketchfab', 'bollard-post', 0.9),
  'airport.delineator': model('sketchfab', 'delineator', 0.9),
  'airport.lampPost': model('sketchfab', 'lamp-post', 5),
  'airport.palmTall': model('sketchfab', 'palm-tall', 7),
  'airport.palmSlim': model('sketchfab', 'palm-slim', 6),
  'airport.palmPair': model('sketchfab', 'palm-pair', 6),
  'airport.planterUrn': model('sketchfab', 'planter-urn', 1),
  'airport.flagPole': model('sketchfab', 'flag-pole', 6),
  'airport.wayfindingTotem': model('sketchfab', 'wayfinding-totem', 2),
  'airport.busStopGlass': model('sketchfab', 'bus-stop-glass', 3.5),
  'airport.busStopShelter': model('sketchfab', 'bus-stop-shelter', 3.5),
  'airport.kiosk': model('sketchfab', 'kiosk', 3),
  'airport.guardBooth': model('sketchfab', 'guard-booth', 3),
  'airport.signGate': model('sketchfab', 'sign-gate', 2.4),
  'airport.arrivalsBoard': model('sketchfab', 'arrivals-board', 2),
  'airport.signWc': model('sketchfab', 'sign-wc', 2),
  'airport.taxi': model('sketchfab', 'taxi', 4.6),
  'airport.minibus': model('sketchfab', 'minibus', 5.3),
  'airport.carSedan': model('sketchfab', 'car-sedan', 4.5),
  'airport.carHatch': model('sketchfab', 'car-hatch', 3.8),
  'airport.personSuit': model('sketchfab', 'person-suit', 1.78),
  'airport.fountain': model('sketchfab', 'fountain', 5),
  'airport.garage': model('sketchfab', 'building-garage', 40),
  'airport.concourse': model('sketchfab', 'building-concourse', 60),
  'airport.shop': model('sketchfab', 'building-shop', 24),
  'airport.rentalOffice': model('sketchfab', 'building-rental-office', 6),
  // Step 43a2: the hand-placed groups
  'airport.taxiYellow': model('sketchfab', 'taxi-yellow', 4.4),
  'airport.suitcaseBrown': model('sketchfab', 'suitcase-brown', 0.75),
  'airport.suitcaseTrunk': model('sketchfab', 'suitcase-trunk', 0.7),
  'airport.cafeTerrace': model('sketchfab', 'cafe-terrace', 3),
  'airport.hedge': model('sketchfab', 'hedge', 5),
  'airport.wallLow': model('sketchfab', 'wall-low', 1.63),
  'airport.boothGuard': model('sketchfab', 'booth-guard', 3),
  'airport.drainGrate': model('sketchfab', 'drain-grate', 0.9),
  'airport.manhole': model('sketchfab', 'manhole', 0.7),
  // The distant backdrop; the scene stretches each to hundreds of metres, so the manifest holds a 30 m fit
  'backdrop.peaks': model('sketchfab', 'mountains-peaks', 30),
  'backdrop.massif': model('sketchfab', 'mountain-massif', 30),
  'backdrop.mosque': model('sketchfab', 'mosque-minaret', 30),
  'backdrop.minaret': model('sketchfab', 'minaret-slim', 25),
} as const satisfies Record<string, ModelEntry>;

export type ModelKey = keyof typeof MODEL_MANIFEST;

export const MODEL_KEYS = Object.keys(MODEL_MANIFEST) as ModelKey[];

export const modelFile = (entry: ModelEntry, light: boolean): string => (light ? (entry.phone ?? entry.file) : entry.file);

export const MODELS_BASE_URL = '/models/';

// The skinned human and its clips; loaded as they are, not fitted like the models above.
export const HUMAN_FILES = { body: 'characters/human.glb', clips: 'characters/human-clips.glb' } as const;
