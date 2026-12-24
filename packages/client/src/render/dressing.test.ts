import { STAGE_IDS, getCourse, getCourseDef } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { SHOP_APART, scatterDecor, seedFromId } from './decorScatter';
import { mountainTown } from './mountainTown';
import { PALM_ROW, SOFT_FROM, SOFT_HEIGHT, SOFT_MAX_HEIGHT, SOLID_FROM, STAGE_LOOKS } from './dressing';
import { MODEL_MANIFEST } from './modelManifest';
import { routeDistance } from './terrain';

// Ground cover does not count as something to look at.
const COVER = /^decor\.(bush|grass|crop|stone|agave)/;
// The things low or small enough to have stood beside the road before the dressing.
const NEAR_KINDS = /^decor\.(bush|grass|crop|stone|agave|light|pole)/;

const placed = new Map(STAGE_IDS.map((id) => [id, scatterDecor(getCourse(id), getCourseDef(id), seedFromId(id))]));

function alongOf(route: readonly (readonly [number, number])[], x: number, z: number): number {
  let best = Infinity;
  let along = 0;
  let walked = 0;
  for (let i = 0; i + 1 < route.length; i++) {
    const [x0, z0] = route[i]!;
    const [x1, z1] = route[i + 1]!;
    const length = Math.hypot(x1 - x0, z1 - z0);
    const t = length === 0 ? 0 : Math.min(1, Math.max(0, ((x - x0) * (x1 - x0) + (z - z0) * (z1 - z0)) / (length * length)));
    const d = Math.hypot(x - x0 - (x1 - x0) * t, z - z0 - (z1 - z0) * t);
    if (d < best) [best, along] = [d, walked + t * length];
    walked += length;
  }
  return along;
}

const key = (p: { model: string; x: number; z: number }) => `${p.model} ${p.x.toFixed(2)} ${p.z.toFixed(2)}`;
// What the mountain's town lays out itself; no other course has any of it.
const town = new Set(mountainTown(getCourse('mountain')).map(key));

describe('dressing (43c Task 3)', () => {
  it('gives every stage its own look, with three to five landmarks', () => {
    for (const id of STAGE_IDS) {
      expect(STAGE_LOOKS[id]!.landmarks.length, id).toBeGreaterThanOrEqual(3);
      expect(STAGE_LOOKS[id]!.landmarks.length, id).toBeLessThanOrEqual(5);
    }
  });

  it.each(STAGE_IDS)('%s: no long stretch without something of interest within 40 m of the road (test 5)', (id) => {
    const course = getCourse(id);
    const alongs = placed.get(id)!.filter((p) => !COVER.test(p.model) && routeDistance(course, p.x, p.z).distance <= 40).map((p) => alongOf(course.route, p.x, p.z)).sort((a, b) => a - b);
    const length = course.route.reduce((sum, p, i) => (i === 0 ? 0 : sum + Math.hypot(p[0] - course.route[i - 1]![0], p[1] - course.route[i - 1]![1])), 0);
    // Over a ravine the river is what there is to see.
    const spans = [[0, 0], ...alongs.map((a) => [a, a] as const), ...course.ravines.map((r) => [r.from, r.to] as const), [length, length]].sort((a, b) => a[0]! - b[0]!);
    let reached = 0;
    let worst = 0;
    for (const [from, to] of spans) {
      worst = Math.max(worst, from! - reached);
      reached = Math.max(reached, to!);
    }
    expect(worst).toBeLessThanOrEqual(id === 'desert' ? 150 : 60);
  });

  it.each(STAGE_IDS)('%s: the drivable strip holds only soft or slight things, and the palm rows (rule 6)', (id) => {
    const course = getCourse(id);
    for (const p of placed.get(id)!) {
      const { distance } = routeDistance(course, p.x, p.z);
      // The mountain's town at the foot stands close to the pavement, as the real one does.
      if (town.has(key(p))) continue;
      if (distance >= SOLID_FROM - 0.5 || NEAR_KINDS.test(p.model) && SOFT_HEIGHT[p.model] === undefined) continue;
      if (p.model.startsWith('decor.palm') && Math.abs(distance - PALM_ROW) <= 0.7 && (id === 'city' || id === 'airport-road')) continue;
      const size = MODEL_MANIFEST[p.model].targetSize as number;
      const height = (SOFT_HEIGHT[p.model] ?? size) * p.scale;
      if (distance < SOFT_FROM) expect(height, `${p.model} at ${distance}`).toBeLessThanOrEqual(0.75);
      else expect(SOFT_HEIGHT[p.model] !== undefined || height <= 2.1 && /stone/.test(p.model), `${p.model} at ${distance}`).toBe(true);
      expect(height, p.model).toBeLessThanOrEqual(SOFT_MAX_HEIGHT + 0.01);
    }
  });

  it.each(STAGE_IDS)('%s: fills the strip with plants', (id) => {
    const course = getCourse(id);
    const inStrip = placed.get(id)!.filter((p) => SOFT_HEIGHT[p.model] !== undefined && routeDistance(course, p.x, p.z).distance < 30);
    expect(inStrip.length).toBeGreaterThan(id === 'city' ? 80 : 250);
  });

  it('never repeats a shop within 150 m', () => {
    for (const id of STAGE_IDS) {
      const shops = placed.get(id)!.filter((p) => p.model.startsWith('decor.building.shop'));
      for (const a of shops) for (const b of shops) if (a !== b && a.model === b.model) expect(Math.hypot(a.x - b.x, a.z - b.z), id).toBeGreaterThanOrEqual(SHOP_APART);
    }
  });
});
