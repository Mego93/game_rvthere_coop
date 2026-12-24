// Pictures of a race course from fixed spots, and what pops up on a moving drive along it.
// Run: node scripts/perf/raceViews.mjs <folder> <course> <desktop|phone> [views|drive] [from to]. CHROMIUM=<path> picks the browser.
// from and to are shares of the route, 0 to 1, for a drive in parts.
// The drive renders each camera pose twice, before and after the world's streaming update: what differs between the two appeared from one frame to the next.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const [folder, course, profile, what = 'views', from = '0', to = '1'] = process.argv.slice(2);
if (!folder || !course || !['desktop', 'phone'].includes(profile)) throw new Error('usage: raceViews.mjs <folder> <course> <desktop|phone> [views|drive]');
mkdirSync(folder, { recursive: true });
// [share of the route, metres behind, metres up, metres to the right, metres looked ahead, metres the look rises]
const VIEWS = {
  start: [0.01, 9, 4, 0, 14, 0], a10: [0.1, 9, 4, 0, 14, 0], a22: [0.22, 9, 4, 0, 14, 0], a30: [0.3, 9, 4, 0, 14, 0], a42: [0.42, 9, 4, 0, 14, 0], a50: [0.5, 9, 4, 0, 14, 0],
  a62: [0.62, 9, 4, 0, 14, 0], a70: [0.7, 9, 4, 0, 14, 0], a82: [0.82, 9, 4, 0, 14, 0], a90: [0.9, 9, 4, 0, 14, 0], above: [0.45, 60, 45, 30, 40, -30], back: [0.75, -12, 5, 0, -20, 0],
};
const here = fileURLToPath(new URL('.', import.meta.url));
const repo = fileURLToPath(new URL('../..', import.meta.url));
const server = await createServer({ configFile: false, root: here, publicDir: `${repo}packages/client/public`, logLevel: 'error', server: { port: 0, fs: { allow: [repo] } } });
await server.listen();
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage();
  await page.goto(`http://localhost:${server.httpServer.address().port}/raceBaseline.html?course=${course}&profile=${profile}`);
  await page.waitForFunction('window.result', null, { timeout: 600_000 });
  const error = await page.evaluate('window.result.error');
  if (error) throw new Error(error);
  await page.evaluate(() => {
    const w = window.world;
    const route = w.course.route;
    const lengths = [0];
    for (let i = 1; i < route.length; i++) lengths.push(lengths[i - 1] + Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]));
    w.total = lengths.at(-1);
    w.at = (along) => {
      const a = Math.min(w.total - 0.01, Math.max(0.01, along));
      const i = Math.max(1, lengths.findIndex((l) => l >= a));
      const span = lengths[i] - lengths[i - 1] || 1;
      const t = (a - lengths[i - 1]) / span;
      const [[x0, z0], [x1, z1]] = [route[i - 1], route[i]];
      return { x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t, tx: (x1 - x0) / span, tz: (z1 - z0) / span, y: w.roadHeight(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t) };
    };
    w.pose = (along, [behind, up, right, ahead, rise]) => {
      const p = w.at(along);
      w.camera.position.set(p.x - p.tx * behind - p.tz * right, p.y + up, p.z - p.tz * behind + p.tx * right);
      w.camera.lookAt(p.x + p.tx * ahead, p.y + 1.5 + rise, p.z + p.tz * ahead);
      w.mesh.position.set(p.x, p.y + 1, p.z);
      w.mesh.rotation.y = Math.atan2(-p.tx, -p.tz);
      w.conditions.update(w.camera.position, 0, p);
      w.camera.updateMatrixWorld();
    };
    w.pixels = () => {
      const gl = w.renderer.getContext();
      w.renderer.render(w.scene, w.camera);
      const data = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
      gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, data);
      return data;
    };
  });
  if (what === 'views') {
    for (const [name, [share, ...pose]] of Object.entries(VIEWS)) {
      const url = await page.evaluate(([share, pose]) => {
        const w = window.world;
        w.pose(share * w.total, pose);
        w.clock += 10;
        w.decor.update(w.camera.position, w.clock);
        w.terrain?.update(w.camera.position, w.clock, true);
        w.renderer.render(w.scene, w.camera);
        return w.renderer.domElement.toDataURL('image/png');
      }, [share, pose]);
      writeFileSync(`${folder}/${course}-${profile}-${name}.png`, Buffer.from(url.split(',')[1], 'base64'));
    }
  } else {
    const steps = await page.evaluate(([from, to]) => {
      const w = window.world;
      const chase = [9, 4, 0, 14, 0];
      const [width, height] = [320, 180];
      w.renderer.setSize(width, height);
      w.camera.aspect = width / height;
      w.camera.updateProjectionMatrix();
      w.pose(20 + from * w.total, chase);
      w.clock += 10;
      w.decor.update(w.camera.position, w.clock);
      w.terrain?.update(w.camera.position, w.clock, true);
      const out = [];
      // 72 km/h, looked at four times a second.
      for (let along = 25 + from * w.total; along < Math.min(w.total - 30, to * w.total); along += 5) {
        w.pose(along, chase);
        w.clock += 0.25;
        const decorUniform = w.clock;
        const before = w.pixels();
        w.decor.update(w.camera.position, decorUniform);
        w.terrain?.update(w.camera.position, w.clock);
        const after = w.pixels();
        let changed = 0;
        for (let i = 0; i < after.length; i += 4) if (Math.abs(after[i] - before[i]) + Math.abs(after[i + 1] - before[i + 1]) + Math.abs(after[i + 2] - before[i + 2]) > 36) changed++;
        out.push({ along, share: changed / (width * height) });
      }
      return out;
    }, [Number(from), Number(to)]);
    writeFileSync(`${folder}/${course}-${profile}-drive-${from}-${to}.json`, JSON.stringify(steps));
    const shares = steps.map((s) => s.share).sort((a, b) => b - a);
    const over = (limit) => shares.filter((s) => s > limit).length;
    console.log(`${course} ${profile}: ${steps.length} steps, worst ${(shares[0] * 100).toFixed(2)} % of the picture at ${steps.find((s) => s.share === shares[0]).along} m, sum ${(shares.reduce((a, b) => a + b, 0) * 100).toFixed(1)} %, steps over 0.2 %: ${over(0.002)}, over 1 %: ${over(0.01)}`);
  }
} finally {
  await browser.close();
  await server.close();
}
