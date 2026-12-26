import RAPIER from '@dimforge/rapier3d-compat';
import '@fontsource-variable/inter';
import '@fontsource-variable/rubik';
import { CHARACTER_IDS, TICK_DT, type CharacterId } from '@lodgy/shared';
import * as THREE from 'three';
import { createScriptedGroup } from '../../../../shared/src/story/trolley/laneTestHelper';
import { setLiteHumans } from '../humanRig';
import { preloadAssets } from '../models';
import { loadLaneAssets } from './laneAssets';
import { createLaneOverlay } from './laneOverlay';
import { createLaneScene, figureOf } from './laneScene';
import { LANE_NEUTRAL, callLine, createLaneWorld, runView, type LaneInput } from './shared';

// Development only (trolley.html, not in the build): the run by itself, played by one friend with bots for the rest.
// ?me=luiz &friends=4 &at=120 (seconds the bots play first) &bots (they play for you too) &phone &still

const query = new URLSearchParams(location.search);
const me = (query.get('me') ?? 'huu') as CharacterId;
const others = CHARACTER_IDS.filter((id) => id !== me);
const count = Math.min(6, Math.max(1, Number(query.get('friends') ?? 6)));
const present: CharacterId[] = [me, ...(me === 'luiz' ? others : (['luiz', ...others.filter((id) => id !== 'luiz')] as CharacterId[]))].slice(0, count);
const phone = query.has('phone') || matchMedia('(pointer: coarse)').matches;
const alone = query.has('bots');

const renderer = new THREE.WebGLRenderer({ antialias: !phone, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.append(renderer.domElement);
setLiteHumans(phone);

const keys = new Set<string>();
addEventListener('keydown', (e) => keys.add(e.code));
addEventListener('keyup', (e) => keys.delete(e.code));
const typed = (): LaneInput => ({
  move: (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0),
  jump: keys.has('Space'), crouch: keys.has('KeyC') || keys.has('ArrowDown'), sprint: keys.has('ShiftLeft'), use: keys.has('KeyE'),
});

await Promise.all([RAPIER.init(), preloadAssets(phone)]);
const world = createLaneWorld(RAPIER, { seed: Number(query.get('seed') ?? 1), present });
const bots = createScriptedGroup(world);
const scene3 = new THREE.Scene();
scene3.background = new THREE.Color(0xf3dcc0);
const lane = createLaneScene({ lite: phone, me, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches });
scene3.add(lane.root);
const overlay = createLaneOverlay(document.body);
lane.build(await loadLaneAssets());

const tick = (all: boolean) => {
  const inputs = bots.inputs();
  if (!all) inputs[me] = document.hasFocus() || keys.size ? typed() : LANE_NEUTRAL;
  const effects = world.step(inputs);
  lane.react(effects);
  for (const e of effects) if (e.kind === 'call') overlay.say(callLine(e.left));
};
for (let t = 0; t < Number(query.get('at') ?? 0); t += TICK_DT) tick(true);

const size = new THREE.Vector2();
const draw = (seconds: number) => {
  const [w, h] = [innerWidth, innerHeight];
  if (size.x !== w || size.y !== h) renderer.setSize(w, h);
  size.set(w, h);
  lane.update({ view: runView(world.run), present: world.present(), figures: world.friends().map(figureOf) }, seconds, w / h);
  overlay.update(runView(world.run), lane.arrows(), me);
  renderer.render(scene3, lane.camera.camera);
};
let last = performance.now();
let owed = 0;
const frame = (now: number) => {
  const seconds = Math.min(0.1, (now - last) / 1000);
  last = now;
  owed += seconds;
  for (; owed >= TICK_DT; owed -= TICK_DT) tick(alone);
  draw(seconds);
  requestAnimationFrame(frame);
};
// For the pictures: plays on by itself for so many seconds, then draws once.
const demo = {
  world, lane, overlay, renderer,
  play(seconds: number) {
    for (let t = 0; t < seconds; t += TICK_DT) tick(true);
    lane.snap();
    for (let i = 0; i < 20; i++) draw(1 / 30);
    return { x: world.run.trolley.x, draws: renderer.info.render.calls, triangles: renderer.info.render.triangles };
  },
  draw,
};
Object.assign(window, { trolleyDemo: demo });
if (!query.has('still')) requestAnimationFrame(frame);
else draw(1 / 30);
document.body.dataset.ready = '1';
