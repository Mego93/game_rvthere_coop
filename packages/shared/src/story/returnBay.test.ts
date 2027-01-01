import { expect, test } from 'vitest';
import { getCourse } from '../courses';
import { rotate, vec3 } from '../math';
import { BAY_FRONT, inBay, returnBay, withBayFront } from './returnBay';

test('the terminal front stands beyond the bay, unseen, and the race’s road is left as it was', () => {
  const road = getCourse('airport-road');
  const walls = road.walls.length;
  const shut = withBayFront(road);
  expect(road.walls).toHaveLength(walls);
  expect(shut.walls).toHaveLength(walls + 1);
  const front = shut.walls[walls]!;
  expect(front.unseen).toBe(true);
  expect(front.halfExtents.x).toBeGreaterThanOrEqual(15);
  const { center, rot } = road.finish;
  const ahead = rotate(rot, vec3(0, 0, -1));
  const beyond = (front.center.x - center.x) * ahead.x + (front.center.z - center.z) * ahead.z;
  expect(beyond - front.halfExtents.z).toBeCloseTo(BAY_FRONT - 0.15);
  expect(inBay(front.center, returnBay(road))).toBe(false);
});
