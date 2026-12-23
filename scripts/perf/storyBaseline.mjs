// Draw calls, triangles, load time and download size of every story map at five fixed views (step 43d, Task 0).
// Run: node scripts/perf/storyBaseline.mjs [map ...]. CHROMIUM=<path> picks the browser.
// SHOTS=<dir> also saves a picture per view; VIEWS=<json file of [name, from, to]> replaces the views, TIME=night the light.
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { VIEWS } from './storyViews.js';

const MAPS = ['villa', 'camp', 'primegolf'];
const here = fileURLToPath(new URL('.', import.meta.url));
const repo = fileURLToPath(new URL('../..', import.meta.url));
const { SHOTS, TIME = 'midday', CHROMIUM, PROFILES = 'desktop,phone' } = process.env;
const extra = process.env.VIEWS ? JSON.parse(readFileSync(process.env.VIEWS, 'utf8')) : null;

const server = await createServer({
  configFile: false,
  root: here,
  publicDir: `${repo}packages/client/public`,
  logLevel: 'error',
  server: { port: 0, fs: { allow: [repo] }, hmr: false, watch: null },
});
await server.listen();
const base = `http://localhost:${server.httpServer.address().port}/storyBaseline.html`;
const browser = await chromium.launch({ executablePath: CHROMIUM, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

async function run(map, profile) {
  const context = await browser.newContext({ viewport: profile === 'phone' ? { width: 844, height: 390 } : { width: 1280, height: 720 } });
  const page = await context.newPage();
  const bytes = { models: 0, textures: 0 };
  const pending = [];
  const broken = new Promise((_, reject) => page.on('pageerror', (error) => reject(new Error(`${map} ${profile}: ${error.message}`))));
  page.on('console', (message) => { if (['error', 'warning'].includes(message.type()) && !message.text().includes('GPU stall')) console.error(`${map} ${profile}: ${message.text().slice(0, 400)}`); });
  page.on('response', (response) => {
    const kind = /\/(models|textures)\//.exec(new URL(response.url()).pathname)?.[1];
    if (kind) pending.push(response.body().then((body) => { bytes[kind] += body.length; }, () => {}));
  });
  await page.goto(`${base}?course=${map}&profile=${profile}&time=${TIME}${process.env.QUERY ?? ''}`);
  await Promise.race([page.waitForFunction('window.result', null, { timeout: 600_000 }), broken]);
  const result = await page.evaluate('window.result');
  await Promise.all(pending);
  if (result.error) throw new Error(`${map} ${profile}: ${result.error}`);
  if (SHOTS) {
    mkdirSync(SHOTS, { recursive: true });
    for (const view of extra ?? VIEWS[map]) {
      const cost = await page.evaluate((v) => window.shoot(v), view);
      await page.screenshot({ path: `${SHOTS}/${map}-${profile}-${TIME}-${view[0]}.png`, timeout: 300_000 });
      console.error(`${map} ${profile} ${view[0]}: ${cost.calls} calls, ${cost.triangles} triangles`);
    }
  }
  await context.close();
  return { ...result, bytes };
}

const mb = (n) => (n / 1024 / 1024).toFixed(2);
const chosen = process.argv.slice(2);
try {
  if (!SHOTS) await run('camp', 'desktop');
  console.log(`| Map | Profile | Draw calls (${MAPS.map((m) => VIEWS[m].map((v) => v[0]).join('/')).join('; ')}) | Triangles (thousands) | Load (s) | Models (MB) | Textures (MB) |`);
  console.log('|---|---|---|---|---|---|---|');
  for (const map of chosen.length ? chosen : MAPS) {
    for (const profile of PROFILES.split(',')) {
      const r = await run(map, profile);
      console.log(`| ${map} | ${profile} | ${r.points.map((p) => p.calls).join(' / ')} | ${r.points.map((p) => Math.round(p.triangles / 1000)).join(' / ')} | ${(r.loadMs / 1000).toFixed(1)} | ${mb(r.bytes.models)} | ${mb(r.bytes.textures)} |`);
    }
  }
} finally {
  await browser.close();
  await server.close();
}
