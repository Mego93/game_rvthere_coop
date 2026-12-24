// Draw calls, triangles, load time and download size of every race course (step 43c, Task 0).
// Run: node scripts/perf/raceBaseline.mjs [course ...]. CHROMIUM=<path> picks the browser.
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const COURSES = ['desert', 'valley', 'mountain', 'city', 'airport-road', 'marrakech', 'airport', 'segment-demo', 'agafay'];
const here = fileURLToPath(new URL('.', import.meta.url));
const repo = fileURLToPath(new URL('../..', import.meta.url));

const server = await createServer({
  configFile: false,
  root: here,
  publicDir: `${repo}packages/client/public`,
  logLevel: 'error',
  server: { port: 0, fs: { allow: [repo] } },
});
await server.listen();
const base = `http://localhost:${server.httpServer.address().port}/raceBaseline.html`;
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

async function run(course, profile) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const bytes = { models: 0, textures: 0 };
  const pending = [];
  // A broken page never sets the result, so its first error ends the run.
  const broken = new Promise((_, reject) => page.on('pageerror', (error) => reject(new Error(`${course} ${profile}: ${error.message}`))));
  page.on('response', (response) => {
    const kind = /\/(models|textures)\//.exec(new URL(response.url()).pathname)?.[1];
    if (kind) pending.push(response.body().then((body) => { bytes[kind] += body.length; }, () => {}));
  });
  await page.goto(`${base}?course=${course}&profile=${profile}`);
  await Promise.race([page.waitForFunction('window.result', null, { timeout: 600_000 }), broken]);
  const result = await page.evaluate('window.result');
  await Promise.all(pending);
  await context.close();
  if (result.error) throw new Error(`${course} ${profile}: ${result.error}`);
  return { ...result, bytes };
}

const mb = (n) => (n / 1024 / 1024).toFixed(2);
const chosen = process.argv.slice(2);
try {
  // The first page pays for Vite's compiling; its load time would not compare with the others.
  await run('segment-demo', 'desktop');
  console.log('| Course | Profile | Draw calls at 10/30/50/70/90 % | Triangles (thousands) at the same points | Load (s) | Models (MB) | Textures (MB) |');
  console.log('|---|---|---|---|---|---|---|');
  for (const course of chosen.length ? chosen : COURSES) {
    for (const profile of ['desktop', 'phone']) {
      const r = await run(course, profile);
      console.log(`| ${course} | ${profile} | ${r.points.map((p) => p.calls).join(' / ')} | ${r.points.map((p) => Math.round(p.triangles / 1000)).join(' / ')} | ${(r.loadMs / 1000).toFixed(2)} | ${mb(r.bytes.models)} | ${mb(r.bytes.textures)} |`);
    }
  }
} finally {
  await browser.close();
  await server.close();
}
