import { describe, expect, test } from 'vitest';
import { bakeRoomLight, lightAt } from './palaisLight';

const bounds = { x0: -4, x1: 4, z0: -4, z1: 4, y0: -0.5, y1: 3 };
const lamp = { at: { x: -2, y: 1.5, z: 0 }, colour: 0xff0000, radius: 6, strength: 2 };
const wall = { x0: -0.4, x1: 0.4, z0: -5, z1: 5, y0: -1, y1: 5 };
const dark = () => [0, 0, 0] as const;

describe('the baked light of a room', () => {
  test('L1: brighter near a lamp than far from it, in its colour', () => {
    const light = bakeRoomLight({ bounds, cell: 0.4, lamps: [lamp], walls: [], ambient: dark });
    const near = lightAt(light, -1.5, 1.5, 0);
    const far = lightAt(light, 3, 1.5, 0);
    expect(near[0]).toBeGreaterThan(far[0] * 3);
    expect(far[0]).toBeGreaterThan(0);
    expect(near[1]).toBeLessThan(0.01);
  });

  test('L2: a wall keeps the light on its own side', () => {
    const light = bakeRoomLight({ bounds, cell: 0.4, lamps: [lamp], walls: [wall], ambient: dark });
    expect(lightAt(light, 1.5, 1.5, 0)[0]).toBeLessThan(0.002);
    expect(lightAt(light, -1, 1.5, 0)[0]).toBeGreaterThan(0.1);
  });

  test('L3: a wall is as bright as the room before it', () => {
    const light = bakeRoomLight({ bounds, cell: 0.4, lamps: [lamp], walls: [wall], ambient: dark });
    expect(lightAt(light, -0.42, 1.5, 0)[0]).toBeGreaterThan(lightAt(light, -0.9, 1.5, 0)[0] * 0.4);
  });

  test('L4: without lamps only the ambient is left', () => {
    const light = bakeRoomLight({ bounds, cell: 0.8, lamps: [], walls: [], ambient: () => [0.1, 0.2, 0.3] });
    const [r, g, b] = lightAt(light, 0, 1, 0);
    expect(r).toBeCloseTo(0.1, 1);
    expect(g).toBeCloseTo(0.2, 1);
    expect(b).toBeCloseTo(0.3, 1);
  });
});
