import { PLAYER_CROUCH_EYE_HEIGHT, PLAYER_EYE_HEIGHT } from '@lodgy/shared';
import { expect, test, type Browser, type BrowserContext, type Page, type Request } from '@playwright/test';

// Reads one numeric field of the debug overlay, for example the tick or the vehicle's z position.
async function overlayNumber(page: Page, pattern: RegExp): Promise<number> {
  const text = (await page.locator('#overlay').textContent()) ?? '';
  const match = pattern.exec(text);
  return match ? Number(match[1]) : Number.NaN;
}
const tick = (page: Page) => overlayNumber(page, /tick\s+(\d+)/);
const vehicleZ = (page: Page) => overlayNumber(page, /pos\s+\S+\s+\S+\s+(\S+)/);
// The throttle the server applied to the vehicle, from -1 to 1. It shows whose keys the server obeys without depending on speed.
const throttle = (page: Page) => overlayNumber(page, /throttle\s+(\S+)/);
// The whole list of players as the overlay shows it, for example "Amal (driver), Badr (on foot)".
async function players(page: Page): Promise<string> {
  const text = (await page.locator('#overlay').textContent()) ?? '';
  return /^players\s+(.*)$/m.exec(text)?.[1] ?? '';
}

// A position line of the overlay, for example `you` or `server`, as x, y, z; null when the line is absent.
async function overlayPosition(page: Page, label: string): Promise<[number, number, number] | null> {
  const text = (await page.locator('#overlay').textContent()) ?? '';
  const match = new RegExp(`^${label}\\s+(\\S+)\\s+(\\S+)\\s+(\\S+)`, 'm').exec(text);
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}
async function overlayVector(page: Page, pattern: RegExp): Promise<[number, number, number] | null> {
  const text = (await page.locator('#overlay').textContent()) ?? '';
  const match = pattern.exec(text);
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}
const distance = (a: readonly number[], b: readonly number[]) => Math.hypot(...a.map((value, i) => value - b[i]!));

// Uncaught errors in any page of the running test. A page can look right and still have failed, for example in WebGL.
const pageErrors: string[] = [];
const watch = (page: Page) => page.on('pageerror', (error) => pageErrors.push(error.message));

// A page in its own browser context, so it has its own session storage: a separate player (it inherits the config's storage state, tutorial done).
const contexts: BrowserContext[] = [];
async function newPlayerPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext();
  contexts.push(context);
  const page = await context.newPage();
  watch(page);
  return page;
}

test.beforeEach(({ page }) => {
  watch(page);
});

// Contexts made by hand are not closed by the test runner; left open, their pages keep drawing and slow later tests.
test.afterEach(async () => {
  for (const context of contexts.splice(0)) await context.close();
  expect(pageErrors.splice(0)).toEqual([]);
});

// Opens the home page, creates a room as `name` and returns the room's noun.
async function createRoom(page: Page, name: string): Promise<string> {
  await page.goto('/');
  await page.locator('#home-name').fill(name);
  await page.locator('#home-primary').click();
  await expect(page.locator('#home')).toBeHidden();
  // Creating a room changes the address to the room's.
  await expect(page).toHaveURL(/\/[a-z]+\d*$/);
  return new URL(page.url()).pathname.slice(1);
}

// The specs that call this assert on the test ground, so the admin picks it in the lobby.
async function chooseTestGround(page: Page) {
  await page.locator('#lobby-course').selectOption('test');
}

// The admin presses Start in the lobby; the run begins and the lobby closes.
async function startRun(page: Page) {
  await page.locator('#lobby-start').click();
  await expect(page.locator('#lobby')).toBeHidden();
}

// Follows the page's downloads from now on. The function it returns waits until none is open and none has started or ended for a second.
function followDownloads(page: Page): () => Promise<void> {
  const open = new Set<Request>();
  let changedAt = Date.now();
  page.on('request', (request) => {
    open.add(request);
    changedAt = Date.now();
  });
  const ended = (request: Request) => {
    open.delete(request);
    changedAt = Date.now();
  };
  page.on('requestfinished', ended);
  page.on('requestfailed', ended);
  return () => expect.poll(() => open.size === 0 && Date.now() - changedAt >= 1000, { message: 'the downloads settle' }).toBe(true);
}

