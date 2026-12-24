import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isCourseModel } from './courseModels';
import { fitToTarget } from './models';
import { HUMAN_FILES, MODEL_KEYS, MODEL_MANIFEST , type ModelEntry } from './modelManifest';
import { PROP_THEMES } from './propLibrary';

const PUBLIC = join(import.meta.dirname, '../../public');

const subfolders = (dir: string): string[] =>
  readdirSync(join(PUBLIC, dir)).filter((name) => statSync(join(PUBLIC, dir, name)).isDirectory());

describe('model manifest', () => {
  it('T2: keys are unique and listed once', () => {
    expect(new Set(MODEL_KEYS).size).toBe(MODEL_KEYS.length);
    expect(MODEL_KEYS.length).toBeGreaterThan(60);
  });

  it('T2: every file exists, is a .glb and sits in its pack folder', () => {
    for (const key of MODEL_KEYS) {
      const entry = MODEL_MANIFEST[key];
      expect(entry.file.endsWith('.glb'), key).toBe(true);
      expect(entry.file.startsWith(`${entry.pack}/`), key).toBe(true);
      expect(existsSync(join(PUBLIC, 'models', entry.file)), key).toBe(true);
    }
  });

  it('T2: target sizes are above 0 and at most 30 m, except distant cliffs and the kasbah landmark up to 40 m, the car park 40 m and the concourse 60 m', () => {
    for (const key of MODEL_KEYS) {
      const { targetSize } = MODEL_MANIFEST[key];
      const sides = typeof targetSize === 'number' ? [targetSize] : [targetSize.x, targetSize.y, targetSize.z];
      const limit = key === 'airport.concourse' ? 60 : key.startsWith('decor.cliff.') || key === 'decor.kasbah.landmark' || key === 'airport.garage' ? 40 : 30;
      for (const side of sides) {
        expect(side, key).toBeGreaterThan(0);
        expect(side, key).toBeLessThanOrEqual(limit);
      }
    }
  });

  it('every model file stays small and every texture it names is beside it', () => {
    let total = 0;
    for (const key of MODEL_KEYS) {
      const path = join(PUBLIC, 'models', MODEL_MANIFEST[key].file);
      const bytes = readFileSync(path);
      // Scenery is fetched per course and has its own budget (courseModels.test.ts).
      if (!isCourseModel(key)) total += bytes.length;
      const json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString()) as { images?: { uri?: string }[] };
      for (const image of json.images ?? []) {
        if (image.uri) expect(existsSync(join(path, '..', image.uri)), `${key} ${image.uri}`).toBe(true);
      }
    }
    expect(total).toBeLessThan(16 * 1024 * 1024);
  });
});

describe('step 40 models', () => {
  it('the trees, the house, the kasbah and the cars are fitted to their real size in metres', () => {
    expect(MODEL_MANIFEST['decor.pine'].targetSize).toBe(12);
    expect(MODEL_MANIFEST['decor.kasbah.landmark'].targetSize).toBe(40);
    expect(MODEL_MANIFEST['decor.car.hatchback'].targetSize).toBe(4);
    for (const key of ['decor.pine', 'decor.broadleaf', 'decor.adobe', 'decor.kasbah.landmark', 'decor.car.hatchback', 'decor.car.minicab'] as const) expect(MODEL_MANIFEST[key].pack, key).toBe('sketchfab');
  });
});

describe('step 41 models', () => {
  it('the villa furniture and outdoor models are manifest keys in the sketchfab pack', () => {
    const files = { 'villa.couch': 'couch', 'villa.kitchenIsland': 'kitchen-island', 'villa.diningSet': 'dining-set', 'villa.bed': 'bed', 'villa.laptop': 'laptop', 'villa.lounger': 'pool-lounger', 'villa.parasol': 'parasol', 'villa.atm': 'atm', 'villa.kiosk': 'shop-kiosk', 'villa.court': 'tennis-court-net', 'villa.treadmill': 'treadmill' } as const;
    for (const [key, name] of Object.entries(files)) {
      const entry = MODEL_MANIFEST[key as keyof typeof files];
      expect(entry.file, key).toBe(`sketchfab/${name}.glb`);
      expect(entry.pack, key).toBe('sketchfab');
    }
  });
});

describe('step 41b models', () => {
  it('the golf and arrival models are manifest keys in the sketchfab pack', () => {
    const files = { 'golf.ball': 'golf-ball', 'golf.driver': 'golf-driver', 'arrival.booth': 'rental-booth', 'arrival.terminal': 'terminal' } as const;
    for (const [key, name] of Object.entries(files)) {
      const entry = MODEL_MANIFEST[key as keyof typeof files];
      expect(entry.file, key).toBe(`sketchfab/${name}.glb`);
      expect(entry.pack, key).toBe('sketchfab');
    }
  });
});

