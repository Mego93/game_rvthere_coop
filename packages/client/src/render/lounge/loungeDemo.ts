import '@fontsource-variable/inter';
import '@fontsource-variable/rubik';
import { CHARACTER_IDS, OUTFIT_BUYERS, TICK_DT, defaultAppearance, type Appearance, type CharacterId, loungeBotInputs, loungeView, newLounge, stepLounge, type LoungeChoice, type LoungeInput } from '@lodgy/shared';
import * as THREE from 'three';
import { setLiteHumans } from '../humanRig';
import { preloadAssets } from '../models';
import { loadLoungeAssets } from './loungeAssets';
import { createLoungeOverlay } from './loungeOverlay';
import { createLoungeScene } from './loungeScene';

// Development only (saturday.html?piece=lounge): the lounge by itself, played by one friend with bots for the rest.
// ?me=alexander &friends=1..6 &suits &bots (they play for you too) &phone &still &at=seconds &seed

export async function startLoungeDemo(query: URLSearchParams): Promise<void> {
  const number = (key: string, fallback: number) => (query.has(key) && Number.isFinite(Number(query.get(key))) ? Number(query.get(key)) : fallback);
  const me = (CHARACTER_IDS.find((id) => id === query.get('me')) ?? 'huu') as CharacterId;
  const count = THREE.MathUtils.clamp(Math.round(number('friends', 6)), 1, 6);
  const order: CharacterId[] = ['alexander', 'rafael', 'nandan', 'luiz', 'sounile', 'huu'];
  const present = [me, ...order.filter((id) => id !== me)].slice(0, count);
  const phone = query.has('phone') || matchMedia('(pointer: coarse)').matches;
  const alone = query.has('bots');
  const suits = query.has('suits') ? present.filter((id) => OUTFIT_BUYERS.includes(id)) : [];
  const appearances: Partial<Record<CharacterId, Appearance>> = {};
  for (const id of suits) {
    appearances[id] = { ...defaultAppearance(id), outfit: id === 'alexander' ? { jacket: 'blazer', shirt: 'oxford', trousers: 'tailored', colour: 'navy' } : { jacket: 'velvet', shirt: 'silk', trousers: 'tailored', colour: 'burgundy' } };
  }

  const renderer = new THREE.WebGLRenderer({ antialias: !phone, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  document.body.style.margin = '0';
  document.body.style.overflow = 'hidden';
  document.body.append(renderer.domElement);
  setLiteHumans(phone);

  const [, assets] = await Promise.all([preloadAssets(phone), loadLoungeAssets(phone)]);
  const three = new THREE.Scene();
  three.background = new THREE.Color(0xdde5ea);
  const piece = createLoungeScene({ lite: phone, me, appearances, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches });
  three.add(piece.root);
  piece.build(assets);

  const lounge = newLounge({ seed: number('seed', 1), present, suits });
  const keys = new Set<string>();
  addEventListener('keydown', (e) => keys.add(e.code));
  addEventListener('keyup', (e) => keys.delete(e.code));
  let posed: LoungeInput['pose'];
  const overlay = createLoungeOverlay(document.body, {
    me,
    now: () => performance.now() / 1000,
    canPose: () => true,
    onPose: (choice: LoungeChoice, took: number) => {
      posed = { choice, took };
    },
  });
  const held = (...codes: string[]) => codes.some((code) => keys.has(code));
  if (phone) {
    const pad = (code: string, text: string, style: string) => {
      const b = document.createElement('button');
      b.textContent = text;
      b.style.cssText = `position:absolute;bottom:max(10px,env(safe-area-inset-bottom));${style};width:58px;height:58px;border-radius:50%;border:2px solid #fff8;background:#16121099;color:#fff;font:600 17px system-ui;touch-action:none;user-select:none`;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        keys.add(code);
      });
      for (const type of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(type, () => keys.delete(code));
      document.body.append(b);
    };
    pad('ArrowLeft', '◀', 'left:max(12px,env(safe-area-inset-left))');
    pad('ArrowRight', '▶', 'left:calc(max(12px,env(safe-area-inset-left)) + 66px)');
    pad('KeyE', 'Use', 'right:max(12px,env(safe-area-inset-right))');
  }

  const tick = (all: boolean) => {
    const inputs = loungeBotInputs(lounge, present, all ? undefined : me);
    if (!all) {
      inputs[me] = { move: (held('ArrowRight', 'KeyD') ? 1 : 0) - (held('ArrowLeft', 'KeyA') ? 1 : 0), use: held('KeyE'), ...(posed ? { pose: posed } : {}) };
      posed = undefined;
    }
    stepLounge(lounge, TICK_DT, inputs, present);
  };
  for (let t = 0; t < number('at', 0); t += TICK_DT) tick(true);

  const size = new THREE.Vector2();
  const draw = (seconds: number) => {
    const [w, h] = [innerWidth, innerHeight];
    if (size.x !== w || size.y !== h) renderer.setSize(w, h);
    size.set(w, h);
    const view = loungeView(lounge);
    piece.update(view, seconds, w / h);
    overlay.update(view);
    renderer.render(three, piece.camera);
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
  const stats = () => ({ draws: renderer.info.render.calls, triangles: renderer.info.render.triangles });
  // For the pictures: plays on by itself for so many seconds, then draws once.
  const demo = {
    lounge,
    piece,
    renderer,
    view: () => loungeView(lounge),
    // On without drawing, which is slow in software.
    step(seconds: number) {
      for (let t = 0; t < seconds - 1e-6; t += TICK_DT) tick(true);
    },
    play(seconds: number) {
      demo.step(seconds);
      piece.snap();
      draw(0.001);
      return { phase: lounge.phase, t: lounge.t, ...stats() };
    },
    draw(seconds = 0) {
      draw(seconds);
      return stats();
    },
  };
  Object.assign(window, { loungeDemo: demo });
  if (!query.has('still')) requestAnimationFrame(frame);
  else draw(1 / 30);
  document.body.dataset.ready = '1';
}