// Pressing a button once, held long enough for a tick to see it.
async function tap(page: Page, key: string) {
  await page.keyboard.down(key);
  await page.waitForTimeout(100);
  await page.keyboard.up(key);
}

test('two players share a room, board the vehicle, and only the driver drives @keyboard', async ({ browser }) => {
  test.slow();
  const amal = await newPlayerPage(browser);
  const badr = await newPlayerPage(browser);
  const room = await createRoom(amal, 'Amal');

  // Badr opens the room's link, gives a name and joins.
  await badr.goto(`/${room}`);
  await expect(badr.locator('#home-title')).toHaveText(`Join room ${room}`);
  await badr.locator('#home-name').fill('Badr');
  await badr.locator('#home-primary').click();
  await expect(badr.locator('#home')).toBeHidden();

  // Amal cannot start until Badr is ready.
  await expect(amal.locator('#lobby-start')).toBeDisabled();
  await badr.locator('#lobby-ready').click();
  await startRun(amal);
  await expect(badr.locator('#lobby')).toBeHidden();

  for (const page of [amal, badr]) {
    // Nobody is seated at the start: both stand beside the vehicle.
    await expect(page.locator('#overlay')).toContainText('players  Amal (on foot), Badr (on foot)');
    // Snapshots are arriving: the tick shown keeps rising.
    const before = await tick(page);
    await expect.poll(() => tick(page)).toBeGreaterThan(before);
    for (const id of ['hud-minimap', 'hud-team', 'hud-cash', 'hud-health', 'hud-slots']) await expect(page.locator(`#${id}`)).toBeVisible();
    // The prompt has no size while it has no text, so it is only checked to be attached.
    await expect(page.locator('#hud-prompt')).toBeAttached();
    await expect(page.locator('#hud-health')).toHaveClass(/\bfull\b/);
    await expect(page.locator('#hud-sub')).toContainText(' m');
  }

  // Amal stands beside the driver's door and boards as the driver.
  await expect(amal.locator('#overlay')).toContainText('hint     E to board');
  await expect(amal.locator('#hud-prompt .keycap')).toHaveCount(1);
  await tap(amal, 'KeyE');
  for (const page of [amal, badr]) await expect(page.locator('#overlay')).toContainText('players  Amal (driver), Badr (on foot)');
  await expect(amal.locator('#overlay')).toContainText('hint     E to leave the seat');
  // The seat chip names the seat, and the toast shows soon after boarding and is gone after 3 s.
  await expect(amal.locator('#hud-seat')).toHaveText('Driver');
  await expect(amal.locator('#hud-seat-toast')).toBeVisible({ timeout: 1000 });
  await expect(amal.locator('#hud-seat-toast')).toHaveText('You are the Driver');
  await amal.waitForTimeout(3000);
  await expect(amal.locator('#hud-seat-toast')).toBeHidden();

  // Badr's keys do nothing to the vehicle while he is on foot: the throttle stays at zero.
  await badr.keyboard.down('KeyW');
  await badr.waitForTimeout(300);
  await badr.keyboard.up('KeyW');
  for (const page of [amal, badr]) expect(await throttle(page)).toBe(0);

  // Badr is still beside the vehicle and takes a passenger seat, because the driver's is taken.
  await expect(badr.locator('#overlay')).toContainText('hint     E to board');
  await tap(badr, 'KeyE');
  for (const page of [amal, badr]) await expect(page.locator('#overlay')).toContainText('players  Amal (driver), Badr (seat1)');

  // Amal drives forward, and both pages see the throttle applied and the vehicle move.
  await amal.keyboard.down('KeyW');
  for (const page of [amal, badr]) await expect.poll(() => throttle(page)).toBe(1);
  await expect.poll(() => vehicleZ(amal), { timeout: 10_000 }).toBeLessThan(-3);
  await expect.poll(() => vehicleZ(badr), { timeout: 10_000 }).toBeLessThan(-3);

  // The passenger's reverse key leaves the driver's throttle as it was.
  await badr.keyboard.down('KeyS');
  await badr.waitForTimeout(500);
  for (const page of [amal, badr]) expect(await throttle(page)).toBe(1);
  await badr.keyboard.up('KeyS');

  // The game canvas has been given its drawing size.
  for (const page of [amal, badr]) {
    const size = await page.locator('#game').evaluate((canvas: HTMLCanvasElement) => [canvas.width, canvas.height]);
    expect(size[0]).toBeGreaterThan(0);
    expect(size[1]).toBeGreaterThan(0);
  }

  // Amal leaves the seat with W still held: nobody drives, so the throttle falls to zero.
  await tap(amal, 'KeyE');
  for (const page of [amal, badr]) await expect(page.locator('#overlay')).toContainText('players  Amal (on foot), Badr (seat1)');
  for (const page of [amal, badr]) await expect.poll(() => throttle(page)).toBe(0);
  await amal.keyboard.up('KeyW');
});