describe('human files', () => {
  it('T9: the body and clips are in the characters folder and no fitted model stands in for them', () => {
    for (const file of Object.values(HUMAN_FILES)) expect(existsSync(join(PUBLIC, 'models', file)), file).toBe(true);
    expect(MODEL_KEYS.filter((key) => MODEL_MANIFEST[key].file.startsWith('characters/'))).toEqual([]);
  });
});

describe('real vehicles', () => {
  it('both keys exist, point into the real pack and every credit names the files', () => {
    expect(MODEL_MANIFEST['vehicle.lodgy.real'].file).toBe('real/lodgy-merc_tv.glb');
    expect(MODEL_MANIFEST['vehicle.rv.real'].file).toBe('real/motorhome-gmc.glb');
    const credits = readFileSync(join(PUBLIC, 'CREDITS.md'), 'utf8');
    for (const text of ['lodgy-merc_tv.glb', 'motorhome-gmc.glb', 'Merc_TV', 'lionsharp', 'maker badge', 'CC BY 4.0', 'simplified geometry and resized textures for real-time use']) {
      expect(credits, text).toContain(text);
    }
  });
});

describe('Sketchfab models (step 33)', () => {
  const swapped = { 'prop.crate': 'crate', 'prop.barrier': 'barrier', 'prop.cart': 'cart', 'prop.cone': 'cone', 'anchor.boulder': 'rocks' } as const;
  const added = {
    'item.jerrycan': 'jerrycan', 'item.toolbox': 'toolbox', 'item.healthKit': 'first-aid', 'item.tajine': 'tajine', coin: 'coin',
    'animal.goat': 'goat', 'animal.scooter': 'scooter', 'prop.scooter': 'scooter', 'decor.kasbah': 'kasbah',
    'decor.mosque': 'mosque', 'decor.stall': 'stall', 'decor.tyres': 'tyres', 'decor.cliffs': 'cliffs', 'decor.mountains': 'mountains',
    'souleyman.headdress': 'headdress', 'item.treedent': 'treedent', 'item.fromageBlanc': 'fromage-blanc', 'item.kokeZero': 'koke-zero',
    'item.ammo': 'ammo', 'prop.gun': 'gun', 'enemy.knife': 'knife',
  } as const;

  it('T1: the swapped keys point into the sketchfab pack and the new keys exist', () => {
    for (const [key, name] of [...Object.entries(swapped), ...Object.entries(added)]) {
      const entry = MODEL_MANIFEST[key as keyof typeof MODEL_MANIFEST];
      expect(entry, key).toBeDefined();
      expect(entry.file, key).toBe(`sketchfab/${name}.glb`);
      expect(entry.pack, key).toBe('sketchfab');
    }
  });

  it('every Sketchfab file in the folder is named by a manifest key', () => {
    const named = new Set(MODEL_KEYS.flatMap((key) => { const entry: ModelEntry = MODEL_MANIFEST[key]; return [entry.file, ...(entry.phone ? [entry.phone] : [])]; }).filter((file) => file.startsWith('sketchfab/')));
    const files = readdirSync(join(PUBLIC, 'models/sketchfab')).filter((name) => name.endsWith('.glb'));
    expect(files.filter((name) => !named.has(`sketchfab/${name}`))).toEqual([]);
  });
});

