import { expect, it } from 'vitest';
import type { DecorPlacement } from './decorScatter';
import { createFlags, flagSpots } from './flags';

const tyre = (x: number): DecorPlacement => ({ model: 'decor.tyres', x, y: 0, z: 0, yaw: 0, scale: 1 });

it('gives each stack of tyres one flag, drawn as one mesh', () => {
  const list = [tyre(0), tyre(1.3), tyre(2.6), tyre(200)];
  expect(flagSpots(list)).toHaveLength(2);
  expect(createFlags(list).group.children).toHaveLength(1);
  expect(createFlags([]).group.children).toHaveLength(0);
});