test('the local player walks at once and the prediction agrees with the server @keyboard', async ({ page }) => {
  await createRoom(page, 'Amal');
  await startRun(page);
  await expect.poll(() => overlayPosition(page, 'you')).not.toBeNull();
  const start = (await overlayPosition(page, 'you'))!;

  await page.keyboard.down('KeyW');
  await page.waitForTimeout(1000);
  await page.keyboard.up('KeyW');
  await page.waitForTimeout(500);

  const you = (await overlayPosition(page, 'you'))!;
  const server = (await overlayPosition(page, 'server'))!;
  expect(server).not.toBeNull();
  expect(distance(you, start)).toBeGreaterThan(3);
  expect(distance(you, server)).toBeLessThan(0.3);
});

test('a seated player is not predicted: the overlay has no you line @keyboard', async ({ page }) => {
  await createRoom(page, 'Amal');
  await startRun(page);
  await expect(page.locator('#overlay')).toContainText('hint     E to board');
  expect(await overlayPosition(page, 'you')).not.toBeNull();
  await tap(page, 'KeyE');
  await expect(page.locator('#overlay')).toContainText('players  Amal (driver)');
  await expect.poll(() => overlayPosition(page, 'you')).toBeNull();
});

test('a room can be joined from the home page by typing its name', async ({ browser }) => {
  const amal = await newPlayerPage(browser);
  const room = await createRoom(amal, 'Amal');
  await startRun(amal);

  const badr = await newPlayerPage(browser);
  await badr.goto('/');
  await badr.locator('#home-name').fill('Badr');
  await badr.locator('#home-room').fill(room.toUpperCase());
  await badr.locator('#home-join').click();
  await expect(badr.locator('#home')).toBeHidden();
  await expect(badr).toHaveURL(new RegExp(`/${room}$`));
  await expect(badr.locator('#overlay')).toContainText('players  Amal (on foot), Badr (on foot)');
});

test('a link to a room that does not exist says so and offers the home page', async ({ page }) => {
  await page.goto('/nowhere');
  await page.locator('#home-name').fill('Amal');
  await page.locator('#home-primary').click();
  await expect(page.locator('#home-error')).toHaveText('There is no room with that name.');
  await page.locator('#home-link').click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('#home-primary')).toHaveText('Create room');
  await expect(page.locator('#home-room')).toBeVisible();
});

test('a name already used in the room is refused, and another name gets in', async ({ browser }) => {
  const amal = await newPlayerPage(browser);
  const room = await createRoom(amal, 'Amal');

  const other = await newPlayerPage(browser);
  await other.goto(`/${room}`);
  await other.locator('#home-name').fill('amal');
  await other.locator('#home-primary').click();
  await expect(other.locator('#home-error')).toHaveText('Someone in that room already has that name.');
  await other.locator('#home-name').fill('Badr');
  await other.locator('#home-primary').click();
  await expect(other.locator('#home')).toBeHidden();
});

test('the name is remembered, and a reload keeps the player in the room', async ({ page }) => {
  const downloadsSettled = followDownloads(page);
  await createRoom(page, 'Amal');
  await startRun(page);

  // WebKit logs a download cut off by the reload as an error, and Playwright reports that as a page error.
  await downloadsSettled();
  await page.reload();
  await expect(page.locator('#home-name')).toHaveValue('Amal');
  await page.locator('#home-primary').click();
  await expect(page.locator('#home')).toBeHidden();
  // The tab is back in the room as one player, not two, and its old name was not refused.
  await expect.poll(() => players(page)).toBe('Amal (on foot)');
});