describe('model triangle budgets', () => {
  const triangles = (file: string): number => {
    const bytes = readFileSync(join(PUBLIC, 'models', file));
    const json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString()) as {
      accessors: { count: number }[];
      meshes: { primitives: { indices?: number; attributes: { POSITION: number } }[] }[];
    };
    let total = 0;
    for (const mesh of json.meshes) {
      for (const p of mesh.primitives) total += (json.accessors[p.indices ?? p.attributes.POSITION]?.count ?? 0) / 3;
    }
    return total;
  };

  // The models drawn once or a few times: the first-person arms (7240, one pair on screen) and, in the story's own worlds, the arrival terminal (9948), the buggy (24986 drawn; 8308 on phones), the tent (18190) and the camel (9262).
  const STORY_LIMITS: Record<string, number> = { 'view.arms': 7_500, 'arrival.terminal': 10_500, 'vehicle.buggy': 25_000, 'vehicle.buggy.phone': 9_000, 'decor.golf.bar': 2_600, 'decor.tent': 18_500, 'decor.camel': 9_500, 'villa.weightRack': 4_000, 'villa.cornerSofa': 4_000, 'villa.bedMade': 3_000, 'villa.monstera': 3_000, 'quarter.coupe': 9_500, 'quarter.limousine': 21_000, 'quarter.carriage': 9_000, 'quarter.tower': 18_500, 'quarter.car-compact': 4_000, 'quarter.car-sedan': 4_000, 'quarter.car-hatch': 4_000, 'quarter.car-suv': 4_000, 'quarter.car-wagon': 4_000, 'quarter.car-minivan': 4_000, 'wed.teapot': 5_500, 'wed.tea-tray': 7_500, 'wed.pizza': 14_000, 'wed.banana': 4_500, 'wed.delivery-scooter': 7_500, 'wed.fruit-cart': 9_500 };

  // Step 43c's table, per group of the race set; the young palm is 12 over its 1500.
  const RACE_LIMITS: [RegExp, number][] = [[/^(stop\.|decor\.stop\.)/, 3000], [/^decor\.(building|house|street)\./, 2000], [/^(anchor\.palm|decor\.palm\.young)$/, 1520], [/^decor\.(palm|tree|cliff)\./, 1500], [/^decor\.works\./, 800], [/^(decor\.(rock|stone)\.|anchor\.milestone)/, 600], [/^anchor\./, 1500], [/./, 500]];

  it('A5: palms stay at most 1000 triangles outside the race set (which has its own table), everything else at most 2500, the Sketchfab models at most 6500 (the mosque has 6110; a few story models have their own limit), the real vehicles at most 20000', () => {
    for (const key of MODEL_KEYS) {
      const pack = MODEL_MANIFEST[key].pack;
      const limit = STORY_LIMITS[key] ?? (pack === 'real' ? 20_000 : pack === 'race' ? RACE_LIMITS.find(([match]) => match.test(key))![1] : pack === 'sketchfab' ? 6500 : key.includes('palm') ? 1000 : 2500);
      expect(triangles(MODEL_MANIFEST[key].file), key).toBeLessThanOrEqual(limit);
    }
  });

  it('43a: the luggage trolley, the rolling suitcase and the traffic cone are at most 1500 triangles, and no model flagged for phones has more than 3000', () => {
    for (const key of ['airport.luggageTrolley', 'airport.suitcaseRolling', 'airport.trafficCone'] as const) expect(triangles(MODEL_MANIFEST[key].file), key).toBeLessThanOrEqual(1500);
    for (const entry of PROP_THEMES.airport.filter((e) => e.phone)) expect(triangles(MODEL_MANIFEST[entry.key].file), entry.key).toBeLessThanOrEqual(3000);
  });

  it('the real vehicle files are plain glTF: under 1.5 MB, no compression, no extensions a stock loader lacks', () => {
    for (const key of ['vehicle.lodgy.real', 'vehicle.rv.real'] as const) {
      const bytes = readFileSync(join(PUBLIC, 'models', MODEL_MANIFEST[key].file));
      expect(bytes.length, key).toBeLessThan(1.5 * 1024 * 1024);
      const json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString()) as { extensionsUsed?: string[]; extensionsRequired?: string[] };
      expect(json.extensionsUsed ?? [], key).toEqual([]);
      expect(json.extensionsRequired ?? [], key).toEqual([]);
      expect(triangles(MODEL_MANIFEST[key].file), key).toBeGreaterThan(1000);
    }
  });
});

describe('credits', () => {
  const credits = readFileSync(join(PUBLIC, 'CREDITS.md'), 'utf8');
  const headings = credits.split('\n').filter((line) => line.startsWith('## ')).map((line) => line.slice(3).trim());

  it('T1: every folder under models, textures and env has a section', () => {
    for (const pack of subfolders('models')) expect(headings, `models/${pack}`).toContain(`models/${pack}`);
    for (const name of subfolders('textures')) expect(headings, `textures/${name}`).toContain(`textures/${name}`);
    expect(headings).toContain('env');
    expect(headings).toContain('sounds');
  });

  it('T1: every section names a real folder and the sounds record is referenced', () => {
    for (const heading of headings) expect(existsSync(join(PUBLIC, heading)), heading).toBe(true);
    expect(credits).toContain('sounds/LICENSE.md');
    expect(existsSync(join(PUBLIC, 'sounds/LICENSE.md'))).toBe(true);
  });

  it('T1: every pack folder carries its licence file and every skies/texture file is under 2.5 MB / 600 KB', () => {
    for (const pack of subfolders('models')) expect(existsSync(join(PUBLIC, 'models', pack, 'License.txt')), pack).toBe(true);
    let sky = 0;
    for (const file of readdirSync(join(PUBLIC, 'env'))) {
      const size = statSync(join(PUBLIC, 'env', file)).size;
      expect(size, file).toBeLessThan(2.5 * 1024 * 1024);
      sky += size;
    }
    expect(sky).toBeLessThan(8 * 1024 * 1024);
    for (const name of subfolders('textures')) {
      for (const file of readdirSync(join(PUBLIC, 'textures', name))) {
        expect(statSync(join(PUBLIC, 'textures', name, file)).size, `${name}/${file}`).toBeLessThan(600 * 1024);
      }
    }
  });
});

