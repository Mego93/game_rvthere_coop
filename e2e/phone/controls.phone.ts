import { expect, test } from '@playwright/test';
import { startRace } from './drive';
import { press, world, type Phone } from './phone';

const seat = async ({ page }: Phone) => (await world(page)).me.seat;
const pos = async ({ page }: Phone) => (await world(page)).me.pos;
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

async function push(phone: Phone, x: number, y: number, ms: number): Promise<number> {
  const from = await pos(phone);
  await phone.fingers.start(1, x, y);
  await phone.fingers.move(1, x, y - 55);
  await phone.page.waitForTimeout(ms);
  const to = await pos(phone);
  await phone.fingers.end(1);
  return apart(from, to);
}

test('a race answers real touches: walk, sprint, board, drive, brake, leave the seat', async ({ browser }) => {
  const phone = await startRace(browser, 'iphone14', 'desert');
  await phone.page.waitForTimeout(3000);
  if (await seat(phone)) {
    await press(phone, '#touch-interact');
    await expect.poll(() => seat(phone)).toBeNull();
  }
  expect(await push(phone, 110, 240, 1200)).toBeGreaterThan(1);
  await press(phone, '#touch-sprint');
  await expect(phone.page.locator('#touch-sprint')).toHaveAttribute('aria-pressed', 'true');
  const { vehicle } = await world(phone.page);
  await world(phone.page, { move: { x: vehicle.pos.x + 1.8, y: vehicle.pos.y + 0.2, z: vehicle.pos.z } });
  await expect(phone.page.locator('#hud-prompt-text')).toContainText('board');
  await press(phone, '#touch-interact');
  await expect.poll(() => seat(phone)).not.toBeNull();
  if ((await seat(phone)) === 'driver') {
    await push(phone, 110, 240, 2500);
    const speed = async () => {
      const { linvel } = (await world(phone.page)).vehicle;
      return Math.hypot(linvel.x, linvel.z);
    };
    expect(await speed()).toBeGreaterThan(2);
    await press(phone, '#touch-jump', 2500);
    expect(await speed()).toBeLessThan(1);
  }
  await press(phone, '#touch-interact');
  await expect.poll(() => seat(phone)).toBeNull();
  expect(phone.errors).toEqual([]);
  await phone.context.close();
});

// The eye stood where the left thumb rests; it is out of the stick's half now.
test('a thumb that lands where the eye button was still moves the player', async ({ browser }) => {
  const phone = await startRace(browser, 'iphone14', 'desert');
  await phone.page.waitForTimeout(3000);
  const eye = (await phone.page.locator('#touch-view').boundingBox())!;
  expect(eye.x).toBeGreaterThan(phone.size.width / 2);
  expect(await push(phone, phone.insets.left + 142, 244, 1200)).toBeGreaterThan(0.5);
});
