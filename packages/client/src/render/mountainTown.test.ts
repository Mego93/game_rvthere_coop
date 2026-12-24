import { corridorOf, getCourse, routeFrame, TOWN_LENGTH } from '@lodgy/shared';
import { describe, expect, test } from 'vitest';
import { mountainTown } from './mountainTown';

const course = getCourse('mountain');
corridorOf(course);
const frame = routeFrame(course);
const town = mountainTown(course);
const count = (part: string) => town.filter((p) => p.model.startsWith(part)).length;

describe("the town at the mountain's foot", () => {
  test('is dense with buildings, vehicles, stalls, people and trees', () => {
    expect(count('decor.building') + count('decor.house') + count('decor.town.brick') + count('decor.adobe')).toBeGreaterThan(45);
    expect(count('decor.town.van') + count('decor.town.minibus') + count('decor.town.trike') + count('decor.town.pickup')).toBeGreaterThan(12);
    expect(count('decor.stall')).toBeGreaterThan(4);
    expect(count('decor.town.man')).toBeGreaterThan(14);
    expect(count('decor.palm') + count('decor.tree')).toBeGreaterThan(20);
  });

  test('stays by the first stretch, clear of the road and of every bend of it', () => {
    for (const p of town) {
      const near = frame.nearest(p.x, p.z);
      expect(near.d, p.model).toBeGreaterThanOrEqual(p.model === 'decor.town.man' || p.model === 'decor.town.woman' ? 6 : 7.5);
      expect(near.along).toBeLessThan(TOWN_LENGTH + 40);
    }
  });
});
