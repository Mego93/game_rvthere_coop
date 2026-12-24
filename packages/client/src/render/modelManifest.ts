import { ANIMAL_HALF_GOAT, COIN_RADIUS, ITEM_KINDS, PROP_KINDS } from '@lodgy/shared';
import { QUARTER_MODELS } from './quarterModels';
import { WEDNESDAY_MODELS } from './wednesdayModels';
import { SOUK_MODELS } from './soukModels';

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

const camp = (name: string, targetSize: ModelTarget): ModelEntry => ({ file: `camp/near/${name}.glb`, phone: `camp/phone/${name}.glb`, targetSize, pack: 'camp' });

// The longest side of a collision box in metres; the prop, item and animal code stretches the model to the other sides.
const longest = (half: { x: number; y: number; z: number }) => 2 * Math.max(half.x, half.y, half.z);

const model = (pack: string, name: string, targetSize: ModelTarget): ModelEntry => ({ file: `${pack}/${name}.glb`, targetSize, pack });

// The race maps' own set (step 43c): near/, far/ and phone/ hold a model under the same file name.
const race = (name: string, targetSize: ModelTarget, far: boolean): ModelEntry => ({
  file: `race/near/${name}.glb`,
  phone: `race/phone/${name}.glb`,
  ...(far ? { far: `race/far/${name}.glb` } : {}),
  targetSize,
  pack: 'race',
});
// A file another theme already ships, with a far version of its own.
const reused = (name: string, targetSize: ModelTarget): ModelEntry => ({ ...model('sketchfab', name, targetSize), far: `race/far/reuse-${name}.glb` });

// The villa's own models (step 43d): near/ and phone/ hold a model under the same file name.
const villaModel = (name: string, targetSize: ModelTarget): ModelEntry => ({ file: `villa/near/${name}.glb`, phone: `villa/phone/${name}.glb`, targetSize, pack: 'villa' });
const golf = (name: string, targetSize: ModelTarget): ModelEntry => ({ file: `golf/near/${name}.glb`, phone: `golf/phone/${name}.glb`, targetSize, pack: 'golf' });

