// Draw calls and triangles of the flight's picture, six stand-in friends included, at fixed views (step 41g-2).
// Run: node scripts/perf/flightBaseline.mjs [view ...]. CHROMIUM=<path> picks the browser.
// SHOTS=<dir> also saves a picture per view, FORMAT=jpg as JPEG; PROFILES=phone picks one device.
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const here = fileURLToPath(new URL('.', import.meta.url));
const repo = fileURLToPath(new URL('../..', import.meta.url));
const { SHOTS, CHROMIUM, PROFILES = 'desktop,phone', FORMAT = 'png' } = process.env;

const server = await createServer({
  configFile: false,
  root: here,
  publicDir: `${repo}packages/client/public`,
  logLevel: 'error',
  server: { port: 0, fs: { allow: [repo] }, hmr: false, watch: null },
});
await server.listen();
const base = `http://localhost:${server.httpServer.address().port}/flightBaseline.html`;
const browser = await chromium.launch({ executablePath: CHROMIUM, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

const chosen = process.argv.slice(2);
// The views import the layout's TypeScript, so only the page can read them.
const table = new Map();
try {
  if (SHOTS) mkdirSync(SHOTS, { recursive: true });
  for (const profile of PROFILES.split(',')) {
    const context = await browser.newContext({ viewport: profile === 'phone' ? { width: 844, height: 390 } : { width: 1280, height: 720 } });
    const page = await context.newPage();
    const broken = new Promise((_, reject) => page.on('pageerror', (error) => reject(new Error(`${profile}: ${error.message}`))));
    page.on('console', (message) => { if (['error', 'warning'].includes(message.type()) && !message.text().includes('GPU stall')) console.error(`${profile}: ${message.text().slice(0, 400)}`); });
    await page.goto(`${base}?profile=${profile}`);
    await Promise.race([page.waitForFunction('window.ready', null, { timeout: 600_000 }), broken]);
    for (const name of await page.evaluate('window.names')) {
      if (chosen.length > 0 && !chosen.some((c) => name.includes(c))) continue;
      const cost = await page.evaluate((name) => window.shoot(name), name);
      table.set(name, [...(table.get(name) ?? []), cost]);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${profile}.${FORMAT}`, timeout: 300_000, ...(FORMAT === 'jpg' ? { type: 'jpeg', quality: 85 } : {}) });
      console.error(`${profile} ${name}: ${cost.calls} calls, ${cost.triangles} triangles`);
    }
    await context.close();
  }
} finally {
  await browser.close();
  await server.close();
}
console.log(`| View | ${PROFILES.split(',').map((p) => `${p} calls | ${p} triangles (k)`).join(' | ')} |`);
console.log(`|---|${PROFILES.split(',').map(() => '---|---|').join('')}`);
for (const [name, costs] of table) console.log(`| ${name} | ${costs.map((c) => `${c.calls} | ${Math.round(c.triangles / 1000)}`).join(' | ')} |`);