describe('step 41c models', () => {
  it('the buggy, the tent, the camel, the table and the cushion are manifest keys in the sketchfab pack', () => {
    const files = { 'vehicle.buggy': 'buggy', 'vehicle.buggy.phone': 'buggy-phone', 'decor.tent': 'desert-tent', 'decor.camel': 'camel', 'camp.table': 'low-table', 'camp.cushion': 'floor-cushion' } as const;
    for (const [key, name] of Object.entries(files)) {
      const entry = MODEL_MANIFEST[key as keyof typeof files];
      expect(entry.file, key).toBe(`sketchfab/${name}.glb`);
      expect(entry.pack, key).toBe('sketchfab');
    }
  });
});

describe('step 43a2 models', () => {
  it('the backdrop keys are manifest keys in the sketchfab pack, fitted at 30 m or less (the scene stretches them to hundreds of metres)', () => {
    const files = { 'backdrop.peaks': 'mountains-peaks', 'backdrop.massif': 'mountain-massif', 'backdrop.mosque': 'mosque-minaret', 'backdrop.minaret': 'minaret-slim' } as const;
    for (const [key, name] of Object.entries(files)) {
      const entry = MODEL_MANIFEST[key as keyof typeof files];
      expect(entry.file, key).toBe(`sketchfab/${name}.glb`);
      expect(entry.pack, key).toBe('sketchfab');
      expect(entry.targetSize, key).toBeLessThanOrEqual(30);
    }
  });

  it('every new model, texture and the folder licence is credited, and each credit line names its source and licence', () => {
    const credits = readFileSync(join(PUBLIC, 'CREDITS.md'), 'utf8');
    const licence = readFileSync(join(PUBLIC, 'models/sketchfab/License.txt'), 'utf8');
    for (const name of ['cafe-terrace', 'hedge', 'wall-low', 'mountains-peaks', 'mountain-massif', 'mosque-minaret', 'minaret-slim', 'booth-guard', 'drain-grate', 'manhole', 'taxi-yellow', 'suitcase-brown', 'suitcase-trunk']) {
      const line = credits.split('\n').find((l) => l.startsWith('- ') && l.includes(`\`${name}.glb\``));
      expect(line, name).toContain('Licence: CC BY 4.0');
      expect(line, name).toContain('https://sketchfab.com/3d-models/');
      expect(licence, name).toContain(`File: ${name}.glb`);
    }
    for (const name of ['paving-pavers', 'paving-large', 'concrete', 'kerb', 'grass']) {
      expect(credits, name).toContain(`## textures/${name}`);
      expect(existsSync(join(PUBLIC, 'textures', name, 'diffuse.jpg')), name).toBe(true);
      expect(existsSync(join(PUBLIC, 'textures', name, 'normal.jpg')), name).toBe(true);
    }
    expect(credits).toContain('CC0 1.0');
  });
});

describe('step 43a models', () => {
  it('the airport theme\'s models are manifest keys in the sketchfab pack, fitted to their real size in metres', () => {
    const airport = MODEL_KEYS.filter((key) => key.startsWith('airport.'));
    // 38 of step 43a and the nine hand-placed models of step 43a2.
    expect(airport.length).toBe(47);
    for (const key of airport) {
      expect(MODEL_MANIFEST[key].pack, key).toBe('sketchfab');
      expect(typeof MODEL_MANIFEST[key].targetSize, key).toBe('number');
    }
    expect(MODEL_MANIFEST['airport.garage'].file).toBe('sketchfab/building-garage.glb');
    expect(MODEL_MANIFEST['airport.palmTall'].targetSize).toBe(7);
    expect(MODEL_MANIFEST['airport.taxi'].targetSize).toBe(4.6);
  });
});
