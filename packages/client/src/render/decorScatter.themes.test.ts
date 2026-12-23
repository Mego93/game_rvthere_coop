import { createHash } from 'node:crypto';
import { getCourse, getCourseDef, ROAD_WIDTH, segmentRanges } from '@lodgy/shared';
import { describe, expect, test } from 'vitest';
import { AIRPORT_CITY_SHARE, KASBAH_HALF_FOOTPRINT, PARKED_LATERAL, footprintTop, scatterDecor, seedFromId } from './decorScatter';
import { mountainTown } from './mountainTown';
import { landHeight, routeDistance, terrainHeight } from './terrain';
import { corridorOf } from '@lodgy/shared';

// The themes' own tables; the dressing has its tests in dressing.test.ts.
const place = (id: string) => scatterDecor(getCourse(id), getCourseDef(id), seedFromId(id), { dressing: false });
const count = (list: { model: string }[], prefix: string) => list.filter((p) => p.model.startsWith(prefix)).length;
const CITY_MODELS = ['decor.building', 'decor.house', 'decor.light', 'decor.pole', 'decor.fence', 'decor.car'];
// The mountain's own houses stand beside open road.
const cityCount = (list: { model: string }[]) => CITY_MODELS.reduce((sum, prefix) => sum + count(list, prefix), 0) - count(list, 'decor.house.mountain');

function alongOf(course: ReturnType<typeof getCourse>, x: number, z: number): number {
  let best = Infinity;
  let along = 0;
  let walked = 0;
  for (let i = 0; i < course.route.length - 1; i++) {
    const [x0, z0] = course.route[i]!;
    const [x1, z1] = course.route[i + 1]!;
    const length = Math.hypot(x1 - x0, z1 - z0);
    const t = length === 0 ? 0 : Math.min(1, Math.max(0, ((x - x0) * (x1 - x0) + (z - z0) * (z1 - z0)) / (length * length)));
    const d = Math.hypot(x - (x0 + (x1 - x0) * t), z - (z0 + (z1 - z0) * t));
    if (d < best) {
      best = d;
      along = walked + t * length;
    }
    walked += length;
  }
  return along;
}
const lengthOf = (course: ReturnType<typeof getCourse>) => course.route.reduce((sum, p, i) => (i === 0 ? 0 : sum + Math.hypot(p[0] - course.route[i - 1]![0], p[1] - course.route[i - 1]![1])), 0);

