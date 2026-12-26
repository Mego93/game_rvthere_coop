import { VILLA_FLOOR, vec3, type Vec3 } from '@lodgy/shared';
import { expect, test } from 'vitest';
import { createDemoView } from './demoView';
import { SCREEN_AT } from './demoScreen';
import { SOFA_SEATS } from './villaLayout';

const floor = VILLA_FLOOR.house;
// The screen as it hangs when rolled down, and the chandelier over the table.
const SCREEN = { y0: floor + 0.99, y1: floor + 2.62 };
const CHANDELIER = { x: -8.5, z: -6.9, r: 0.47, y: 2.03 };

const aim = (from: Vec3, to: Vec3) => {
  const [x, y, z] = [to.x - from.x, to.y - from.y, to.z - from.z];
  return vec3(x / Math.hypot(x, y, z), y / Math.hypot(x, y, z), z / Math.hypot(x, y, z));
};

const hidden = (from: Vec3, to: Vec3) => {
  for (let i = 0; i <= 200; i++) {
    const t = i / 200;
    const [x, y, z] = [from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t, from.z + (to.z - from.z) * t];
    if (y > CHANDELIER.y && Math.hypot(x - CHANDELIER.x, z - CHANDELIER.z) < CHANDELIER.r) return true;
  }
  return false;
};

test('from every seat, in both views, one looks at the whole screen with nothing of the chandelier before it', () => {
  for (const seat of SOFA_SEATS)
    for (const first of [true, false]) {
      // Whatever one was looking at on sitting down.
      const { position, target } = createDemoView().update(seat, { yaw: 2.2, pitch: -0.4 }, first)!;
      const look = aim(position, target);
      const centre = aim(position, vec3(SCREEN_AT.x, (SCREEN.y0 + SCREEN.y1) / 2, SCREEN_AT.z));
      expect(look.x * centre.x + look.y * centre.y + look.z * centre.z).toBeGreaterThan(0.996);
      for (const x of [-1.4, 0, 1.4]) for (const y of [SCREEN.y0 + 0.1, SCREEN.y1 - 0.1]) expect(hidden(position, vec3(SCREEN_AT.x + x, y, SCREEN_AT.z))).toBe(false);
    }
});

test('the mouse still turns the view from the sofa, and standing up gives the camera back', () => {
  const view = createDemoView();
  const seat = SOFA_SEATS[2]!;
  const before = view.update(seat, { yaw: 1, pitch: 0 }, false)!;
  const turned = view.update(seat, { yaw: 1 + Math.PI / 2, pitch: 0 }, false)!;
  const [a, b] = [aim(before.position, before.target), aim(turned.position, turned.target)];
  expect(Math.abs(a.x * b.x + a.z * b.z)).toBeLessThan(0.1);
  expect(turned.position).toEqual(before.position);
  expect(view.update(null, { yaw: 1, pitch: 0 }, false)).toBeNull();
  // Sitting down again looks at the screen again.
  const again = view.update(seat, { yaw: -2, pitch: 0.3 }, false)!;
  expect(aim(again.position, again.target).z).toBeCloseTo(a.z, 5);
});
