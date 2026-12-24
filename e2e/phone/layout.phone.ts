import { expect, test } from '@playwright/test';
import { audit, createRoom, openPhone, PHONES, type Finding, type PhoneName } from './phone';

const NAMES = Object.keys(PHONES) as PhoneName[];
const list = (found: Finding[]) => found.map((f) => `${f.kind}: ${f.what} (${f.detail})`);
const lost = (found: Finding[]) => list(found.filter((f) => f.kind === 'off-screen' || f.kind === 'covered'));

for (const name of NAMES) {
  test(`${name}: the lobby keeps every button on the screen or within a scroll`, async ({ browser }) => {
    const phone = await openPhone(browser, name);
    await createRoom(phone.page);
    expect(lost(await audit(phone))).toEqual([]);
    expect(phone.errors).toEqual([]);
    await phone.context.close();
  });
}

test('upright in a run, the phone asks to be turned', async ({ browser }) => {
  const phone = await openPhone(browser, 'iphone14', { portrait: true });
  await createRoom(phone.page);
  await phone.page.locator('#lobby-start').tap();
  await expect(phone.page.locator('#rotate-prompt')).toBeVisible({ timeout: 60_000 });
  await phone.context.close();
});

// The tests below hold the faults this check found. Each fails today; when one passes, its fault is fixed and its test.fail line goes.
test('iphone14: the lobby shows Start without scrolling', async ({ browser }) => {
  const phone = await openPhone(browser, 'iphone14');
  await createRoom(phone.page);
  test.fail(true, 'Start is about four screens down');
  await expect(phone.page.locator('#lobby-start')).toBeInViewport({ timeout: 2000 });
});

test('iphone14: the full set of action buttons stays clear of Emote and Menu', async ({ browser }) => {
  const phone = await openPhone(browser, 'iphone14');
  await phone.page.goto('/?hudtest');
  await phone.page.locator('#touch-sprint').waitFor();
  test.fail(true, 'four rows of buttons do not fit 340 px');
  expect(list((await audit(phone)).filter((f) => f.kind === 'covered' && f.what.startsWith('#touch-')))).toEqual([]);
});
