import { expect, test } from '@playwright/test';
import { arriveAt, reconnects, standAt, startStory, takeGate } from './drive';
import { audit, press, type Phone } from './phone';

const SETTLE = 4000;
const calm = async (phone: Phone) => {
  await phone.page.waitForTimeout(SETTLE);
  expect(await reconnects(phone), 'Reconnecting was shown').toBe(0);
  expect(phone.errors).toEqual([]);
};

// Each row: a day, its clock, what is done, and the place the villa's gate leads to then.
const DRIVES = [
  { title: 'Sunday: PrimeGolf', day: 1, clock: 200, done: ['arrive', 'driveHome', 'tajine'], to: 'primegolf' },
  { title: 'Monday: the buggy race', day: 2, clock: 0, done: [], to: 'agafay' },
  { title: 'Monday: the souk', day: 2, clock: 200, done: ['buggy', 'lunch'], to: 'souk' },
  { title: 'Tuesday: the quarter', day: 3, clock: 450, done: ['workout', 'pool'], to: 'quarter' },
  { title: 'Tuesday: the dinner', day: 3, clock: 450, done: ['workout', 'pool', 'restaurant'], to: 'palais' },
  { title: 'Tuesday: the casino', day: 3, clock: 450, done: ['workout', 'pool', 'restaurant', 'dinner'], to: 'casino' },
];
for (const { title, day, clock, done, to } of DRIVES) {
  test(`${title} opens from the gate by touch, without "Reconnecting"`, async ({ browser }) => {
    const phone = await startStory(browser, 'iphone14', day, clock, done);
    await takeGate(phone, to);
    await calm(phone);
    await phone.context.close();
  });
}

test('Sunday opens at the airport without "Reconnecting"', async ({ browser }) => {
  const phone = await startStory(browser, 'iphone14', 1, 0, []);
  await arriveAt(phone, 'arrival');
  await calm(phone);
  await phone.context.close();
});

test('Tuesday: Act leaves the seat as soon as the quarter is on the screen', async ({ browser }) => {
  const phone = await startStory(browser, 'iphone14', 3, 450, ['workout', 'pool']);
  await takeGate(phone, 'quarter');
  await expect(phone.page.locator('#hud-prompt-text')).toContainText('leave the seat');
  await press(phone, '#touch-interact');
  await expect(phone.page.locator('#hud-prompt-text')).toContainText('board', { timeout: 5000 });
  await phone.context.close();
});

// The tests below hold faults this check found. Each fails today; when one passes, its test.fail line goes.
test('the casino table keeps its Hide button clear', async ({ browser }) => {
  const phone = await startStory(browser, 'iphone14', 3, 450, ['workout', 'pool', 'restaurant', 'dinner']);
  await takeGate(phone, 'casino');
  await phone.page.locator('#night-hide').waitFor();
  test.fail(true, 'Chat lies over Hide');
  expect((await audit(phone)).filter((f) => f.kind === 'covered' && f.what.startsWith('#night-hide'))).toEqual([]);
});

test('the gate prompt names the button on the screen, not a key', async ({ browser }) => {
  const phone = await startStory(browser, 'iphone14', 3, 450, ['workout', 'pool']);
  await standAt(phone, 'gate');
  const prompt = phone.page.locator('#hud-prompt-text');
  await phone.page.getByText('Find the restaurant').first().waitFor();
  test.fail(true, 'touchWording has no rule for F');
  expect(await prompt.innerText()).not.toContain('F:');
});
