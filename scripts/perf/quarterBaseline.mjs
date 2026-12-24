// The quarter's worst draw calls and triangles along its roads, its load time and download, and its pictures.
// Run: node scripts/perf/quarterBaseline.mjs. CHROMIUM=<path> picks the browser; SHOTS=<dir> saves the pictures of quarterViews.js;
// PROFILES chooses (desktop,phone); ONLY=<view,view> limits the pictures; NOCOUNT=1 skips the count.
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { VIEWS } from './quarterViews.js';

const here = fileURLToPath(new URL('.', import.meta.url));
const repo = fileURLToPath(new URL('../..', import.meta.url));
const { SHOTS, CHROMIUM, ONLY, NOCOUNT, PROFILES = 'desktop,phone', TIMES = 'night' } = process.env;

const server = await createServer({
  configFile: false,
  root: here,
  publicDir: `${repo}packages/client/public`,
  logLevel: 'error',
  server: { port: 0, fs: { allow: [repo] }, hmr: false, watch: null },
});
await server.listen();
const base = `http://localhost:${server.httpServer.address().port}/quarterBaseline.html`;
const browser = await chromium.launch({ executablePath: CHROMIUM, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

try {
  for (const profile of PROFILES.split(',')) {
    for (const time of TIMES.split(',')) {
      const context = await browser.newContext({ viewport: profile === 'phone' ? { width: 844, height: 390 } : { width: 1280, height: 720 } });
      const page = await context.newPage();
      const bytes = {};
      const pending = [];
      const broken = new Promise((_, reject) => page.on('pageerror', (error) => reject(new Error(error.message))));
      page.on('console', (message) => { if (['error', 'warning'].includes(message.type()) && !message.text().includes('GPU stall')) console.error(`${profile}: ${message.text().slice(0, 600)}`); });
      page.on('response', (response) => {
        if (response.status() >= 400) console.error('HTTP', response.status(), response.url());
        const path = new URL(response.url()).pathname;
        if (/\/models\/|\/fonts\//.test(path)) pending.push(response.body().then((body) => { bytes[path] = body.length; }, () => {}));
      });
      await page.goto(`${base}?profile=${profile}&time=${time}`);
      await Promise.race([page.waitForFunction('window.result', null, { timeout: 600_000 }), broken]);
      const result = await page.evaluate('window.result');
      await Promise.all(pending);
      if (result.error) throw new Error(result.error);
      if (SHOTS) {
        mkdirSync(SHOTS, { recursive: true });
        for (const [name, from, to, state] of VIEWS.filter((v) => !ONLY || ONLY.split(',').includes(v[0]))) {
          const cost = await page.evaluate(([a, b, c]) => window.shoot(a, b, c), [from, to, state ?? {}]);
          await page.screenshot({ path: `${SHOTS}/${profile}-${time}-${name}.png`, timeout: 300_000 });
          console.log(`${profile} ${time} ${name}: ${cost.calls} calls, ${cost.triangles} triangles`);
        }
      }
      if (!NOCOUNT) console.log(`${profile} ${time}: worst`, JSON.stringify(await page.evaluate(() => window.measure())), `load ${(result.loadMs / 1000).toFixed(1)} s, quarter files ${(Object.entries(bytes).filter(([p]) => /quarter/.test(p)).reduce((n, [, b]) => n + b, 0) / 1048576).toFixed(2)} MB, all models and fonts ${(Object.values(bytes).reduce((n, b) => n + b, 0) / 1048576).toFixed(2)} MB`);
      await context.close();
    }
  }
} finally {
  await browser.close();
  await server.close();
}