describe('V3 themes', () => {
  test('a course with no theme scatters exactly as recorded with step 43c\'s models', () => {
    const hash = (id: string) => createHash('sha1').update(JSON.stringify(place(id))).digest('hex');
    expect(hash('airport')).toBe('3a2723016b8341bf96633162bfbe600cf8bec03b');
    expect(hash('segment-demo')).toBe('e9b07c2e3ddce7b9ea451b7d076a01f8ee9871b2');
    expect(hash('marrakech')).toBe('84d14cfb6e095c62684ef4926040de69ebd7fc60');
  });

  test('desert: no city at all, and the new tree and house models stay out', () => {
    const list = place('desert');
    expect(cityCount(list)).toBe(0);
    expect(count(list, 'decor.palm')).toBeGreaterThan(100);
    expect(count(list, 'decor.cactus')).toBeGreaterThan(20);
    for (const prefix of ['decor.pine', 'decor.tree.poplar', 'decor.house.mountain', 'decor.kasbah.landmark', 'decor.car']) expect(count(list, prefix), prefix).toBe(0);
  });

  test('valley: dense poplars and olives, no dead or date palms, cacti or city', () => {
    const list = place('valley');
    expect(count(list, 'decor.tree.poplar')).toBeGreaterThan(200);
    expect(count(list, 'decor.tree.olive')).toBeGreaterThan(100);
    expect(count(list, 'decor.palm') + count(list, 'decor.cactus')).toBe(0);
    expect(cityCount(list)).toBe(0);
    expect(count(list, 'decor.pine') + count(list, 'decor.tree.acacia')).toBe(0);
  });

  test('mountain: rock and scrub, mountain houses in clusters, one kasbah on the last flat straight and no city', () => {
    const course = getCourse('mountain');
    const def = getCourseDef('mountain')!;
    const list = place('mountain');
    // The town at the foot is the one built-up stretch.
    const town = new Set(mountainTown(course).map((p) => `${p.model} ${p.x} ${p.z}`));
    expect(town.size).toBeGreaterThan(100);
    expect(cityCount(list.filter((p) => !town.has(`${p.model} ${p.x} ${p.z}`)))).toBe(0);
    expect(count(list, 'decor.rock') + count(list, 'decor.stone')).toBeGreaterThan(count(list, 'decor.palm') * 5);
    expect(count(list, 'decor.crop')).toBe(0);
    const houses = list.filter((p) => p.model.startsWith('decor.house.mountain'));
    expect(houses.length).toBeGreaterThanOrEqual(12);
    // Clusters: most houses have another within 20 m.
    const near = houses.filter((a) => houses.some((b) => b !== a && Math.hypot(a.x - b.x, a.z - b.z) < 20));
    expect(near.length).toBeGreaterThanOrEqual(houses.length * 0.7);
    const kasbah = list.filter((p) => p.model === 'decor.kasbah.landmark');
    expect(kasbah).toHaveLength(1);
    const flats = segmentRanges(def).filter((r, i) => {
      const s = def.segments[i]!;
      return s.type === 'road' && !s.slope && !s.curve && r.to - r.from >= 40;
    });
    const lastFlat = flats[flats.length - 1]!;
    const along = alongOf(course, kasbah[0]!.x, kasbah[0]!.z);
    expect(along).toBeGreaterThanOrEqual(lastFlat.from - 10);
    expect(along).toBeLessThanOrEqual(lastFlat.to + 10);
    expect(routeDistance(course, kasbah[0]!.x, kasbah[0]!.z).distance).toBeGreaterThan(55);
    for (const house of houses) expect(alongOf(course, house.x, house.z) < lastFlat.from - 50 || alongOf(course, house.x, house.z) > lastFlat.to + 50).toBe(true);
  });

  test('city: the city table runs along the whole course, with parked cars outside the lane', () => {
    const course = getCourse('city');
    const total = lengthOf(course);
    const list = place('city');
    const built = list.filter((p) => p.model.startsWith('decor.building') || p.model.startsWith('decor.house'));
    expect(built.length).toBeGreaterThan(150);
    expect(built.some((p) => alongOf(course, p.x, p.z) < total * 0.15)).toBe(true);
    expect(built.some((p) => alongOf(course, p.x, p.z) > total * 0.85)).toBe(true);
    const cars = list.filter((p) => p.model.startsWith('decor.car.'));
    expect(cars.length).toBeGreaterThan(40);
    expect(new Set(cars.map((p) => p.model))).toEqual(new Set(['decor.car.hatchback', 'decor.car.minicab']));
    for (const car of cars) {
      const { distance } = routeDistance(course, car.x, car.z);
      expect(distance, 'outside the lane').toBeGreaterThanOrEqual(ROAD_WIDTH / 2 + 1);
      expect(distance).toBeLessThanOrEqual(PARKED_LATERAL + 1.3);
      expect(car.scale).toBe(1);
    }
    expect(cars.some((p) => Math.sign(Math.sin(p.yaw)) !== Math.sign(Math.sin(cars[0]!.yaw)) || Math.sign(Math.cos(p.yaw)) !== Math.sign(Math.cos(cars[0]!.yaw)))).toBe(true);
  });

  test('parked cars are decor only: the course gains no wall, prop or ground box and no car overlaps another', () => {
    const course = getCourse('city');
    const walls = course.walls.length;
    const props = course.props.length;
    const ground = course.ground.length;
    const cars = place('city').filter((p) => p.model.startsWith('decor.car.'));
    expect([course.walls.length, course.props.length, course.ground.length]).toEqual([walls, props, ground]);
    for (const a of cars) for (const b of cars) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(2.4);
  });

  test('airport road: city for the first 40 %, the road table after it, and no parked cars', () => {
    const course = getCourse('airport-road');
    const total = lengthOf(course);
    const list = place('airport-road');
    const built = list.filter((p) => p.model.startsWith('decor.building') || p.model.startsWith('decor.house') || p.model.startsWith('decor.light') || p.model.startsWith('decor.pole'));
    expect(built.length).toBeGreaterThan(40);
    for (const p of built) expect(alongOf(course, p.x, p.z)).toBeLessThanOrEqual(total * AIRPORT_CITY_SHARE + 60);
    expect(count(list, 'decor.car')).toBe(0);
    expect(count(list, 'decor.palm')).toBeGreaterThan(50);
  });

  test('every themed stage is deterministic', () => {
    for (const id of ['desert', 'valley', 'mountain', 'city', 'airport-road']) expect(place(id)).toEqual(place(id));
  });
});

describe('the kasbah landmark stands upright on the highest ground of its footprint', () => {
  test('footprintTop is the highest of a turned footprint on a slope', () => {
    const slope = (x: number) => 0.5 * x;
    expect(footprintTop(slope, 10, 0, 0, 20, 10)).toBeCloseTo(0.5 * 30, 6);
    expect(footprintTop(slope, 10, 0, Math.PI / 2, 20, 10)).toBeCloseTo(0.5 * 20, 6);
  });

  test('no mountain decor stands on or at the lip of a sheer face', () => {
    const course = getCourse('mountain');
    for (const p of place('mountain')) {
      const at = landHeight(course, p.x, p.z);
      const worst = Math.max(...[[5, 0], [-5, 0], [0, 5], [0, -5]].map(([dx, dz]) => Math.abs(landHeight(course, p.x + dx!, p.z + dz!) - at)));
      expect(worst, `${p.model} at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`).toBeLessThanOrEqual(5);
    }
  });

  test('the mountain kasbah sits at the top of the ground under its footprint', () => {
    const course = getCourse('mountain');
    const kasbah = place('mountain').find((p) => p.model === 'decor.kasbah.landmark')!;
    const ground = (x: number, z: number) => (corridorOf(course) ? landHeight(course, x, z) : terrainHeight(course, x, z));
    expect(kasbah.y).toBeCloseTo(footprintTop(ground, kasbah.x, kasbah.z, kasbah.yaw, KASBAH_HALF_FOOTPRINT.x, KASBAH_HALF_FOOTPRINT.z), 6);
    expect(kasbah.y).toBeGreaterThanOrEqual(ground(kasbah.x, kasbah.z));
    expect(kasbah.scale).toBe(1);
    // It stands on the flattest spot found, so the base floats little over the lower side.
    const lowest = Math.min(...[-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => ground(kasbah.x + i * KASBAH_HALF_FOOTPRINT.x * Math.cos(kasbah.yaw) + j * KASBAH_HALF_FOOTPRINT.z * Math.sin(kasbah.yaw), kasbah.z - i * KASBAH_HALF_FOOTPRINT.x * Math.sin(kasbah.yaw) + j * KASBAH_HALF_FOOTPRINT.z * Math.cos(kasbah.yaw)))));
    expect(kasbah.y - lowest).toBeLessThan(3);
  });
});
