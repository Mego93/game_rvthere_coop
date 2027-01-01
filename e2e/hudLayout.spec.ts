import { expect, test, type Page } from '@playwright/test';
import { tutorialDone } from './tutorialDone';

// The iPhone's landscape insets; a browser has none, so the page's own --safe-* tokens stand in for them.
const INSETS = { left: 47, right: 47, bottom: 21 };

// The prompt's text and its hold bar are measured as two boxes; the prompt itself wraps both.
const SHARED = ['hud-minimap', 'hud-place', 'hud-team', 'hud-feed', 'hud-cash', 'hud-health', 'hud-combat', 'hud-emblem', 'hud-prompt-text', 'hud-prompt-hold', 'hud-downed', 'chat-toasts'];
// The bottom right of the middle: the rounds on foot, the speed, fuel and condition in the vehicle.
const FOOT = [...SHARED, 'hud-ammo'];
const DRIVE = [...SHARED, 'hud-dashboard', 'hud-vehicle'];
const onDesktop = (ids: string[]) => [...ids, 'hud-slots'];
const onPhone = (ids: string[]) => [...ids, 'touch-menu', 'touch-chat', 'touch-emote', 'touch-view', 'touch-actions', 'touch-slots'];

interface Box { id: string; x: number; y: number; w: number; h: number }

const sizes = [
  { name: '667x375', width: 667, height: 375, touch: true },
  { name: '844x390', width: 844, height: 390, touch: true },
  { name: '1280x720', width: 1280, height: 720, touch: false },
  { name: '1920x1080', width: 1920, height: 1080, touch: false },
];

async function measure(page: Page, ids: string[]): Promise<Box[]> {
  return page.evaluate((list) => {
    return list.map((id) => {
      const node = document.getElementById(id);
      const rect = node?.getBoundingClientRect();
      const shown = !!node && !!rect && rect.width > 0 && rect.height > 0 && getComputedStyle(node).display !== 'none';
      return { id, x: rect?.x ?? 0, y: rect?.y ?? 0, w: shown ? rect!.width : 0, h: shown ? rect!.height : 0 };
    });
  }, ids);
}

const overlaps = (a: Box, b: Box) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;

// Every box is shown, inside the safe area, and clear of every other one.
function fits(boxes: Box[], size: { width: number; height: number }, inset: { left: number; right: number; bottom: number }): void {
  for (const box of boxes) {
    expect(box.w, `${box.id} is shown`).toBeGreaterThan(0);
    expect(box.x, `${box.id} inside the left inset`).toBeGreaterThanOrEqual(inset.left - 0.5);
    expect(box.x + box.w, `${box.id} inside the right inset`).toBeLessThanOrEqual(size.width - inset.right + 0.5);
    expect(box.y, `${box.id} below the top`).toBeGreaterThanOrEqual(0);
    expect(box.y + box.h, `${box.id} above the bottom inset`).toBeLessThanOrEqual(size.height - inset.bottom + 0.5);
  }
  const clashes: string[] = [];
  boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => overlaps(a, b) && clashes.push(`${a.id} x ${b.id}`)));
  expect(clashes).toEqual([]);
}

