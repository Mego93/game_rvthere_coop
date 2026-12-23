import { describe, expect, it } from 'vitest';
import { createDust, DUST_FROM_SPEED } from './dustPuffs';

const alphas = (dust: ReturnType<typeof createDust>) => {
  const colour = dust.points.geometry.getAttribute('color');
  return Array.from({ length: colour.count }, (_, i) => colour.getW(i));
};

describe('dust behind the rear wheels', () => {
  const wheels = [{ x: -1, y: 0.1, z: 0 }, { x: 1, y: 0.1, z: 0 }];

  it('rises only while driving fast enough, and fades away afterwards', () => {
    const dust = createDust();
    for (let i = 0; i < 30; i++) dust.update(1 / 60, wheels, DUST_FROM_SPEED - 1);
    expect(dust.points.visible).toBe(false);
    for (let i = 0; i < 60; i++) dust.update(1 / 60, wheels, 15);
    expect(dust.points.visible).toBe(true);
    expect(alphas(dust).filter((a) => a > 0).length).toBeGreaterThan(10);
    for (let i = 0; i < 180; i++) dust.update(1 / 60, wheels, 0);
    expect(dust.points.visible).toBe(false);
    dust.dispose();
  });
});