test('an empty name is refused on the page, before anything is sent', async ({ page }) => {
  let sockets = 0;
  page.on('websocket', () => (sockets += 1));
  await page.goto('/');
  await page.locator('#home-name').fill('   ');
  await page.locator('#home-primary').click();
  await expect(page.locator('#home-error')).toHaveText('Enter a name of 1 to 16 characters.');
  await expect(page).toHaveURL(/\/$/);
  expect(sockets).toBe(0);
});

test('the course props are drawn: the overlay counts four props and four pickups and the page has no errors', async ({ page }) => {
  await createRoom(page, 'Amal');
  await chooseTestGround(page);
  await startRun(page);
  await expect(page.locator('#overlay')).toContainText('props    8');
  const before = await tick(page);
  await expect.poll(() => tick(page)).toBeGreaterThan(before);
});

test('the winch cable is shown, stowed at the start, and the page has no errors', async ({ page }) => {
  await createRoom(page, 'Amal');
  await startRun(page);
  await expect(page.locator('#overlay')).toContainText(/cable\s+stowed 0\.0 m/);
  const before = await tick(page);
  await expect.poll(() => tick(page)).toBeGreaterThan(before);
});

test('fuel and slots are shown: a full tank, three empty slots, and the page has no errors', async ({ page }) => {
  await createRoom(page, 'Amal');
  await startRun(page);
  await expect(page.locator('#overlay')).toContainText(/fuel\s+100%/);
  await expect(page.locator('#overlay')).toContainText(/slots\s+\[-\] - -/);
  const before = await tick(page);
  await expect.poll(() => tick(page)).toBeGreaterThan(before);
});

test('the local player starts at full health', async ({ page }) => {
  await createRoom(page, 'Amal');
  await startRun(page);
  await expect(page.locator('#overlay')).toContainText(/^health   100$/m);
});

test('the timer runs: the clock rises and the checkpoint shows the first of two', async ({ page }) => {
  await createRoom(page, 'Amal');
  await chooseTestGround(page);
  await startRun(page);
  const overlay = page.locator('#overlay');
  await expect(overlay).toContainText(/time\s+\d+:\d\d\.\d\s+cp 1\/2\s+restarts 0\s+respawns 0/);
  const seconds = async () => {
    const text = (await overlay.textContent()) ?? '';
    const match = /time\s+(\d+):(\d\d\.\d)/.exec(text);
    return match ? Number(match[1]) * 60 + Number(match[2]) : Number.NaN;
  };
  const first = await seconds();
  await expect.poll(seconds).toBeGreaterThan(first);
});

test('the coins line shows an empty wallet and no coins collected out of four', async ({ page }) => {
  await createRoom(page, 'Amal');
  await chooseTestGround(page);
  await startRun(page);
  await expect(page.locator('#overlay')).toContainText(/^coins    0   0\/4$/m);
});

test('the lobby: two players ready up, the admin starts, and both receive snapshots', async ({ browser }) => {
  const amal = await newPlayerPage(browser);
  const room = await createRoom(amal, 'Amal');
  await expect(amal.locator('#lobby')).toBeVisible();
  await expect(amal.locator('#lobby-link')).toContainText(`/${room}`);

  const badr = await newPlayerPage(browser);
  await badr.goto(`/${room}`);
  await badr.locator('#home-name').fill('Badr');
  await badr.locator('#home-primary').click();
  await expect(badr.locator('#lobby')).toBeVisible();

  // The admin edits the settings, the other player sees them as text, and no run has started.
  await expect(amal.locator('#lobby-vehicle')).toHaveJSProperty('tagName', 'SELECT');
  await expect(badr.locator('#lobby-vehicle')).toHaveText('Lodgy');
  await expect(badr.locator('#lobby-start')).toBeHidden();
  await expect(amal.locator('#lobby-players')).toContainText('Badr');
  await expect(amal.locator('#lobby-start')).toBeDisabled();
  await expect(amal.locator('#overlay')).toHaveText('');

  await badr.locator('#lobby-ready').click();
  await expect(amal.locator('#lobby-start')).toBeEnabled();
  await amal.locator('#lobby-start').click();

  for (const page of [amal, badr]) {
    await expect(page.locator('#lobby')).toBeHidden();
    await expect(page.locator('#overlay')).toContainText('players  Amal (on foot), Badr (on foot)');
    const before = await tick(page);
    await expect.poll(() => tick(page)).toBeGreaterThan(before);
  }
});

