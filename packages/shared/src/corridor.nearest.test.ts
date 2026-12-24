import { describe, expect, it } from 'vitest';
import { routeFrame } from './corridor';
import { getCourse } from './courses/index';

// The search passes over far runs of the route; it must still answer as a look at every segment does.
describe('the nearest point of the route', () => {
  it.each(['mountain', 'marrakech'])('%s: is the one a scan of every segment finds, the first among equals', (id) => {
    const course = getCourse(id);
    const frame = routeFrame(course);
    const every = Array.from({ length: course.route.length - 1 }, (_, i) => i);
    const xs = course.route.map((p) => p[0]);
    const zs = course.route.map((p) => p[1]);
    let seed = 1;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const between = (values: number[]) => Math.min(...values) - 500 + random() * (Math.max(...values) - Math.min(...values) + 1000);
    const points: [number, number][] = [...course.route.map(([x, z]) => [x, z] as [number, number]), ...Array.from({ length: 500 }, () => [between(xs), between(zs)] as [number, number])];
    // A copy of the list is not the whole route to the search, so it looks at each.
    const differ = points.filter(([x, z]) => {
      const a = frame.nearest(x, z);
      const b = frame.nearestIn(x, z, every);
      return a.i !== b.i || a.t !== b.t || a.d !== b.d || a.along !== b.along;
    });
    expect(differ).toEqual([]);
  });
});
