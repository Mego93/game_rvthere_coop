// Sunday's arrival: the worst draw calls and triangles along its three routes, what they are made of, its load time and download, and its pictures.
// Run: node scripts/perf/arrivalBaseline.mjs. CHROMIUM=<path> picks the browser; SHOTS=<dir> saves the pictures of arrivalViews.js; PROFILES chooses (desktop,phone);
// ONLY=<view,view> limits the pictures; NOCOUNT=1 skips the routes; DETAIL=1 lists the parts of the worst frame and of the terminal by model; SLOW=4 slows the processor.
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { VIEWS } from './arrivalViews.js';

const here = fileURLToPath(new URL('.', import.meta.url));
const repo = fileURLToPath(new URL('../..', import.meta.url));
const { SHOTS, CHROMIUM, ONLY, NOCOUNT, DETAIL, SLOW, PROFILES = 'desktop,phone', TIME = 'midday' } = process.env;

const server = await createServer({
  configFile: false,
  root: here,
  publicDir: `${repo}packages/client/public`,
  logLevel: 'error',
  server: { port: 0, fs: { allow: [repo] }, hmr: false, watch: null },
});
await server.listen();
const base = `http://localhost:${server.httpServer.address().port}/arrivalBaseline.html`;
const browser = await chromium.launch({ executablePath: CHROMIUM, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

async function run(profile, warm = false) {
  const context = await browser.newContext({ viewport: profile === 'phone' ? { width: 844, height: 390 } : { width: 1280, height: 720 } });
  const page = await context.newPage();
  page.setDefaultTimeout(1_800_000);
  if (SLOW) await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: Number(SLOW) });
  const terminal = [];
  const broken = new Promise((_, reject) => page.on('pageerror', (error) => reject(new Error(`${profile}: ${error.message}`))));
  page.on('console', (message) => { if (['error', 'warning'].includes(message.type()) && !message.text().includes('GPU stall')) console.error(`${profile}: ${message.text().slice(0, 400)}`); });
  page.on('response', (response) => { if ((new URL(response.url()).pathname.includes('/terminal/') || new URL(response.url()).pathname.includes('/models/arrival/')) && !response.url().includes('/src/')) terminal.push(response.body().then((body) => body.length, () => 0)); });
  await page.goto(`${base}?profile=${profile}&time=${TIME}${DETAIL ? '&detail' : ''}`);
  await Promise.race([page.waitForFunction('window.result', null, { timeout: 600_000 }), broken]);
  const result = await page.evaluate('window.result');
  if (result.error) throw new Error(`${profile}: ${result.error}`);
  if (warm) return context.close();
  console.log(`\n## ${profile}\nLoad (ms): ${JSON.stringify(result.times)}; memory ${JSON.stringify(result.memory)}; terminal files ${((await Promise.all(terminal)).reduce((a, b) => a + b, 0) / 1024 / 1024).toFixed(2)} MB`);
  if (SHOTS) {
    mkdirSync(SHOTS, { recursive: true });
    for (const [name, feet, yaw, pitch] of VIEWS.filter(([n]) => !ONLY || ONLY.split(',').includes(n))) {
      const cost = await page.evaluate((v) => window.shoot(...v), [feet, yaw, pitch]);
      await page.screenshot({ path: `${SHOTS}/${profile}-${name}.png`, timeout: 300_000 });
      console.log(`${name}: ${cost.calls} calls, ${cost.triangles} triangles`);
    }
  }
  if (!NOCOUNT) {
    const worst = await page.evaluate(() => window.measure());
    console.log(JSON.stringify(worst, null, 1));
    if (DETAIL) {
      for (const at of [worst.triangles, worst.calls]) {
        console.log(`\nThe frame at ${at.feet} turn ${at.turn}`);
        for (const part of (await page.evaluate((v) => window.breakdown(...v), [at.feet, (at.turn * Math.PI) / 2, 0])).slice(0, 45)) console.log(`${String(Math.round(part.triangles)).padStart(8)} ${String(part.calls).padStart(4)}  ${part.name}`);
      }
    }
  }
  if (DETAIL) for (const part of result.poured.slice(0, 90)) console.log(`${String(Math.round(part.triangles)).padStart(8)} ${String(part.pieces).padStart(5)}  ${part.name}`);
  await context.close();
}

try {
  // The first page pays for the server's own work; it is not counted.
  await run(PROFILES.split(',')[0], true);
  for (const profile of PROFILES.split(',')) await run(profile);
} finally {
  await browser.close();
  await server.close();
}