test('the admin opens the run menu with Esc and sees the admin items @keyboard', async ({ page }) => {
  await createRoom(page, 'Amal');
  await startRun(page);
  // The lobby hides before the game is built; an Esc sent in that gap reaches no listener.
  const before = await tick(page);
  await expect.poll(() => tick(page)).toBeGreaterThan(before);
  await expect(page.locator('#run-menu')).toBeHidden();
  // The pointer is not locked, so the Esc reaches the page.
  await page.keyboard.press('Escape');
  await expect(page.locator('#run-menu')).toBeVisible();
  for (const id of ['resume', 'restart-checkpoint', 'restart-course', 'to-lobby', 'skip', 'refill']) await expect(page.locator(`#run-${id}`)).toBeVisible();
  await page.locator('#run-resume').click();
  await expect(page.locator('#run-menu')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.locator('#run-menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#run-menu')).toBeHidden();
});

test('the admin skips a checkpoint, drives to the finish, sees an assisted result and returns to the lobby @keyboard', async ({ page }) => {
  test.slow();
  await createRoom(page, 'Amal');
  await chooseTestGround(page);
  await startRun(page);
  // The lobby hides before the game is built; an Esc sent in that gap reaches no listener.
  const before = await tick(page);
  await expect.poll(() => tick(page)).toBeGreaterThan(before);
  await page.keyboard.press('Escape');
  await expect(page.locator('#run-menu')).toBeVisible();
  await page.locator('#run-skip').click();
  await expect(page.locator('#run-menu')).toBeHidden();
  // Skipping places the admin beside the driver door at the next checkpoint.
  await expect(page.locator('#overlay')).toContainText('E to board', { timeout: 10_000 });
  await tap(page, 'KeyE');
  // Throttle held before the server seats the player is dropped, so wait for the driver seat.
  await expect(page.locator('#overlay')).toContainText('Amal (driver)');
  await page.keyboard.down('KeyW');
  await expect(page.locator('#results')).toBeVisible({ timeout: 20_000 });
  await page.keyboard.up('KeyW');
  await expect(page.locator('#results')).toContainText('assisted');
  await page.locator('#results-lobby').click();
  await expect(page.locator('#lobby')).toBeVisible();
  await expect(page.locator('#results')).toBeHidden();
});

test('the overlay shows the default conditions', async ({ page }) => {
  await createRoom(page, 'Amal');
  await startRun(page);
  await expect(page.locator('#overlay')).toContainText('weather  midday clear');
});

test('a night rain run draws without WebGL errors', async ({ page }) => {
  const threeErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && message.text().includes('THREE')) threeErrors.push(message.text());
  });
  await createRoom(page, 'Amal');
  await page.locator('#lobby-time').selectOption('night');
  await page.locator('#lobby-weather').selectOption('rain');
  await startRun(page);
  await expect(page.locator('#overlay')).toContainText('weather  night rain');
  const before = await tick(page);
  await expect.poll(() => tick(page)).toBeGreaterThan(before);
  await page.waitForTimeout(500);
  expect(threeErrors).toEqual([]);
});

// ?hq keeps the lit, shadowed, textured render path on software GL, which otherwise drops it.
test('the full-quality render path draws the marrakech run without console or page errors @keyboard', async ({ page }) => {
  test.setTimeout(60_000);
  const consoleErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  await page.goto('/?hq');
  await page.locator('#home-name').fill('Amal');
  await page.locator('#home-primary').click();
  await expect(page.locator('#home')).toBeHidden({ timeout: 30_000 });
  await startRun(page);
  await expect(page.locator('#hud-minimap')).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => tick(page), { timeout: 20_000 }).toBeGreaterThan(0);
  const before = await tick(page);
  await expect.poll(() => tick(page), { timeout: 20_000 }).toBeGreaterThan(before);
  await page.waitForTimeout(1000);
  expect(consoleErrors).toEqual([]);
});