export const MODEL_MANIFEST = {
  // vehicle
  // CC BY models; the vehicle fit measures them again, so the size is only a starting scale
  'vehicle.lodgy.real': model('real', 'lodgy-merc_tv', 4.5),
  'vehicle.rv.real': { ...model('real', 'motorhome-gmc', 6.8), phone: 'real/motorhome-gmc-phone.glb' },
  // prop
  'prop.crate': model('sketchfab', 'crate', longest(PROP_KINDS.crate.halfExtents)),
  'prop.cart': model('sketchfab', 'cart', longest(PROP_KINDS.cart.halfExtents)),
  'prop.barrier': model('sketchfab', 'barrier', longest(PROP_KINDS.barrier.halfExtents)),
  'prop.cone': model('sketchfab', 'cone', 0.7),
  'prop.scooter': model('sketchfab', 'scooter', longest(PROP_KINDS.scooter.halfExtents)),
  // the handgun: in a player's hand, and as the gun item; the longest side in metres
  'prop.gun': model('sketchfab', 'gun', 0.4),
  // first person: both forearms posed round the handgun, in its frame (muzzle +z, an empty node 'grip' at the pistol grip); the size is the file's own, so it is not rescaled
  'view.arms': model('sketchfab', 'arms', 0.659),
  // anchor
  'anchor.boulder': model('sketchfab', 'rocks', 2.2),
  'anchor.palm': race('palm-young', 6, false),
  'anchor.milestone': race('boulder-3', 1.6, false),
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
  'stop.fuel': race('stop-station', 16.02, false),
  'stop.garage': race('stop-garage', 10.28, false),
  'decor.stop.food': race('stop-food', 5.42, true),
  // decor (the longest side in metres; placed in step 33 task 2)
  // Race scenery (the longest side in metres).
  'decor.palm.young': race('palm-young', 5.5, true),
  'decor.palm.dead': race('palm-dead', 4.5, true),
  'decor.palm.tall': reused('palm-tall', 8),
  'decor.palm.slim': reused('palm-slim', 7),
  'decor.palm.pair': reused('palm-pair', 7),
  'decor.tree.acaciaA': race('tree-acacia-a', 10, true),
  'decor.tree.acaciaB': race('tree-acacia-b', 7.5, true),
  'decor.tree.olive': race('tree-olive', 5, true),
  'decor.tree.poplarA': race('tree-poplar-a', 12, true),
  'decor.tree.poplarB': race('tree-poplar-b', 10, true),
  'decor.bush.dry': race('shrub-dry', 1.25, false),
  'decor.bush.thorn': race('shrub-thorn', 1.1, false),
  'decor.bush.sage': race('shrub-sage', 1.3, false),
  'decor.grass.dry': race('grass-dry', 0.76, false),
  'decor.grass.green': race('grass-green', 0.69, false),
  'decor.grass.tall': race('grass-tall', 0.89, false),
  'decor.grass.reeds': race('reeds', 1.71, false),
  'decor.grass.poppy': race('flowers-poppy', 0.76, false),
  'decor.stone.a': race('stones-a', 2.08, true),
  'decor.stone.b': race('stones-b', 2.08, true),
  'decor.rock.boulderA': race('boulder-1', 2.8, true),
  'decor.rock.boulderB': race('boulder-2', 2.6, true),
  'decor.rock.boulderC': race('boulder-3', 2.4, true),
  'decor.rock.boulderD': race('boulder-4', 2.2, true),
  'decor.rock.groupA': race('rocks-group-a', 5, true),
  'decor.rock.groupB': race('rocks-group-b', 5, true),
  'decor.cactus.pear': race('cactus-pear', 1.4, true),
  'decor.cactus.tall': race('cactus-tall', 2.8, true),
  'decor.agave': race('agave', 2.14, true),
  'decor.crop.wheat': race('field-wheat', 4, false),
  'decor.crop.maize': race('field-maize', 4, false),
  'decor.crop.alfalfa': race('field-alfalfa', 4, false),
  'decor.cliff.a': race('cliff-a', 24, true),
  'decor.cliff.b': race('cliff-b', 24, true),
  'decor.cliff.c': race('cliff-c', 24, true),
  'decor.house.ochreA': race('house-ochre-a', 10.64, true),
  'decor.house.ochreB': race('house-ochre-b', 11.47, true),
  'decor.house.ochreC': race('house-ochre-c', 7.72, true),
  'decor.house.ochreD': race('house-ochre-d', 9.5, true),
  'decor.house.ochreE': race('house-ochre-e', 9.08, true),
  'decor.house.mountainA': race('house-mountain-a', 10.64, true),
  'decor.house.mountainB': race('house-mountain-b', 8.64, true),
  'decor.house.mountainC': race('house-mountain-c', 9.46, true),
  'decor.building.modernA': race('house-modern-a', 15.22, true),
  'decor.building.modernB': race('house-modern-b', 20.2, true),
  'decor.building.shopA': race('shop-a', 7.5, true),
  'decor.building.shopB': race('shop-b', 5.88, true),
  'decor.building.shopC': race('shop-c', 7.48, true),
  'decor.ruin': race('ruin-wall', 8.8, true),
  'decor.light.single': race('lamp-single', 7.06, false),
  'decor.light.double': race('lamp-double', 7.06, false),
  'decor.pole': race('pole-power', 20, true),
  'decor.fence.iron': race('fence-iron', 3.14, false),
  'decor.fence.wall': race('wall-low', 4.54, false),
  'decor.sign.bend': race('sign-bend', 3, false),
  'decor.sign.direction': race('sign-direction', 2.6, false),
  'decor.sign.speed': race('sign-speed', 2.92, false),
  'decor.works.barrier': race('works-barrier', 2, false),
  'decor.works.cone': race('works-cone', 0.75, false),
  'decor.works.light': race('works-light', 1.26, false),
  'decor.works.fence': race('works-fence', 2.56, false),
  'decor.works.gravel': race('works-gravel', 3.2, true),
  'decor.works.digger': race('works-digger', 6.3, true),
  'decor.street.bin': race('bin-wheelie', 1.1, true),
  'decor.street.crates': race('market-crates', 3.13, false),
  'decor.street.cart': race('cart-mule', 4.6, true),
  'decor.street.hay': race('hay-bales', 2.2, true),
  'decor.street.well': race('well', 2.4, true),
  'decor.moped': reused('scooter', 2),
  'decor.car.taxi': reused('taxi', 4.6),
  'decor.stop.garage': race('stop-garage', 10.28, true),
  'decor.kasbah': model('sketchfab', 'kasbah', 24),
  'decor.mosque': model('sketchfab', 'mosque', 30),
  // Step 40 models. The pine, the hatchback and the kasbah come in the author's units, so the size is the real one in metres (the longest side: pine height, car length, kasbah width).
  'decor.pine': reused('pine', 12),
  'decor.broadleaf': reused('broadleaf', 9),
  'decor.adobe': reused('adobe-house', 9),
  'decor.kasbah.landmark': model('sketchfab', 'kasbah-abh', 40),
  'decor.car.hatchback': model('sketchfab', 'car-hatchback', 4),
  'decor.car.minicab': model('sketchfab', 'car-minicab', 3.6),
  'decor.stall': model('sketchfab', 'stall', 3.2),
  'decor.tyres': model('sketchfab', 'tyres', 1),
  // The mountain town (step 40b): the longest side in metres; vehicles face +Z but the minibus, which faces -Z.
  'decor.town.van': model('sketchfab', 'old-van', 4.8),
  'decor.town.minibus': model('sketchfab', 'minibus', 5.2),
  'decor.town.trike': model('sketchfab', 'cargo-trike', 3),
  'decor.town.pickup': model('sketchfab', 'pickup', 4.7),
  'decor.town.brick': model('sketchfab', 'brick-building', 24),
  'decor.town.man': model('sketchfab', 'townsman', 1.75),
  'decor.town.woman': model('sketchfab', 'person-suit', 1.66),
  'decor.cliffs': model('sketchfab', 'cliffs', 10),
  'decor.mountains': model('sketchfab', 'mountains', 30),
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
  'villa.fridge': villaModel('fridge', 1.85),
  'villa.barStool': villaModel('bar-stool', 1),
  'villa.dresser': villaModel('kitchen-dresser', 2.77),
  'villa.cafeTable': villaModel('outdoor-dining', 2),
  'villa.longTable': villaModel('long-table', 2.6),
  'villa.velvetChair': villaModel('velvet-chair', 0.96),
  'villa.cornerSofa': villaModel('corner-sofa', 3),
  'villa.coffeeTable': villaModel('coffee-table', 1.1),
  'villa.tvUnit': villaModel('tv-unit', 1.8),
  'villa.monstera': villaModel('plant-monstera', 1.35),
  'villa.cushionTeal': villaModel('cushion-teal', 0.45),
  'villa.cushionRed': villaModel('cushion-red', 0.45),
  'villa.bedMade': villaModel('bed', 2.2),
  'villa.bedsideTable': villaModel('bedside-table', 0.55),
  'villa.wardrobe': villaModel('wardrobe', 2.1),
  'villa.suitcase': villaModel('suitcase-open', 0.7),
  'villa.officeChair': villaModel('office-chair', 0.95),
  'villa.monitor': villaModel('monitor', 0.6),
  'villa.barbecue': villaModel('barbecue', 1.15),
  'villa.deckChair': villaModel('deck-chair', 1.3),
  'villa.gardenLight': villaModel('garden-light', 0.6),
  'villa.weightRack': villaModel('weight-rack', 1.5),
  'villa.gymBench': villaModel('gym-bench', 1.6),
  'villa.yogaMat': villaModel('yoga-mat', 1.8),
  'villa.solarPanel': villaModel('solar-panel', 1.7),
  'villa.fruitBowl': villaModel('fruit-bowl', 0.34),
  'villa.bread': villaModel('bread', 0.28),
  'villa.pans': villaModel('pots-pans', 0.6),
  'villa.hood': villaModel('cooker-hood', 1.3),
  'villa.panRack': villaModel('pan-rack', 1.2),
  // Step 41b: PrimeGolf and the arrival (the longest side in metres; the ball is its real 42.7 mm and the scene draws it larger).
  'golf.ball': model('sketchfab', 'golf-ball', 0.0427),
  'golf.driver': model('sketchfab', 'golf-driver', 1.12),
  // The range's furniture (step 43d), fetched only with PrimeGolf; each size is that of its box in the shared course.
  'decor.golf.sofa': model('terminal', 'lounge-sofa', { x: 2.36, y: 0.89, z: 0.88 }),
  'decor.golf.bar': golf('bar-counter', { x: 4, y: 1.02, z: 1.22 }),
  'decor.golf.stool': golf('bar-stool', { x: 0.37, y: 1, z: 0.4 }),
  'decor.golf.highTable': golf('high-table', { x: 1.21, y: 1.3, z: 1.36 }),
  'decor.golf.lamp': golf('floor-lamp-modern', { x: 0.59, y: 1.6, z: 0.34 }),
  'arrival.booth': model('sketchfab', 'rental-booth', 4.07),
  'arrival.terminal': model('sketchfab', 'terminal', 23.8),
  // Step 41c: the buggy is built at its own size in metres (ground at y 0, wheels at the config's track and wheelbase, so the size is the file's real length); the tent, camel, table and cushion are fitted by the scenes.
  'vehicle.buggy': model('sketchfab', 'buggy', 4.2786),
  'vehicle.buggy.phone': model('sketchfab', 'buggy-phone', 4.2786),
  'decor.tent': model('sketchfab', 'desert-tent', 7.4),
  'decor.camel': model('sketchfab', 'camel', 2.9),
  // The camp's own set (step 43d), fetched with the camp only.
  'decor.camp.tent': camp('tent-small', 2.99),
  'decor.camp.firePit': camp('fire-pit', 1.3),
  'decor.camp.firewood': camp('firewood', 1.1),
  'decor.camp.jarTall': camp('jar-tall', 0.75),
  'decor.camp.jarVase': camp('jar-vase', 0.6),
  'decor.camp.sack': camp('sack', 0.6),
  'decor.camp.handcart': camp('handcart', 2.2),
  'decor.camp.rugA': camp('rug-camp-a', 3.22),
  'decor.camp.rugB': camp('rug-camp-b', 2.62),
  'decor.camp.cushionRed': camp('cushion-red', 0.45),
  'decor.camp.cushionTeal': camp('cushion-teal', 0.45),
  'decor.camp.lantern': model('terminal', 'lantern', 0.85),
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
  'airport.carSedan': { ...model('sketchfab', 'car-sedan', 4.5), phone: 'sketchfab/car-sedan-phone.glb' },
  'airport.carHatch': { ...model('sketchfab', 'car-hatch', 3.8), phone: 'sketchfab/car-hatch-phone.glb' },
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
  // the souk (step 41d); they load with its course only
  ...SOUK_MODELS,
  // the rich quarter (step 41e-1); they load with its course only
  ...QUARTER_MODELS,
  // Wednesday's (step 41f); they load with the villa and the jam only
  ...WEDNESDAY_MODELS,
} as const satisfies Record<string, ModelEntry>;

export type ModelKey = keyof typeof MODEL_MANIFEST;

export const MODEL_KEYS = Object.keys(MODEL_MANIFEST) as ModelKey[];

export const modelFile = (entry: ModelEntry, light: boolean): string => (light ? (entry.phone ?? entry.file) : entry.file);

export const MODELS_BASE_URL = '/models/';

// The skinned human and its clips; loaded as they are, not fitted like the models above.
export const HUMAN_FILES = { body: 'characters/human.glb', clips: 'characters/human-clips.glb' } as const;
