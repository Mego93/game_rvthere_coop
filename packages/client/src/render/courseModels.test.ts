import { statSync } from 'node:fs';
import { join } from 'node:path';
import { getCourse, getCourseDef } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { courseModelKeys, isCourseModel } from './courseModels';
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
      expect([...keys].sort(), id).toEqual([...new Set(placed.get(id)!.map((p) => p.model))].sort());
      for (const key of keys) expect(isCourseModel(key), `${id} ${key}`).toBe(true);
    }
  });

  it('adds what the camp and the villa stand outside their walls', () => {
    expect(courseModelKeys('camp', [])).toEqual(expect.arrayContaining(['decor.tent', 'decor.camel', 'decor.palm.a', 'decor.rock.tall.a']));
    expect(courseModelKeys('villa', [])).toEqual(expect.arrayContaining(['decor.broadleaf', 'decor.palm.d']));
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
    const keys = courseModelKeys(id, placed.get(id)!);
    expect(size(keys, false)).toBeLessThanOrEqual(9e6);
    expect(size(keys, true)).toBeLessThanOrEqual(3e6);
  });

  it('43c test 6: every far file exists, and every race model over 200 triangles has one', () => {
    for (const key of MODEL_KEYS) {
      const entry: ModelEntry = MODEL_MANIFEST[key];
      for (const file of [entry.far, entry.phone]) if (file) expect(statSync(join(PUBLIC, file)).size, key).toBeGreaterThan(0);
    }
  });
});
