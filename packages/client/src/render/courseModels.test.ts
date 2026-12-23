import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { getCourse, getCourseDef } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { courseModelKeys, forDevice, isCourseModel, SCENERY_MODELS } from './courseModels';
import { scatterDecor, seedFromId } from './decorScatter';
import { MODEL_KEYS, MODEL_MANIFEST, modelFile, type ModelEntry, type ModelKey } from './modelManifest';
import { modelFiles } from './models';

const RACE = ['desert', 'valley', 'mountain', 'city', 'airport-road', 'marrakech', 'airport', 'segment-demo', 'agafay'];
const PUBLIC = join(import.meta.dirname, '../../public/models');
const placed = new Map(RACE.map((id) => [id, scatterDecor(getCourse(id), getCourseDef(id), seedFromId(id))]));

describe('a course loads only its own models (43c rule 1)', () => {
  it('lists each model a course places, once', () => {
    for (const id of RACE) {
      const keys = courseModelKeys(id, placed.get(id)!);
      expect(new Set(keys).size, id).toBe(keys.length);
      const scenery = id === 'mountain' ? SCENERY_MODELS : [];
      expect([...keys].sort(), id).toEqual([...new Set([...placed.get(id)!.map((p) => p.model), ...scenery])].sort());
      for (const key of keys) expect(isCourseModel(key), `${id} ${key}`).toBe(true);
    }
  });

  it('adds what the camp and the villa stand outside their walls', () => {
    expect(courseModelKeys('camp', [])).toEqual(expect.arrayContaining(['decor.camel', 'decor.camp.tent', 'decor.street.well']));
    expect(courseModelKeys('villa', [])).toEqual(expect.arrayContaining(['decor.broadleaf', 'decor.palm.pair']));
  });

  it('leaves the scenery out of the page preload', () => {
    const scenery = new Set(MODEL_KEYS.filter(isCourseModel).map((key) => MODEL_MANIFEST[key].file));
    const always = new Set(MODEL_KEYS.filter((key) => !isCourseModel(key)).map((key) => MODEL_MANIFEST[key].file));
    for (const light of [false, true]) for (const file of modelFiles(light)) expect(scenery.has(file) && !always.has(file), file).toBe(false);
    expect(modelFiles(false)).not.toContain('sketchfab/mountains.glb');
    expect(modelFiles(false)).toContain('sketchfab/rocks.glb');
  });

  it('picks the phone file on a light device when there is one', () => {
    const entry: ModelEntry = { file: 'race/near/a.glb', far: 'race/far/a.glb', phone: 'race/phone/a.glb', targetSize: 1, pack: 'race' };
    expect(modelFile(entry, false)).toBe('race/near/a.glb');
    expect(modelFile(entry, true)).toBe('race/phone/a.glb');
    expect(modelFile({ ...entry, phone: undefined }, true)).toBe('race/near/a.glb');
  });
});

describe('download per course (43c test 2)', () => {
  const size = (keys: readonly ModelKey[], light: boolean) => {
    const files = new Set(keys.flatMap((key) => {
      const entry: ModelEntry = MODEL_MANIFEST[key];
      return [modelFile(entry, light), ...(entry.far ? [entry.far] : [])];
    }));
    const already = new Set(modelFiles(light));
    return [...files].filter((file) => !already.has(file)).reduce((sum, file) => sum + statSync(join(PUBLIC, file)).size, 0);
  };

  it.each(RACE)('%s stays within 9 MB on desktop and 3 MB on phones', (id) => {
    expect(size(courseModelKeys(id, placed.get(id)!), false)).toBeLessThanOrEqual(9e6);
    expect(size(courseModelKeys(id, forDevice(placed.get(id)!, true)), true)).toBeLessThanOrEqual(3e6);
  });

  const triangles = (file: string): number => {
    const bytes = readFileSync(join(PUBLIC, file));
    const json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString()) as { accessors: { count: number }[]; meshes: { primitives: { indices?: number; attributes: { POSITION: number } }[] }[] };
    return json.meshes.flatMap((mesh) => mesh.primitives).reduce((sum, p) => sum + json.accessors[p.indices ?? p.attributes.POSITION]!.count / 3, 0);
  };

  it('43c test 1: no course places or preloads a model from the five Kenney folders', () => {
    for (const key of MODEL_KEYS) expect(MODEL_MANIFEST[key].file, key).not.toMatch(/^(car-kit|city-commercial|city-roads|city-suburban|nature)\//);
  });

  it('43c test 3: every race and vehicle file is credited in all three places', () => {
    const root = readFileSync(join(PUBLIC, '../../../../CREDITS.md'), 'utf8');
    const served = readFileSync(join(PUBLIC, '../CREDITS.md'), 'utf8');
    for (const key of MODEL_KEYS) {
      const entry: ModelEntry = MODEL_MANIFEST[key];
      for (const file of [entry.file, entry.far, entry.phone]) {
        if (!file || !/^(race|real)\//.test(file)) continue;
        const name = file.split('/').pop()!;
        const licence = readFileSync(join(PUBLIC, file.split('/')[0]!, 'License.txt'), 'utf8');
        for (const [where, text] of Object.entries({ root, served, licence })) expect(text, `${where} ${file}`).toContain(name);
      }
    }
  });

  it('43c test 6: every far and phone file exists, and every race scenery model over 200 triangles has a far one', () => {
    for (const key of MODEL_KEYS.filter((k) => isCourseModel(k) && MODEL_MANIFEST[k].pack === 'race')) {
      const entry: ModelEntry = MODEL_MANIFEST[key];
      if (triangles(entry.file) > 200) expect(entry.far, key).toBeDefined();
    }
    for (const key of MODEL_KEYS) {
      const entry: ModelEntry = MODEL_MANIFEST[key];
      for (const file of [entry.far, entry.phone]) if (file) expect(statSync(join(PUBLIC, file)).size, key).toBeGreaterThan(0);
    }
  });
});

it('43d: the villa downloads at most 8 MB on a desktop and 4 MB on a phone', () => {
  for (const [light, budget] of [[false, 8e6], [true, 4e6]] as const) {
    const total = courseModelKeys('villa', [], light).reduce((sum, key) => sum + statSync(join(PUBLIC, modelFile(MODEL_MANIFEST[key], light))).size, 0);
    expect(total).toBeLessThanOrEqual(budget);
  }
});
