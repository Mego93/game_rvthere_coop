import '@fontsource-variable/inter';
import '@fontsource-variable/rubik';
import { CHARACTER_IDS, EMOTES, type CharacterId, inspectionView, newInspection, stepInspection } from '@lodgy/shared';
import * as THREE from 'three';
import { configureRenderer } from '../conditions';
import { preloadSkies } from '../environment';
import { preloadGroundTextures } from '../groundTextures';
import { setLiteHumans } from '../humanRig';
import { preloadAssets } from '../models';
import { lightReturnBay } from './returnLight';
import { createReturnOverlay } from './returnOverlay';
import { WAITING } from './returnPeople';
import { RETURN_LOOK, createReturnScene } from './returnScene';

// Development only (saturday.html?piece=return): the inspection by itself.
// ?friends=1..6 &fuel=0..1 &health=0..1 &seed &me= &phone &still &at=seconds ; R restarts

export async function startReturnDemo(query: URLSearchParams): Promise<void> {
  const number = (key: string, fallback: number) => (query.has(key) && Number.isFinite(Number(query.get(key))) ? Number(query.get(key)) : fallback);
  const me = (CHARACTER_IDS.find((id) => id === query.get('me')) ?? 'huu') as CharacterId;
  const count = THREE.MathUtils.clamp(Math.round(number('friends', 6)), 1, 6);
  const present = [me, ...CHARACTER_IDS.filter((id) => id !== me)].slice(0, count);
  const phone = query.has('phone') || matchMedia('(pointer: coarse)').matches;

  const renderer = new THREE.WebGLRenderer({ antialias: !phone, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const look = RETURN_LOOK;
  configureRenderer(renderer, look, !phone);
  document.body.style.margin = '0';
  document.body.style.overflow = 'hidden';
  document.body.append(renderer.domElement);
  setLiteHumans(phone);
  await Promise.all([preloadAssets(phone), preloadGroundTextures(!phone), preloadSkies()]);

  const scene = new THREE.Scene();
  const light = lightReturnBay(renderer, scene, phone);
  const piece = createReturnScene({ lite: phone, me, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches });
  await piece.load();
  scene.add(piece.root);
  const overlay = createReturnOverlay(document.body);

  const fresh = () => newInspection({ fuel: number('fuel', 0.4), health: number('health', 0.55), seed: number('seed', 1) });
  let inspection = fresh();
  let clock = 0;
  let waved = 0;
  const figures = () => {
    const him = inspectionView(inspection).inspector;
    // They turn to watch him, a little unevenly.
    return present.map((id, i) => {
      const [x, z] = WAITING[i]!;
      return { id, x, z, yaw: Math.atan2(x - him.x, z - him.z) + Math.sin(clock * 0.4 + i * 2) * 0.12 };
    });
  };
  const step = (seconds: number) => {
    clock += seconds;
    stepInspection(inspection, seconds, present);
  };
  const size = new THREE.Vector2();
  const draw = (seconds: number) => {
    const [w, h] = [innerWidth, innerHeight];
    if (size.x !== w || size.y !== h) renderer.setSize(w, h);
    size.set(w, h);
    const view = inspectionView(inspection);
    piece.update({ view, present, figures: figures() }, seconds, w / h);
    if (clock > waved) {
      waved = clock + 3.5;
      const n = Math.floor(clock * 7);
      piece.emote(present[n % present.length]!, EMOTES[n % EMOTES.length]!);
    }
    overlay.update(view);
    light.update(piece.camera.position, seconds, { x: 0, y: 0, z: 0 });
    renderer.render(scene, piece.camera);
  };
  const play = (seconds: number) => {
    for (let t = 0; t < seconds - 1e-6; t += 0.1) step(Math.min(0.1, seconds - t));
    piece.snap();
    draw(0.001);
    // A few frames more, so that arms and emotes settle.
    for (let i = 0; i < 8; i++) draw(0.05);
    return { draws: renderer.info.render.calls, triangles: renderer.info.render.triangles };
  };
  const restart = () => {
    inspection = fresh();
    clock = 0;
    waved = 0;
    piece.snap();
  };
  addEventListener('keydown', (e) => e.code === 'KeyR' && restart());
  Object.assign(window, { returnDemo: { play, restart, scene: piece, stage: scene, renderer, view: () => inspectionView(inspection) } });

  play(number('at', 0));
  if (!query.has('still')) {
    let last = performance.now();
    const frame = (time: number) => {
      const seconds = Math.min(0.1, (time - last) / 1000);
      last = time;
      step(seconds);
      draw(seconds);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
  document.body.dataset.ready = '1';
}