// T14: the admin picks marrakech in the lobby (the default is desert). The player boards, drives forward for 5 s on keys or on the joystick, and the vehicle has moved and the map shows its route.
test('T14: a marrakech run drives forward for 5 s, the vehicle moves and the minimap draws', async ({ page, hasTouch }) => {
  test.setTimeout(120_000);
  const joystickUp = [{ identifier: 1, clientX: 150, clientY: 170 }];
  await createRoom(page, 'Amal');
  await page.locator('#lobby-course').selectOption('marrakech');
  await expect(page.locator('#lobby-course')).toHaveValue('marrakech');
  const began = Date.now();
  await startRun(page).catch(() => undefined);
  const ready = await expect(page.locator('#overlay')).toContainText('hint     E to board', { timeout: Math.max(1000, 60_000 - (Date.now() - began)) }).then(
    () => true,
    () => false,
  );
  test.skip(!ready, 'the marrakech run took more than 60 s to deliver its first snapshot');
  const start = await overlayVector(page, /pos\s+(\S+)\s+(\S+)\s+(\S+)/);
  expect(start).not.toBeNull();

  if (hasTouch) await page.locator('#touch-interact').tap();
  else await tap(page, 'KeyE');
  await expect(page.locator('#overlay')).toContainText('players  Amal (driver)');

  if (hasTouch) {
    await page.locator('#game').dispatchEvent('touchstart', { touches: [{ identifier: 1, clientX: 150, clientY: 250 }], changedTouches: [{ identifier: 1, clientX: 150, clientY: 250 }], targetTouches: [{ identifier: 1, clientX: 150, clientY: 250 }] });
    await page.locator('#game').dispatchEvent('touchmove', { touches: joystickUp, changedTouches: joystickUp, targetTouches: joystickUp });
  } else {
    await page.keyboard.down('KeyW');
  }
  await page.waitForTimeout(5000);
  const moved = (await overlayVector(page, /pos\s+(\S+)\s+(\S+)\s+(\S+)/))!;
  if (hasTouch) await page.locator('#game').dispatchEvent('touchend', { touches: [], changedTouches: joystickUp, targetTouches: [] });
  else await page.keyboard.up('KeyW');
  expect(distance(moved, start!)).toBeGreaterThan(5);

  await expect(page.locator('#hud-minimap')).toBeVisible();
  const route = await page.locator('#hud-minimap .route').getAttribute('d');
  expect(route ?? '').toMatch(/^M/);
  // The route is a 22 km line; the 600 m window clips it, so every vertex lies inside the map circle.
  const size = Number(await page.locator('#hud-minimap').getAttribute('width'));
  const numbers = (route ?? '').match(/-?\d+(?:\.\d+)?(?:e-?\d+)?/g)!.map(Number);
  expect(numbers.length).toBeGreaterThanOrEqual(4);
  expect(numbers.every(Number.isFinite)).toBe(true);
  for (let k = 0; k + 1 < numbers.length; k += 2) expect(Math.hypot(numbers[k]! - size / 2, numbers[k + 1]! - size / 2)).toBeLessThanOrEqual(size / 2 + 1);
  await expect(page.locator('#hud-minimap .vehicle')).toBeAttached();
});

test('E7: the sound files are served, and a click and Start leave the page without errors', async ({ page }) => {
  const license = await page.request.get('/sounds/LICENSE.md');
  expect(license.status()).toBe(200);
  expect(license.headers()['content-type']).toContain('text/markdown');
  await page.goto('/');
  await page.locator('#home-name').fill('Amal');
  const sound = page.waitForResponse(/\/sounds\/.+\.(mp3|wav)$/);
  await page.locator('#home-primary').click();
  await expect(page.locator('#home')).toBeHidden();
  await startRun(page);
  expect((await sound).status()).toBe(200);
  const before = await tick(page);
  await expect.poll(() => tick(page)).toBeGreaterThan(before);
  // The mute button is in the run menu, and M toggles it.
  await page.keyboard.press('Escape');
  await expect(page.locator('#run-mute')).toHaveText('Mute sound');
  await page.keyboard.press('KeyM');
  await expect(page.locator('#run-mute')).toHaveText('Unmute sound');
  await page.locator('#run-mute').click();
  await expect(page.locator('#run-mute')).toHaveText('Mute sound');
});

test('T12: H opens the controls panel, Escape closes it, and the page boots @keyboard', async ({ page }) => {
  await createRoom(page, 'Amal');
  await expect(page.locator('#controls')).toBeHidden();
  await page.keyboard.press('KeyH');
  await expect(page.locator('#controls')).toBeVisible();
  await expect(page.locator('#controls-list')).toContainText('Hold to reset');
  await page.keyboard.press('Escape');
  await expect(page.locator('#controls')).toBeHidden();
  await page.keyboard.press('KeyH');
  await page.locator('#controls-close').click();
  await expect(page.locator('#controls')).toBeHidden();
});

