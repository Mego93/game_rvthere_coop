import { getCourse, getCourseDef, routeFrame, ROAD_WIDTH } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { roadDecals } from './roadDecals';

describe('road decals (43c Task 3 rule 8)', () => {
  const course = getCourse('desert');
  const quads = roadDecals(course, getCourseDef('desert')!);

  it('lays verges, worn lines, patches and tyre marks along the road, the same every time', () => {
    for (const kind of ['spill', 'edge', 'centre', 'patch', 'tyres', 'drift'] as const) expect(quads.some((q) => q.kind === kind), kind).toBe(true);
    expect(roadDecals(course, getCourseDef('desert')!)).toEqual(quads);
  });

  it('stays on the road and its verge, never on sand, ford or pit sections', () => {
    const frame = routeFrame(course);
    for (const quad of quads) {
      for (const [x, , z] of quad.corners) expect(frame.nearest(x, z).d).toBeLessThan(ROAD_WIDTH / 2 + 4);
    }
  });

  it('paves the city and drifts no sand there', () => {
    const city = roadDecals(getCourse('city'), getCourseDef('city')!);
    expect(city.some((q) => q.kind === 'pavement')).toBe(true);
    expect(city.some((q) => q.kind === 'drift')).toBe(false);
    expect(quads.some((q) => q.kind === 'pavement')).toBe(false);
  });
});
