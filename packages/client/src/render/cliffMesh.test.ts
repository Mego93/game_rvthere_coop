import { corridorOf, getCourse, routeFrame } from '@lodgy/shared';
import { describe, expect, test } from 'vitest';
import { createSculptor } from './cliffMesh';

const course = getCourse('mountain');
corridorOf(course);
const sculpt = createSculptor(course);
const frame = routeFrame(course);

describe("the mountain's sculpted faces", () => {
  test('splits no edge and moves no point of flat ground by the road', () => {
    const [x, z] = course.route[10]!;
    const y = frame.heightAt(frame.nearest(x, z)) - 1;
    const out = sculpt([x, y, z, x + 4, y, z, x, y, z + 4], [1, 1, 1, 1, 1, 1, 1, 1, 1], [0, 2, 1]);
    expect(out.indices).toEqual([0, 2, 1]);
    expect(Math.hypot(out.positions[0]! - x, out.positions[2]! - z)).toBeLessThan(0.01);
  });

  test('splits a tall face into short edges and leaves no crack between two triangles that share one', () => {
    const [x, z] = course.route[10]!;
    const out = sculpt([x, 0, z, x + 4, 20, z, x, 0, z + 4, x + 4, 20, z + 4], new Array(12).fill(1), [0, 2, 1, 1, 2, 3]);
    expect(out.indices.length).toBeGreaterThan(60);
    const uses = new Map<string, number>();
    for (let f = 0; f < out.indices.length; f += 3) {
      for (let k = 0; k < 3; k++) {
        const [a, b] = [out.indices[f + k]!, out.indices[f + ((k + 1) % 3)]!];
        const key = a < b ? `${a},${b}` : `${b},${a}`;
        uses.set(key, (uses.get(key) ?? 0) + 1);
      }
    }
    expect([...uses.values()].every((n) => n <= 2)).toBe(true);
    // Every edge used once is on the quad's own outline.
    for (const [key, n] of uses) {
      if (n !== 1) continue;
      const [a, b] = key.split(',').map(Number) as [number, number];
      const dy = Math.abs(out.positions[a * 3 + 1]! - out.positions[b * 3 + 1]!);
      expect(dy).toBeLessThan(8);
    }
  });
});