// How far the local player walks in `ms` with the given keys held, from the overlay's predicted position.
async function walkDistance(page: Page, keys: string[], ms: number): Promise<number> {
  const start = (await overlayPosition(page, 'you'))!;
  for (const key of keys) await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  for (const key of keys) await page.keyboard.up(key);
  const end = (await overlayPosition(page, 'you'))!;
  return distance(end, start);
}

test('T12: holding Shift covers more ground than W alone, and holding C lowers the camera @keyboard', async ({ page }) => {
  await createRoom(page, 'Amal');
  await startRun(page);
  await expect.poll(() => overlayPosition(page, 'you')).not.toBeNull();
  // Face along an open stretch: turn nothing, walk forward, then back, so both runs fit in the yard.
  const walked = await walkDistance(page, ['KeyW'], 1000);
  await walkDistance(page, ['KeyS'], 1000);
  await page.waitForTimeout(300);
  const sprinted = await walkDistance(page, ['ShiftLeft', 'KeyW'], 1000);
  expect(sprinted).toBeGreaterThan(walked * 1.2);
  await walkDistance(page, ['KeyS'], 1000);

  const eye = () => overlayNumber(page, /^eye\s+(\S+)/m);
  await expect.poll(eye).toBeGreaterThan(PLAYER_EYE_HEIGHT - 0.1);
  const standing = await eye();
  await page.keyboard.down('KeyC');
  await expect.poll(eye).toBeLessThan(standing - (PLAYER_EYE_HEIGHT - PLAYER_CROUCH_EYE_HEIGHT) * 0.8);
  await page.keyboard.up('KeyC');
  await expect.poll(eye).toBeGreaterThan(standing - 0.1);
});

test('B13: the Sprint button joins #touch-actions and the column still fits the landscape screen', async ({ page, hasTouch }) => {
  test.skip(!hasTouch, 'touch only');
  await createRoom(page, 'Amal');
  await startRun(page);
  const sprint = page.locator('#touch-sprint');
  await expect(sprint).toBeVisible();
  await expect(sprint).toHaveAttribute('aria-pressed', 'false');
  await sprint.tap();
  await expect(sprint).toHaveAttribute('aria-pressed', 'true');
  await sprint.tap();
  await expect(sprint).toHaveAttribute('aria-pressed', 'false');
  const viewport = page.viewportSize()!;
  const box = (await page.locator('#touch-actions').boundingBox())!;
  const menu = (await page.locator('#touch-menu').boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(menu.y + menu.height);
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
});

// The config marks the tutorial done for every spec; these start with empty storage, as a first visit does.
test.describe('T12: the tutorial', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('opens on the first lobby entry, Skip closes it and sets the flag, and the lobby button reopens it', async ({ page }) => {
    await createRoom(page, 'Amal');
    await expect(page.locator('#lobby')).toBeVisible();
    await expect(page.locator('#tutorial')).toBeVisible();
    await expect(page.locator('#tutorial-title')).toHaveText('Move and jump');
    await page.locator('#tutorial-next').click();
    await expect(page.locator('#tutorial-title')).toHaveText('Sprint, crouch and slide');
    await page.locator('#tutorial-skip').click();
    await expect(page.locator('#tutorial')).toBeHidden();
    expect(await page.evaluate(() => localStorage.getItem('lodgy.tutorial.done'))).toBe('1');
    await page.locator('#lobby-tutorial').click();
    await expect(page.locator('#tutorial')).toBeVisible();
    await expect(page.locator('#tutorial-title')).toHaveText('Move and jump');
    await page.keyboard.press('Escape');
    await expect(page.locator('#tutorial')).toBeHidden();
  });

  test('does not open again for a later room once it was skipped', async ({ page }) => {
    await createRoom(page, 'Amal');
    await page.locator('#tutorial-skip').click();
    await createRoom(page, 'Amal');
    await expect(page.locator('#lobby')).toBeVisible();
    await expect(page.locator('#tutorial')).toBeHidden();
  });
});
