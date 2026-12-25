import { expect, type Browser } from '@playwright/test';
import { createRoom, openPhone, press, seedWeek, world, type Phone, type PhoneName } from './phone';

export async function startRun(phone: Phone): Promise<void> {
  await phone.page.locator('#lobby-start').tap();
  await phone.page.waitForFunction(() => /tick\s+[1-9]/.test(document.getElementById('overlay')?.textContent ?? ''), null, { timeout: 60_000 });
}

export async function startRace(browser: Browser, name: PhoneName, course: string): Promise<Phone> {
  const phone = await openPhone(browser, name);
  await createRoom(phone.page);
  await phone.page.locator('#lobby-course').selectOption(course);
  await expect(phone.page.locator('#lobby-course')).toHaveValue(course);
  await startRun(phone);
  return phone;
}

export async function startStory(browser: Browser, name: PhoneName, day: number, clock: number, done: string[]): Promise<Phone> {
  const phone = await openPhone(browser, name);
  await createRoom(phone.page);
  await seedWeek(phone.page, day, clock, done);
  await phone.page.locator('#lobby-mode').selectOption('story');
  await expect(phone.page.locator('#lobby-reset-week')).toBeVisible();
  await watchReconnect(phone);
  await startRun(phone);
  return phone;
}

async function watchReconnect({ page }: Phone): Promise<void> {
  await page.evaluate(() => {
    const cover = document.getElementById('reconnect')!;
    const seen = window as never as { __reconnects: number };
    seen.__reconnects = 0;
    new MutationObserver(() => {
      if (!cover.hidden) seen.__reconnects += 1;
    }).observe(cover, { attributes: true, attributeFilter: ['hidden'] });
  });
}
export const reconnects = ({ page }: Phone) => page.evaluate(() => (window as never as { __reconnects: number }).__reconnects);

export async function standAt({ page }: Phone, kind: string, index = 0): Promise<void> {
  const { spots } = await world(page);
  const { pos } = spots.filter((spot: { kind: string }) => spot.kind === kind)[index];
  await world(page, { move: { x: pos.x, y: pos.y + 0.05, z: pos.z } });
}

export async function arriveAt({ page }: Phone, course: string): Promise<void> {
  await expect.poll(async () => (await world(page).catch(() => null))?.course, { timeout: 40_000 }).toBe(course);
}

export async function takeGate(phone: Phone, course: string): Promise<void> {
  // On software GL the first frames after a load are slow and a press in them can be lost.
  await phone.page.waitForTimeout(2500);
  await standAt(phone, 'gate');
  await expect(phone.page.locator('#touch-use')).toBeVisible();
  await phone.page.waitForTimeout(900);
  await press(phone, '#touch-use');
  await arriveAt(phone, course);
}