test.describe('HUD layout (V8)', () => {
  for (const size of sizes) {
    for (const mode of ['hudtest', 'hudtest=drive']) {
      test(`${size.name} ${mode}: no two HUD boxes overlap`, async ({ browser }, info) => {
        test.skip(info.project.name !== 'desktop', 'sizes and touch are set here, once');
        const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, storageState: tutorialDone('http://localhost:3100') });
        const page = await context.newPage();
        await page.goto(`/?${mode}`);
        if (size.touch) await page.addStyleTag({ content: `:root { --safe-left: ${INSETS.left}px; --safe-right: ${INSETS.right}px; --safe-bottom: ${INSETS.bottom}px; }` });
        await expect(page.locator('#hud-minimap')).toBeVisible();
        await expect(page.locator('#chat-toasts .chat-toast')).toHaveCount(3);
        if (size.touch) await expect(page.locator('#touch-ui')).toBeVisible();
        const list = mode === 'hudtest' ? FOOT : DRIVE;
        const ids = size.touch ? onPhone(list) : onDesktop(list);
        const boxes = await measure(page, ids);
        const inset = size.touch ? INSETS : { left: 0, right: 0, bottom: 0 };
        fits(boxes, size, inset);
        // The chat: bottom left, over the block with the money, the health and the chips.
        const chat = (await measure(page, ['chat-toasts']))[0]!;
        expect(chat.x).toBeLessThan(inset.left + size.width * 0.05);
        expect(chat.y + chat.h).toBeGreaterThan(size.height / 2);
        const under = (await measure(page, ['hud-cash', 'hud-health', 'hud-combat'])).filter((box) => box.h > 0 && box.x < chat.x + chat.w);
        const gap = Math.min(...under.map((box) => box.y)) - (chat.y + chat.h);
        expect(gap, 'directly above the block').toBeGreaterThanOrEqual(-0.5);
        expect(gap, 'directly above the block').toBeLessThanOrEqual(16);
        // The prompt and the toast share the message bar: a prompt wins.
        await expect(page.locator('#hud-seat-toast')).toBeHidden();

        const by = (id: string) => boxes.find((box) => box.id === id)!;
        // The radar in the top left corner, the faces in the middle of the top, the feed on the right or, on a phone, beside the radar.
        expect(by('hud-minimap').x).toBeLessThan(size.width * 0.15);
        expect(by('hud-minimap').y).toBeLessThan(40);
        expect(Math.abs(by('hud-team').x + by('hud-team').w / 2 - size.width / 2)).toBeLessThanOrEqual(1);
        expect(by('hud-place').y).toBeGreaterThanOrEqual(by('hud-minimap').y + by('hud-minimap').h - 0.5);
        expect(Math.abs(by('hud-emblem').x + by('hud-emblem').w / 2 - size.width / 2)).toBeLessThanOrEqual(1);
        expect(by('hud-health').x + by('hud-health').w).toBeLessThan(size.width / 2);
        expect(await page.locator('#hud-team .face:visible').count()).toBe(6);
        if (size.touch) {
          expect(by('hud-minimap').w).toBe(96);
          expect(await page.locator('#hud-feed .line:visible').count()).toBeLessThanOrEqual(2);
          expect(await page.locator('#hud-team .name:visible').count()).toBe(1);
          expect(by('hud-team').h, 'the faces are a touch target').toBeGreaterThanOrEqual(44);
          const faces = page.locator('#hud-team');
          await expect(faces).toHaveAttribute('role', 'button');
          await expect(faces).toHaveAttribute('aria-label', 'Scoreboard');
          await expect(faces).toHaveAttribute('aria-expanded', 'false');
          // Three chat toasts fit their box without clipping, and every touch slot is a real target.
          expect(await page.evaluate(() => { const box = document.getElementById('chat-toasts')!; return box.scrollHeight <= box.clientHeight; })).toBe(true);
          const slotSizes = await page.evaluate(() => [...document.querySelectorAll('#touch-slots button')].map((b) => { const r = b.getBoundingClientRect(); return [r.width, r.height]; }));
          expect(slotSizes).toHaveLength(3);
          for (const [w, h] of slotSizes) {
            expect(w).toBeGreaterThanOrEqual(44);
            expect(h).toBeGreaterThanOrEqual(44);
          }
          for (const id of ['touch-menu', 'touch-chat', 'touch-emote', 'touch-view']) {
            expect(by(id).w).toBe(44);
            expect(by(id).h).toBe(44);
          }
          // Step 39: on foot the Fire button is a 56 px target at the bottom right of the action column, and Drive hides it.
          const fire = (await measure(page, ['touch-fire']))[0]!;
          if (mode === 'hudtest') {
            expect(fire.w).toBe(56);
            expect(fire.h).toBe(56);
            expect(fire.x).toBeGreaterThanOrEqual(by('touch-actions').x + 4);
            expect(fire.x + fire.w).toBeLessThanOrEqual(by('touch-actions').x + by('touch-actions').w + 0.5);
            expect(fire.y + fire.h).toBeGreaterThan(by('touch-actions').y + by('touch-actions').h - 12);
          } else expect(fire.w).toBe(0);
          // Smoke B13: the action column sits fully below the Menu button.
          expect(by('touch-actions').y).toBeGreaterThanOrEqual(by('touch-menu').y + by('touch-menu').h);
        } else {
          expect(await page.locator('#hud-feed .line:visible').count()).toBe(5);
          // The message bar stands above the bottom row and clear of the belt at the right edge.
          expect(by('hud-prompt-hold').y + by('hud-prompt-hold').h).toBeLessThan(by('hud-health').y);
          expect(by('hud-slots').x + by('hud-slots').w).toBeGreaterThan(size.width - 40);
          expect(by('hud-cash').x).toBeLessThan(40);
        }
        await context.close();
      });
    }

    test(`${size.name} hudtest=board: the scoreboard fits and overlaps nothing`, async ({ browser }, info) => {
      test.skip(info.project.name !== 'desktop', 'sizes and touch are set here, once');
      const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, storageState: tutorialDone('http://localhost:3100') });
      const page = await context.newPage();
      await page.goto('/?hudtest=board');
      if (size.touch) await page.addStyleTag({ content: `:root { --safe-left: ${INSETS.left}px; --safe-right: ${INSETS.right}px; --safe-bottom: ${INSETS.bottom}px; }` });
      await expect(page.locator('#scoreboard')).toBeVisible();
      await expect(page.locator('#scoreboard .row')).toHaveCount(7);
      const ids = ['scoreboard', 'hud-minimap', 'hud-team', 'hud-cash', 'hud-health', ...(size.touch ? ['touch-menu', 'touch-chat', 'touch-emote', 'touch-actions', 'touch-slots'] : ['hud-emblem', 'hud-slots', 'hud-feed'])];
      fits(await measure(page, ids), size, size.touch ? INSETS : { left: 0, right: 0, bottom: 0 });
      expect(await page.evaluate(() => { const board = document.getElementById('scoreboard')!; return board.scrollHeight <= board.clientHeight; })).toBe(true);
      // Chat lines and the view button make way.
      await expect(page.locator('#chat-toasts')).toBeHidden();
      if (size.touch) {
        // A tap on the faces closes it, another opens it.
        await page.locator('#hud-team').tap();
        await expect(page.locator('#scoreboard')).toBeHidden();
        await page.locator('#hud-team').tap();
        await expect(page.locator('#scoreboard')).toBeVisible();
      }
      await context.close();
    });
  }

  for (const size of sizes) {
    test(`${size.name} hudtest=chat: the open chat has its history over one input line, above the HUD block`, async ({ browser }, info) => {
      test.skip(info.project.name !== 'desktop', 'sizes and touch are set here, once');
      const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, storageState: tutorialDone('http://localhost:3100') });
      const page = await context.newPage();
      await page.goto('/?hudtest=chat');
      if (size.touch) await page.addStyleTag({ content: `:root { --safe-left: ${INSETS.left}px; --safe-right: ${INSETS.right}px; --safe-bottom: ${INSETS.bottom}px; }` });
      await expect(page.locator('#chat-panel .chat-line')).toHaveCount(3);
      await expect(page.locator('#chat-toasts')).toBeHidden();
      const inset = size.touch ? INSETS : { left: 0, right: 0, bottom: 0 };
      const [panel, lines, input, cash, health, radar] = await page.evaluate(() => ['#chat-panel', '#chat-panel .chat-lines', '#chat-panel input', '#hud-cash', '#hud-health', '#hud-minimap'].map((selector) => {
        const rect = document.querySelector(selector)!.getBoundingClientRect();
        return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height };
      }));
      expect(panel!.left).toBeGreaterThanOrEqual(inset.left - 0.5);
      expect(panel!.left).toBeLessThan(inset.left + size.width * 0.05);
      expect(input!.top).toBeGreaterThanOrEqual(lines!.bottom - 0.5);
      expect(panel!.bottom).toBeLessThanOrEqual(Math.min(cash!.top, health!.left < panel!.right ? health!.top : cash!.top) + 0.5);
      expect(panel!.top).toBeGreaterThanOrEqual(0);
      if (!size.touch) {
        expect(panel!.width).toBeLessThanOrEqual(420.5);
        expect(panel!.height).toBeLessThanOrEqual(size.height / 3 + 0.5);
        expect(panel!.top).toBeGreaterThanOrEqual(radar!.bottom);
      }
      await expect(page.locator('#chat-panel .chat-phrases button').first()).toBeVisible();
      await context.close();
    });
  }

  // Step 41 and 46: the story HUD beside the shooter HUD. At the villa the vehicle's numbers stay away; the clock, the money and the goals are the HUD's and its scoreboard's, so only the needs and, on a phone, three buttons are the story's.
  const BUTTONS = ['story-goals-btn', 'story-phone-btn', 'story-complain-btn'];
  const storyCases = [
    { name: '667x375 story (villa)', width: 667, height: 375, touch: true, mode: 'hudtest=story', ids: [...onPhone(FOOT), 'story-needs', ...BUTTONS] },
    { name: '844x390 story (villa)', width: 844, height: 390, touch: true, mode: 'hudtest=story', ids: [...onPhone(FOOT), 'story-needs', ...BUTTONS] },
    { name: '667x375 story (outing)', width: 667, height: 375, touch: true, mode: 'hudtest=storydrive', ids: [...onPhone(DRIVE), 'story-needs'] },
    { name: '1280x720 story (villa)', width: 1280, height: 720, touch: false, mode: 'hudtest=story', ids: [...onDesktop(FOOT), 'story-needs'] },
    { name: '1280x720 story (outing)', width: 1280, height: 720, touch: false, mode: 'hudtest=storydrive', ids: [...onDesktop(DRIVE), 'story-needs'] },
    { name: '1920x1080 story (outing)', width: 1920, height: 1080, touch: false, mode: 'hudtest=storydrive', ids: [...onDesktop(DRIVE), 'story-needs'] },
  ];
  for (const story of storyCases) {
    test(`${story.name}: the story HUD fits and overlaps nothing`, async ({ browser }, info) => {
      test.skip(info.project.name !== 'desktop', 'sizes and touch are set here, once');
      const context = await browser.newContext({ viewport: { width: story.width, height: story.height }, hasTouch: story.touch, storageState: tutorialDone('http://localhost:3100') });
      const page = await context.newPage();
      await page.goto(`/?${story.mode}`);
      if (story.touch) await page.addStyleTag({ content: `:root { --safe-left: ${INSETS.left}px; --safe-right: ${INSETS.right}px; --safe-bottom: ${INSETS.bottom}px; }` });
      await expect(page.locator('#story-needs')).toBeVisible();
      await expect(page.locator('#chat-toasts .chat-toast')).toHaveCount(3);
      const boxes = await measure(page, story.ids);
      fits(boxes, story, story.touch ? INSETS : { left: 0, right: 0, bottom: 0 });
      await expect(page.locator('#hud-sub')).toHaveText('Day 1 14:20');
      await expect(page.locator('#hud-cash')).toContainText('1,450 dh');
      if (story.touch && story.mode === 'hudtest=story') {
        for (const id of ['story-goals-btn', 'story-phone-btn', 'story-complain-btn']) {
          const box = boxes.find((entry) => entry.id === id)!;
          expect([box.w, box.h], id).toEqual([44, 44]);
        }
      }
      if (!story.touch) {
        // Above the money.
        const needs = boxes.find((entry) => entry.id === 'story-needs')!;
        const cash = boxes.find((entry) => entry.id === 'hud-cash')!;
        expect(needs.y + needs.h).toBeLessThanOrEqual(cash.y + 0.5);
      }
      await context.close();
    });
  }

  // Step 41b: the PrimeGolf HUD. The race gauges hide; the turn, the balls left, the meter (or, after a ball, the popup and the scoreboard) show with the touch buttons.
  const GOLF_TOUCH = ['touch-menu', 'touch-chat', 'touch-emote', 'touch-actions', 'chat-toasts'];
  const golfCases = [
    { name: '667x375 golf aiming', width: 667, height: 375, touch: true, mode: 'hudtest=golf', ids: [...GOLF_TOUCH, 'golf-turn', 'golf-balls', 'golf-meter'] },
    { name: '844x390 golf aiming', width: 844, height: 390, touch: true, mode: 'hudtest=golf', ids: [...GOLF_TOUCH, 'golf-turn', 'golf-balls', 'golf-meter'] },
    { name: '667x375 golf scoreboard', width: 667, height: 375, touch: true, mode: 'hudtest=golfboard', ids: [...GOLF_TOUCH, 'golf-turn', 'golf-balls', 'golf-pop', 'golf-board'] },
    { name: '1280x720 golf aiming', width: 1280, height: 720, touch: false, mode: 'hudtest=golf', ids: ['chat-toasts', 'golf-turn', 'golf-balls', 'golf-meter'] },
    { name: '1280x720 golf scoreboard', width: 1280, height: 720, touch: false, mode: 'hudtest=golfboard', ids: ['chat-toasts', 'golf-turn', 'golf-balls', 'golf-pop', 'golf-board'] },
    { name: '1920x1080 golf aiming', width: 1920, height: 1080, touch: false, mode: 'hudtest=golf', ids: ['chat-toasts', 'golf-turn', 'golf-balls', 'golf-meter'] },
  ];
  for (const golf of golfCases) {
    test(`${golf.name}: the golf HUD fits, overlaps nothing and hides the race gauges`, async ({ browser }, info) => {
      test.skip(info.project.name !== 'desktop', 'sizes and touch are set here, once');
      const context = await browser.newContext({ viewport: { width: golf.width, height: golf.height }, hasTouch: golf.touch, storageState: tutorialDone('http://localhost:3100') });
      const page = await context.newPage();
      await page.goto(`/?${golf.mode}`);
      if (golf.touch) await page.addStyleTag({ content: `:root { --safe-left: ${INSETS.left}px; --safe-right: ${INSETS.right}px; --safe-bottom: ${INSETS.bottom}px; }` });
      await expect(page.locator('#golf-turn')).toBeVisible();
      await expect(page.locator('#chat-toasts .chat-toast')).toHaveCount(3);
      fits(await measure(page, golf.ids), golf, golf.touch ? INSETS : { left: 0, right: 0, bottom: 0 });
      // The race gauges are gone.
      const gone = await measure(page, ['hud-minimap', 'hud-team', 'hud-feed', 'hud-cash', 'hud-vehicle', 'hud-health', 'hud-dashboard', 'hud-ammo', 'hud-emblem', 'hud-slots', 'hud-prompt-text']);
      for (const box of gone) expect(box.w, `${box.id} is hidden`).toBe(0);
      if (golf.mode === 'hudtest=golf') {
        await expect(page.locator('#golf-turn')).toHaveText('Your turn!');
        await expect(page.locator('#golf-balls')).toHaveText('Balls left: 4');
        const meter = (await measure(page, ['golf-power', 'golf-curve']));
        for (const box of meter) expect(box.w, `${box.id} has width`).toBeGreaterThan(40);
        if (golf.touch) {
          await expect(page.locator('#touch-fire')).toHaveText('Shoot');
          const fire = (await measure(page, ['touch-fire']))[0]!;
          expect([fire.w, fire.h]).toEqual([56, 56]);
        }
      } else {
        await expect(page.locator('#golf-turn')).toHaveText("Rafael's turn");
        await expect(page.locator('#golf-pop')).toHaveText('Blue ring +25');
        await expect(page.locator('#golf-board .line')).toHaveCount(5);
      }
      await context.close();
    });
  }

  // Step 41c and 46: the race clock and its target are the centre clock, between the faces.
  const RACE = DRIVE.filter((id) => id !== 'hud-team');
  const raceCases = [
    { name: '667x375 race', width: 667, height: 375, touch: true, ids: [...onPhone(RACE), 'race-timer', 'race-target'] },
    { name: '844x390 race', width: 844, height: 390, touch: true, ids: [...onPhone(RACE), 'race-timer', 'race-target'] },
    { name: '1280x720 race', width: 1280, height: 720, touch: false, ids: [...onDesktop(RACE), 'race-timer', 'race-target'] },
    { name: '1920x1080 race', width: 1920, height: 1080, touch: false, ids: [...onDesktop(RACE), 'race-timer', 'race-target'] },
  ];
  for (const race of raceCases) {
    test(`${race.name}: the race HUD fits, overlaps nothing and shows the timer and the target`, async ({ browser }, info) => {
      test.skip(info.project.name !== 'desktop', 'sizes and touch are set here, once');
      const context = await browser.newContext({ viewport: { width: race.width, height: race.height }, hasTouch: race.touch, storageState: tutorialDone('http://localhost:3100') });
      const page = await context.newPage();
      await page.goto('/?hudtest=race');
      if (race.touch) await page.addStyleTag({ content: `:root { --safe-left: ${INSETS.left}px; --safe-right: ${INSETS.right}px; --safe-bottom: ${INSETS.bottom}px; }` });
      await expect(page.locator('#race-timer')).toBeVisible();
      await expect(page.locator('#chat-toasts .chat-toast')).toHaveCount(3);
      await expect(page.locator('#race-timer')).toHaveText('1:23.4');
      await expect(page.locator('#race-target')).toHaveText('Gold under 2:40');
      fits(await measure(page, race.ids), race, race.touch ? INSETS : { left: 0, right: 0, bottom: 0 });
      // Between the third and the fourth face.
      const [timer, target] = await measure(page, ['race-timer', 'race-target']);
      const faces = await page.locator('#hud-team .side').evaluateAll((sides) => sides.map((side) => { const r = side.getBoundingClientRect(); return { left: r.left, right: r.right }; }));
      for (const box of [timer!, target!]) {
        expect(box.x, `${box.id} right of the left faces`).toBeGreaterThanOrEqual(faces[0]!.right - 0.5);
        expect(box.x + box.w, `${box.id} left of the right faces`).toBeLessThanOrEqual(faces[1]!.left + 0.5);
      }
      await context.close();
    });
  }

  for (const size of [{ name: '667x375', width: 667, height: 375, touch: true }, { name: '1280x720', width: 1280, height: 720, touch: false }]) {
    test(`${size.name}: the race result panel fits and shows the time, the medal and the happiness`, async ({ browser }, info) => {
      test.skip(info.project.name !== 'desktop', 'sizes and touch are set here, once');
      const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, storageState: tutorialDone('http://localhost:3100') });
      const page = await context.newPage();
      await page.goto('/?hudtest=raceresult');
      if (size.touch) await page.addStyleTag({ content: `:root { --safe-left: ${INSETS.left}px; --safe-right: ${INSETS.right}px; --safe-bottom: ${INSETS.bottom}px; }` });
      await expect(page.locator('#race-results')).toBeVisible();
      const box = (await page.locator('#race-results').boundingBox())!;
      const inset = size.touch ? INSETS : { left: 0, right: 0, bottom: 0 };
      expect(box.x).toBeGreaterThanOrEqual(inset.left - 0.5);
      expect(box.x + box.width).toBeLessThanOrEqual(size.width - inset.right + 0.5);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(size.height - inset.bottom + 0.5);
      await expect(page.locator('#race-results')).toContainText('Your time');
      await expect(page.locator('#race-results')).toContainText('Gold');
      await expect(page.locator('#race-results')).toContainText('Happiness +10');
      await expect(page.locator('#race-results-close')).toBeVisible();
      await context.close();
    });
  }

  for (const size of [{ name: '667x375', width: 667, height: 375, touch: true }, { name: '1280x720', width: 1280, height: 720, touch: false }]) {
    test(`${size.name}: the golf results fit and show the best, the worst and the team bonus`, async ({ browser }, info) => {
      test.skip(info.project.name !== 'desktop', 'sizes and touch are set here, once');
      const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, storageState: tutorialDone('http://localhost:3100') });
      const page = await context.newPage();
      await page.goto('/?hudtest=golfresults');
      if (size.touch) await page.addStyleTag({ content: `:root { --safe-left: ${INSETS.left}px; --safe-right: ${INSETS.right}px; --safe-bottom: ${INSETS.bottom}px; }` });
      await expect(page.locator('#golf-results')).toBeVisible();
      const box = (await page.locator('#golf-results').boundingBox())!;
      const inset = size.touch ? INSETS : { left: 0, right: 0, bottom: 0 };
      expect(box.x).toBeGreaterThanOrEqual(inset.left - 0.5);
      expect(box.x + box.width).toBeLessThanOrEqual(size.width - inset.right + 0.5);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(size.height - inset.bottom + 0.5);
      expect(await page.evaluate(() => { const panel = document.getElementById('golf-results')!; return panel.scrollHeight <= panel.clientHeight; })).toBe(true);
      await expect(page.locator('#golf-results .row')).toHaveCount(4);
      await expect(page.locator('#golf-results')).toContainText('Best: Alexander');
      await expect(page.locator('#golf-results')).toContainText('pays coffee for everyone');
      await expect(page.locator('#golf-results')).toContainText('Team bonus');
      await expect(page.locator('#golf-results-close')).toBeVisible();
      await context.close();
    });
  }

  test('the results actions are visible without scrolling at 667x375', async ({ browser }, info) => {
    test.skip(info.project.name !== 'desktop', 'sizes and touch are set here, once');
    const context = await browser.newContext({ viewport: { width: 667, height: 375 }, hasTouch: true, storageState: tutorialDone('http://localhost:3100') });
    const page = await context.newPage();
    await page.goto('/?hudtest=results');
    await page.addStyleTag({ content: `:root { --safe-left: ${INSETS.left}px; --safe-right: ${INSETS.right}px; --safe-bottom: ${INSETS.bottom}px; }` });
    await expect(page.locator('#results-lobby')).toBeVisible();
    const box = (await page.locator('#results-lobby').boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(375 - INSETS.bottom + 0.5);
    expect(await page.evaluate(() => { const r = document.getElementById('results')!; return r.scrollHeight <= r.clientHeight; })).toBe(true);
    await context.close();
  });
});
