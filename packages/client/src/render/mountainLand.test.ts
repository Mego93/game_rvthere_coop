import { corridorOf, getCourse, routeFrame } from '@lodgy/shared';
import { describe, expect, test } from 'vitest';
import { mountainLand, VALLEY_FROM } from './mountainLand';
import { landHeight } from './terrain';

const course = getCourse('mountain');
corridorOf(course);
const land = mountainLand(course);
const frame = routeFrame(course);

describe('the drawn land of the mountain', () => {
  test('is the physics land by the road, and only ever falls below it', () => {
    let fallen = 0;
    for (let i = 0; i < course.route.length; i += 3) {
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        for (const r of [10, 40, 79, 120]) {
          const x = course.route[i]![0] + dx! * r;
          const z = course.route[i]![1] + dz! * r;
          const y = landHeight(course, x, z);
          const drawn = land.drawn(x, z, y);
          // The road and the ground right beside it are as they are.
          if (frame.nearest(x, z).d <= 10) expect(Math.abs(drawn - y)).toBeLessThan(0.5);
          expect(drawn).toBeLessThanOrEqual(y + 1e-6);
          if (drawn < y - 10) fallen++;
        }
      }
    }
    // The view opens somewhere.
    expect(fallen).toBeGreaterThan(20);
  });

  test('leans the faces back where no road holds them', () => {
    let steep = 0;
    let was = 0;
    for (let i = 0; i < course.route.length; i += 2) {
      for (let r = 45; r < 75; r += 2) {
        for (const s of [-1, 1]) {
          const x = course.route[i]![0] + r * s;
          const z = course.route[i]![1];
          if (frame.nearest(x, z).d < 45) continue;
          const a = landHeight(course, x, z);
          const b = landHeight(course, x + 2 * s, z);
          if (b - a > 6) was++;
          if (land.drawn(x + 2 * s, z, b) - land.drawn(x, z, a) > 6) steep++;
        }
      }
    }
    expect(was).toBeGreaterThan(3);
    expect(steep).toBeLessThan(was / 2);
  });

  test('has no jump of the valley side from one metre to the next', () => {
    const [x0, z0] = course.route[Math.floor(course.route.length / 2)]!;
    for (let r = 70; r < 130; r++) {
      expect(Math.abs(land.side(x0 + r, z0) - land.side(x0 + r + 1, z0))).toBeLessThan(0.2);
    }
  });
});
