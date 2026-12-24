import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';

const PUBLIC = join(import.meta.dirname, '../../public');
const FOLDER = join(PUBLIC, 'models/sketchfab');
const NAMES = [
  'jerrycan', 'toolbox', 'first-aid', 'tajine', 'coin', 'crate', 'barrier', 'cart', 'scooter', 'goat', 'rocks',
  'tyres', 'cone', 'cliffs', 'kasbah', 'mosque', 'stall', 'mountains', 'headdress', 'treedent', 'fromage-blanc', 'koke-zero', 'ammo', 'gun', 'knife',
  'pine', 'broadleaf', 'adobe-house', 'kasbah-abh', 'car-hatchback', 'car-minicab',
  'couch', 'kitchen-island', 'dining-set', 'bed', 'laptop', 'pool-lounger', 'parasol', 'atm', 'shop-kiosk', 'tennis-court-net', 'treadmill',
  'golf-ball', 'golf-driver', 'rental-booth', 'terminal',
  'desert-tent', 'camel', 'low-table', 'floor-cushion',
];
// Step 43a: the airport theme (the A-pose and T-pose people wait for 43b).
const AIRPORT_NAMES = [
  'luggage-trolley', 'suitcase-rolling', 'suitcase-stack', 'baggage-cart', 'cafe-set', 'bin', 'traffic-cone', 'crowd-barrier', 'turnstile',
  'boom-gate', 'bench-modern', 'seats-row', 'bollard-post', 'delineator', 'lamp-post', 'palm-tall', 'palm-slim', 'palm-pair', 'planter-urn', 'flag-pole',
  'wayfinding-totem', 'bus-stop-glass', 'bus-stop-shelter', 'kiosk', 'guard-booth', 'sign-gate', 'arrivals-board', 'sign-wc',
  'taxi', 'minibus', 'car-sedan', 'car-hatch', 'person-suit', 'fountain', 'building-garage', 'building-concourse', 'building-shop', 'building-rental-office',
];

// Step 43a2: the groups, the café, the booth, the backdrop and the street furniture (the textures are counted in arrivalBudget.test.ts).
const DETAIL_NAMES = [
  'cafe-terrace', 'hedge', 'wall-low', 'mountains-peaks', 'mountain-massif', 'mosque-minaret', 'minaret-slim', 'booth-guard', 'drain-grate', 'manhole',
  'taxi-yellow', 'suitcase-brown', 'suitcase-trunk',
];

// Step 46: the first-person arms and what the enemies wear and hold.
const SHOOTER_NAMES = ['arms', 'karambit', 'vest', 'skimask'];
// The six-seat buggy, made for this game, in a full and a phone file.
const BUGGY_NAMES = ['buggy', 'buggy-phone'];
// The street's cars merged and thinned for phones.
const PHONE_NAMES = ['car-sedan-phone', 'car-hatch-phone'];

// The town at the foot of the mountain (step 40b): 1.5 MB between them at most.
const MOUNTAIN_NAMES = ['old-van', 'cargo-trike', 'pickup', 'brick-building', 'townsman'];

test('T2: the 116 files of models/sketchfab exist, the first 50 add at most 8 MB, the 38 of step 43a at most 6 MB, and none is over 1.5 MB', () => {
  const files = readdirSync(FOLDER).filter((name) => name.endsWith('.glb'));
  expect(files.sort()).toEqual([...NAMES, ...AIRPORT_NAMES, ...DETAIL_NAMES, ...SHOOTER_NAMES, ...BUGGY_NAMES, ...PHONE_NAMES, ...MOUNTAIN_NAMES].map((name) => `${name}.glb`).sort());
  const sum = (names: readonly string[]) => names.reduce((total, name) => total + statSync(join(FOLDER, `${name}.glb`)).size, 0);
  for (const file of files) expect(statSync(join(FOLDER, file)).size, file).toBeLessThanOrEqual(1.5 * 1024 * 1024);
  expect(sum(MOUNTAIN_NAMES)).toBeLessThanOrEqual(1.5 * 1024 * 1024);
  expect(sum(SHOOTER_NAMES)).toBeLessThanOrEqual(1024 * 1024);
  expect(sum(NAMES)).toBeLessThanOrEqual(8 * 1024 * 1024);
  expect(sum(AIRPORT_NAMES)).toBeLessThanOrEqual(6 * 1024 * 1024);
});

test('T2: the night and overcast skies exist', () => {
  for (const file of ['qwantani_night_puresky_1k.hdr', 'kloofendal_overcast_puresky_1k.hdr']) {
    expect(existsSync(join(PUBLIC, 'env', file)), file).toBe(true);
  }
});
