import { expect, test } from '@playwright/test';
import { standAt, startStory, takeGate } from './drive';
import { audit, createRoom, openPhone, press, type Finding, type Phone, type PhoneName } from './phone';

const SHORT: PhoneName[] = ['iphone14', 'se'];

async function hud(phone: Phone, mode: string) {
  await phone.page.goto(`/?hudtest=${mode}`);
  await phone.page.locator('#touch-interact').waitFor({ state: 'attached' });
  await phone.page.waitForTimeout(800);
}
const box = async (phone: Phone, selector: string) => (await phone.page.locator(selector).boundingBox())!;
const small = (found: Finding[], what: RegExp) => found.filter((f) => (f.kind === 'small-text' || f.kind === 'small-target') && what.test(f.what)).map((f) => `${f.what} ${f.detail}`);
const covered = (found: Finding[], what: RegExp) => found.filter((f) => f.kind === 'covered' && what.test(f.what)).map((f) => `${f.what} ${f.detail}`);

for (const name of SHORT) {
  test(`${name}: Act, Use, Jump and Brake, and Fire keep their places whatever else is shown`, async ({ browser }) => {
    const phone = await openPhone(browser, name);
    await hud(phone, 'hud');
    const act = await box(phone, '#touch-interact');
    const jump = await box(phone, '#touch-jump');
    const fire = await box(phone, '#touch-fire');
    const use = await box(phone, '#touch-use');
    // In a seat: no Sprint, Use or Fire.
    await hud(phone, 'drive');
    expect(await box(phone, '#touch-interact')).toEqual(act);
    expect(await box(phone, '#touch-jump')).toEqual(jump);
    // Nothing shown but Act and Jump.
    await phone.page.evaluate(() => document.querySelectorAll<HTMLElement>('#touch-actions button').forEach((b) => (b.hidden = !['touch-interact', 'touch-jump'].includes(b.id))));
    expect(await box(phone, '#touch-interact')).toEqual(act);
    expect(await box(phone, '#touch-jump')).toEqual(jump);
    await phone.page.evaluate(() => document.querySelectorAll<HTMLElement>('#touch-actions button').forEach((b) => (b.hidden = !['touch-use', 'touch-fire'].includes(b.id))));
    expect(await box(phone, '#touch-use')).toEqual(use);
    expect(await box(phone, '#touch-fire')).toEqual(fire);
    await phone.context.close();
  });

  test(`${name}: every action button and the eye is clear, and the eye is out of the stick's half`, async ({ browser }) => {
    const phone = await openPhone(browser, name);
    for (const mode of ['hud', 'drive', 'story', 'storydrive']) {
      await hud(phone, mode);
      expect(covered(await audit(phone), /^#touch-/), mode).toEqual([]);
      const eye = await box(phone, '#touch-view');
      expect(eye.x, mode).toBeGreaterThan(phone.size.width / 2);
      const team = await box(phone, '#hud-team');
      expect(eye.x >= team.x + team.width || eye.y >= team.y + team.height, mode).toBe(true);
    }
    await phone.context.close();
  });

  test(`${name}: on a story drive the money does not run into the health`, async ({ browser }) => {
    const phone = await openPhone(browser, name);
    await hud(phone, 'storydrive');
    await expect(phone.page.locator('#hud-cash')).toContainText('$120');
    const cash = await box(phone, '#hud-cash');
    const health = await box(phone, '#hud-health');
    expect(cash.x + cash.width).toBeLessThanOrEqual(health.x);
    await phone.context.close();
  });

  test(`${name}: the home page shows Join, the lobby Start and the day summary Close without scrolling`, async ({ browser }) => {
    const phone = await openPhone(browser, name);
    await phone.page.goto('/');
    await expect(phone.page.locator('#home-join')).toBeInViewport({ ratio: 1, timeout: 3000 });
    await createRoom(phone.page);
    await expect(phone.page.locator('#lobby-start')).toBeInViewport({ ratio: 1, timeout: 3000 });
    await hud(phone, 'storysummary');
    const close = phone.page.locator('#story-summary > button:last-child');
    await expect(close).toBeInViewport({ ratio: 1, timeout: 3000 });
    expect((await box(phone, '#story-summary > button:last-child')).height).toBeGreaterThanOrEqual(44);
    await phone.context.close();
  });

  test(`${name}: nothing on the HUD, the scoreboard or a result is too small to read or to tap`, async ({ browser }) => {
    const phone = await openPhone(browser, name);
    for (const mode of ['hud', 'storydrive', 'board', 'race', 'raceresult', 'golfresults', 'storygoals', 'help']) {
      await hud(phone, mode);
      expect(small(await audit(phone), /hud-|scoreboard|race-|results-close|story-goals|controls-credits/), mode).toEqual([]);
    }
    await phone.context.close();
  });

  test(`${name}: the race result hides what is under it`, async ({ browser }) => {
    const phone = await openPhone(browser, name);
    await hud(phone, 'raceresult');
    const background = await phone.page.locator('#race-results').evaluate((node) => getComputedStyle(node).backgroundColor);
    // All but opaque.
    expect(Number(/rgba?\([^)]*?, ?([\d.]+)\)$/.exec(background.replace(/^rgb\(.*\)$/, 'rgba(0, 0, 0, 1)'))?.[1])).toBeGreaterThan(0.9);
    await expect(phone.page.locator('#hud-message')).toBeHidden();
    await phone.context.close();
  });

  test(`${name}: the casino table has 44 px cells and Hide, and nothing over them`, async ({ browser }) => {
    const phone = await startStory(browser, name, 3, 450, ['workout', 'pool', 'restaurant', 'dinner']);
    await takeGate(phone, 'casino');
    await phone.page.locator('#night-hide').waitFor();
    await phone.page.waitForTimeout(1000);
    const found = await audit(phone);
    expect(covered(found, /night-|touch-/)).toEqual([]);
    expect(small(found, /night-/)).toEqual([]);
    expect(found.filter((f) => f.kind === 'off-screen').map((f) => f.what)).toEqual([]);
    await press(phone, '#night-hide');
    await expect(phone.page.locator('#night-table')).toBeHidden();
    await phone.context.close();
  });

  test(`${name}: the gym's LIFT ring covers no button`, async ({ browser }) => {
    const phone = await startStory(browser, name, 3, 100, []);
    await phone.page.waitForTimeout(2500);
    await standAt(phone, 'gym');
    await expect(phone.page.locator('#beat-ring')).toBeVisible({ timeout: 20_000 });
    expect(covered(await audit(phone), /./)).toEqual([]);
    // The ring at its widest stands 0.35 of the button out on every side.
    const ring = await box(phone, '#beat-ring');
    const out = ring.width * 0.35;
    for (const id of ['#touch-emote', '#touch-chat', '#touch-menu', '#story-goals-btn', '#story-phone-btn']) {
      const other = await box(phone, id);
      const apart = ring.x - out >= other.x + other.width || ring.x + ring.width + out <= other.x || ring.y - out >= other.y + other.height || ring.y + ring.height + out <= other.y;
      expect(apart, id).toBe(true);
    }
    await phone.context.close();
  });
}

test('the menu says that it scrolls, and the help tells a phone what to touch', async ({ browser }) => {
  const phone = await openPhone(browser, 'iphone14');
  await createRoom(phone.page);
  await phone.page.locator('#lobby-start').tap();
  await phone.page.locator('#touch-menu').waitFor({ timeout: 60_000 });
  const menu = phone.page.locator('#run-menu');
  // A tap while the run is still loading in can be lost.
  await expect(async () => {
    if (!(await menu.isVisible())) await press(phone, '#touch-menu');
    await expect(menu).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 20_000 });
  await expect(menu).toHaveClass(/more/);
  await menu.evaluate((node) => node.scrollTo(0, node.scrollHeight));
  await expect(menu).not.toHaveClass(/more/);
  await phone.page.locator('#run-help').tap();
  const list = phone.page.locator('#controls-list');
  await expect(list).toContainText('Drag on the left half');
  await expect(list).not.toContainText('Space');
  await phone.context.close();
});

for (const name of ['iphone14', 'se'] as const) {
  test(`${name}: the storm's card with five friends at the glass stays off the gauges and the buttons`, async ({ browser }) => {
    const phone = await startStory(browser, name, 4, 450, ['breakfast', 'vibeTogether', 'riad', 'massage']);
    await takeGate(phone, 'storm-home');
    await expect(phone.page.locator('#storm-card')).toBeVisible({ timeout: 20_000 });
    // As a passenger would see it: one player cannot fill the car. The copy is left alone by the game.
    await phone.page.evaluate(() => {
      const card = document.getElementById('storm-card')!;
      const copy = card.cloneNode(true) as HTMLElement;
      card.replaceWith(copy);
      const [steam, bar, lines, hint] = copy.children as never as HTMLElement[];
      steam!.hidden = bar!.hidden = hint!.hidden = copy.hidden = false;
      steam!.textContent = 'Steam 80 %';
      lines!.innerHTML = ['Sounile is wiping', 'Chams is wiping', 'Badr is wiping', 'Alexander: arm tired', 'Huu: arm tired'].map((text) => `<div>${text}</div>`).join('');
      hint!.textContent = 'Rest your arm';
    });
    const card = await box(phone, '#storm-card');
    const gauges = await box(phone, '#hud-dashboard');
    expect(card.y + card.height).toBeLessThan(gauges.y);
    expect((await audit(phone)).filter((f) => /storm|touch/.test(f.what))).toEqual([]);
    await phone.context.close();
  });
}

for (const name of ['iphone14', 'se'] as const) {
  test(`${name}: the chat stands over the money and health, open or closed`, async ({ browser }) => {
    const phone = await openPhone(browser, name);
    await createRoom(phone.page);
    await phone.page.locator('#lobby-start').tap();
    await phone.page.locator('#touch-chat').waitFor({ timeout: 90_000 });
    const panel = phone.page.locator('#chat-panel');
    await expect(async () => {
      if (!(await panel.isVisible())) await press(phone, '#touch-chat');
      await expect(panel).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 30_000 });
    await expect(phone.page.locator('#hud-cash')).toBeVisible();
    await expect.poll(async () => (await box(phone, '#chat-panel')).y + (await box(phone, '#chat-panel')).height - (await box(phone, '#hud-cash')).y).toBeLessThanOrEqual(0);
    await panel.locator('input').fill('Left at the fork!');
    await phone.page.keyboard.press('Enter');
    await expect(phone.page.locator('#chat-toasts .chat-toast')).toHaveCount(1);
    const line = await box(phone, '#chat-toasts');
    expect(line.y + line.height).toBeLessThanOrEqual((await box(phone, '#hud-cash')).y);
    expect(line.x + line.width).toBeLessThan(phone.size.width / 2 - 100);
    await phone.context.close();
  });
}

test('the open chat keeps its newest line in view when it gets less room', async ({ browser }) => {
  const phone = await openPhone(browser, 'iphone14');
  await createRoom(phone.page);
  await phone.page.locator('#lobby-start').tap();
  await phone.page.locator('#touch-chat').waitFor({ timeout: 90_000 });
  const panel = phone.page.locator('#chat-panel');
  const open = () =>
    expect(async () => {
      if (!(await panel.isVisible())) await press(phone, '#touch-chat');
      await expect(panel).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 30_000 });
  for (const text of ['Left at the fork!', 'Watch the camel', 'On my way']) {
    await open();
    await panel.locator('input').fill(text);
    await phone.page.keyboard.press('Enter');
    await expect(panel).toBeHidden();
  }
  await open();
  const history = () => phone.page.evaluate(() => {
    const lines = document.querySelector('#chat-panel .chat-line')!.parentElement!;
    return { height: lines.clientHeight, below: lines.scrollHeight - lines.clientHeight - lines.scrollTop };
  });
  await expect.poll(async () => (await history()).below).toBeLessThanOrEqual(4);
  const before = (await history()).height;
  // What the space above a tall keyboard leaves.
  await panel.evaluate((node) => {
    node.style.maxHeight = '128px';
  });
  await expect.poll(async () => (await history()).height).toBeLessThan(before);
  await expect.poll(async () => (await history()).below).toBeLessThanOrEqual(4);
  await phone.context.close();
});
