import '@fontsource-variable/inter';
import '@fontsource-variable/rubik';
import { CHARACTER_IDS, TICK_DT, type CharacterId } from '@lodgy/shared';
import * as THREE from 'three';
import { setLiteHumans } from '../humanRig';
import { loadModels, preloadAssets } from '../models';
import { STREET_MODELS, loadStreetAssets } from './streetAssets';
import { createStreetPictures } from './streetPictures';
import { createWalkOverlay } from './walkOverlay';
import { createWalkScene } from './walkScene';
import { leaveMetro, newWalkHome, stepWalkHome, walkView } from '@lodgy/shared';

// Development only (walk-home.html, not in the build): the walk by itself, the rules played here. No real album or word is ever used.
// ?me=luiz &others=5 (friends still on the train, leaving 24 s apart) &at=30 (seconds played first) &phase=group &walk &phone &still &test-album

const query = new URLSearchParams(location.search);
const me = (query.get('me') ?? 'huu') as CharacterId;
const others = CHARACTER_IDS.filter((id) => id !== me).slice(0, Math.max(0, Math.min(5, Number(query.get('others') ?? 1))));
const phone = query.has('phone') || matchMedia('(pointer: coarse)').matches;
const seed = Number(query.get('seed') ?? 1);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const APART = 24;

// Abstract shapes in place of photos; every fifth fails to arrive.
async function testAlbum() {
  const draw = (n: number, upright: boolean) => {
    const canvas = document.createElement('canvas');
    canvas.width = upright ? 750 : 1000;
    canvas.height = upright ? 1000 : 750;
    const g = canvas.getContext('2d')!;
    const hue = (n * 67) % 360;
    const fill = g.createLinearGradient(0, 0, canvas.width, canvas.height);
    fill.addColorStop(0, `hsl(${hue},70%,62%)`);
    fill.addColorStop(1, `hsl(${(hue + 90) % 360},60%,32%)`);
    g.fillStyle = fill;
    g.fillRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < 9; i++) {
      g.fillStyle = `hsla(${(hue + i * 40) % 360},80%,${45 + (i % 4) * 12}%,0.7)`;
      g.beginPath();
      g.arc(((i * 331 + n * 97) % 997) * (canvas.width / 997), ((i * 613 + n * 41) % 991) * (canvas.height / 991), 50 + ((i * 53) % 150), 0, Math.PI * 2);
      g.fill();
    }
    return new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.85));
  };
  const photos = await Promise.all(Array.from({ length: 12 }, (_, n) => (n % 5 === 4 ? null : draw(n, n % 3 === 1))));
  const group = await draw(20, false);
  return { photos: () => photos, group: () => group };
}

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
document.body.append(renderer.domElement);
setLiteHumans(phone);

const [, assets, album, credits] = await Promise.all([
  preloadAssets(phone),
  loadStreetAssets(),
  query.has('test-album') ? testAlbum() : null,
  fetch('/CREDITS.md').then((r) => (r.ok ? r.text() : null), () => null),
]);
await loadModels(STREET_MODELS);
const scene = createWalkScene({ lite: phone, me, seed, reducedMotion, album, credits });
scene.build(assets);
const scene3 = new THREE.Scene();
scene3.add(scene.root);
const overlay = createWalkOverlay(document.body, { reducedMotion });
const pictures = createStreetPictures({ album, seed });
const group = await pictures.group();
overlay.setGroup(group);

const home = newWalkHome({ riding: [me, ...others], seed });
leaveMetro(home, me);
const waiting = [...others];
const keys = new Set<string>();
addEventListener('keydown', (e) => keys.add(e.code));
addEventListener('keyup', (e) => keys.delete(e.code));
const typed = () => (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);

const tick = (auto: boolean) => {
  if (waiting.length > 0 && home.clock >= APART * (others.length - waiting.length + 1)) leaveMetro(home, waiting.shift()!);
  stepWalkHome(home, TICK_DT, { [me]: auto ? 1 : typed() });
};
for (let t = 0; t < Number(query.get('at') ?? 0); t += TICK_DT) tick(true);

const size = new THREE.Vector2();
const draw = (seconds: number) => {
  const [w, h] = [innerWidth, innerHeight];
  if (size.x !== w || size.y !== h) renderer.setSize(w, h);
  size.set(w, h);
  const view = walkView(home, me)!;
  scene.update(view, seconds, w / h);
  overlay.update(view.phase, view.phaseSeconds);
  renderer.render(scene3, scene.camera);
};

// For the pictures: plays on for so many seconds, then draws.
const demo = {
  home,
  scene,
  renderer,
  play(seconds: number) {
    for (let t = 0; t < seconds; t += TICK_DT) tick(true);
    scene.snap();
    for (let i = 0; i < 4; i++) draw(1 / 30);
    const { x, phase } = walkView(home, me)!;
    return { x, phase, draws: renderer.info.render.calls, triangles: renderer.info.render.triangles };
  },
  // Plays until the phase has run so long.
  to(phase: string, after = 0.5) {
    for (let t = 0; t < 600; t += TICK_DT) {
      const view = walkView(home, me)!;
      if (view.phase === phase && view.phaseSeconds >= after) break;
      tick(true);
    }
    return demo.play(0);
  },
  draw,
  get stats() {
    const { x, phase } = walkView(home, me)!;
    return { draws: renderer.info.render.calls, triangles: renderer.info.render.triangles, x, phase };
  },
};
Object.assign(window, { walkDemo: demo });

const jump = query.get('phase');
if (jump) demo.to(jump);
let last = performance.now();
let owed = 0;
const frame = (now: number) => {
  const seconds = Math.min(0.1, (now - last) / 1000);
  last = now;
  for (owed += seconds; owed >= TICK_DT; owed -= TICK_DT) tick(query.has('walk'));
  draw(seconds);
  requestAnimationFrame(frame);
};
if (!query.has('still')) requestAnimationFrame(frame);
else draw(1 / 30);
document.body.dataset.ready = '1';
