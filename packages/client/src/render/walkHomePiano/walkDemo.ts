import '@fontsource-variable/inter';
import '@fontsource-variable/rubik';
import { CHARACTER_IDS, CHARACTER_NAMES, TICK_DT, type CharacterId } from '@lodgy/shared';
import * as THREE from 'three';
import type { Album } from '../../net/album';
import { setLiteHumans } from '../humanRig';
import { preloadAssets } from '../models';
import { MELODY, closeMetro, createHands, createNoteGate, createPlayback, enterStreet, hearsHuu, newWalkHome, stepWalkHome, walkView, type PianoNote, type WalkFriend, type StreetInput } from '@lodgy/shared';
import { loadWalkAssets } from './walkAssets';
import { creditsFor } from './walkCredits';
import { createWalkOverlay } from './walkOverlay';
import { createWalkPhotos } from './walkPhotos';
import { createPianoPanel } from './walkPianoPanel';
import { createWalkScene } from './walkScene';
import { createWalkSound } from './walkSound';

// Development only (walk-home-piano.html, not in the build): the walk home by itself.
// ?me=huu (or another friend; with Huu open in a second tab, he hears him) &script (a Huu who plays by himself) &metro=20 (seconds until everyone has left the metro)
// &at=30 (seconds gone by at the start) &photos (made-up pictures sent through the album's way) &phone &still (for pictures: nothing moves by itself)

const query = new URLSearchParams(location.search);
const me = (CHARACTER_IDS as readonly string[]).includes(query.get('me') ?? '') ? (query.get('me') as CharacterId) : 'huu';
const isHuu = me === 'huu';
const touch = query.has('phone') || matchMedia('(pointer: coarse)').matches;
const scripted = query.has('script') && !isHuu;
const metro = Number(query.get('metro') ?? 20);

const renderer = new THREE.WebGLRenderer({ antialias: !touch, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.append(renderer.domElement);
setLiteHumans(touch);

// Coloured cards with a number, as a stand-in for the album: never a real photo.
async function pretendAlbum(): Promise<Pick<Album, 'photos' | 'group'>> {
  const card = (text: string, hue: number, w: number, h: number) =>
    new Promise<Blob | null>((done) => {
      const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
      const context = canvas.getContext('2d')!;
      const sky = context.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, `hsl(${hue} 60% 70%)`);
      sky.addColorStop(1, `hsl(${hue + 40} 55% 35%)`);
      context.fillStyle = sky;
      context.fillRect(0, 0, w, h);
      context.fillStyle = '#fff';
      context.font = `700 ${h / 6}px sans-serif`;
      context.textAlign = 'center';
      context.fillText(text, w / 2, h / 2);
      canvas.toBlob(done, 'image/jpeg');
    });
  const photos = await Promise.all(Array.from({ length: 6 }, (_, i) => card(`made up ${i + 1}`, i * 60, i % 2 ? 900 : 1600, i % 2 ? 1600 : 900)));
  photos[3] = null;
  photos[4] = new Blob(['not a picture'], { type: 'image/jpeg' });
  const group = await card('made-up group', 200, 1600, 1067);
  return { photos: () => photos, group: () => group };
}

await preloadAssets(touch);
const assets = await loadWalkAssets();
const pictures = createWalkPhotos({ album: query.has('photos') ? await pretendAlbum() : null, seed: 7 });
const credits = await fetch('/CREDITS.md').then((answer) => (answer.ok ? answer.text() : null), () => null);
const walk = createWalkScene({ lite: touch, me, assets, pictures, creditAt: creditsFor(me, credits) });
const scene = new THREE.Scene();
scene.add(walk.root);
const overlay = createWalkOverlay(document.body);
const group = await pictures.group();
overlay.setGroup(group.url);

const state = newWalkHome();
enterStreet(state, me);
if (scripted) enterStreet(state, 'huu');

const now = () => performance.now() / 1000;
const audio = new AudioContext();
const sound = createWalkSound(audio, audio.destination, { me: isHuu ? 'huu' : 'friend' });
sound.prepare();
for (const event of ['pointerdown', 'keydown']) addEventListener(event, () => void audio.resume(), { capture: true });

// Nothing is drawn in a hidden page, so nothing would stop the wheels.
document.addEventListener('visibilitychange', () => void (document.hidden ? audio.suspend() : audio.resume()));

// Between two tabs of this browser, in the place of the server.
const wire = new BroadcastChannel('walk-home-demo');
const outgoing = createNoteGate();
const incoming = createNoteGate();
const playback = createPlayback();
let played = false;
let rise = false;

const receive = (note: PianoNote) => {
  if (!hearsHuu(state, me) || !incoming.accept(note, now())) return;
  if (note.strength > 0 && scripted) huuPlayed = true;
  playback.receive(note, now());
};
const panel = isHuu
  ? createPianoPanel(document.body, {
      touch,
      now,
      onRise: () => (rise = true),
      onNotes(notes) {
        for (const note of notes) {
          if (note.strength > 0) played = true;
          sound.strike(note.note, note.strength, audio.currentTime);
          if (outgoing.accept(note, now())) wire.postMessage({ note });
        }
      },
    })
  : null;
wire.onmessage = ({ data }: MessageEvent<{ note?: PianoNote; huu?: WalkFriend }>) => {
  if (isHuu || scripted) return;
  if (data.huu) state.friends.huu = data.huu;
  if (data.note) receive(data.note);
};

// A Huu for those who try the page alone: he sits down, and plays the tune over an uneven line.
let huuPlayed = false;
let nextNote = 0;
let nextAt = 14;
const hands = createHands();
const script = (t: number): StreetInput => {
  const x = state.friends.huu!.x;
  const seated = state.friends.huu!.seated;
  while (seated && t >= nextAt && (state.left ?? 99) > 12.5) {
    const { note, beats } = MELODY[nextNote % MELODY.length]!;
    const long = beats * 0.75;
    const start = now();
    for (const n of hands.touch(note, true, nextNote, start, 74 + (nextNote % 5) * 5)) setTimeout(() => receive(n), 40 + Math.random() * 160);
    const id = nextNote;
    setTimeout(() => {
      for (const n of hands.touch(note, false, id, now())) setTimeout(() => receive(n), 200);
    }, long * 900);
    nextNote += 1;
    nextAt = t + long;
  }
  const input = { move: x < 14 && !seated && state.left !== 0 ? 1 : 0, use: x >= 13.9 && !seated, played: huuPlayed };
  huuPlayed = false;
  return input;
};

const keys = new Set<string>();
addEventListener('keydown', (e) => keys.add(e.code));
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
const pressed = { left: false, right: false, use: false };
const typed = (): StreetInput => {
  const seated = state.friends[me]!.seated;
  const move = (keys.has('ArrowRight') || pressed.right || (!seated && keys.has('KeyD')) ? 1 : 0) - (keys.has('ArrowLeft') || pressed.left || (!seated && keys.has('KeyA')) ? 1 : 0);
  const input = { move: rise && seated ? 1 : seated ? 0 : move, use: !seated && (keys.has('KeyE') || pressed.use), played };
  played = rise = false;
  return input;
};

const css = document.createElement('style');
css.textContent = `
.demo-bar{position:fixed;top:max(8px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);display:flex;gap:6px;font:12px "Inter Variable",sans-serif;opacity:.75}
.demo-bar>*{padding:5px 9px;border:0;border-radius:8px;background:rgba(20,16,24,.7);color:#fff;text-decoration:none;font:inherit;white-space:nowrap}
.demo-move{position:fixed;bottom:max(18px,env(safe-area-inset-bottom));display:flex;gap:12px}
.demo-move[hidden],.demo-bar[hidden]{display:none}
.demo-move button{width:68px;height:68px;border:0;border-radius:50%;background:rgba(20,16,24,.5);color:#fff;font:700 22px "Rubik Variable",sans-serif;touch-action:none;user-select:none;-webkit-user-select:none}`;
document.head.append(css);
const bar = document.createElement('div');
bar.className = 'demo-bar';
const clock = document.createElement('span');
const link = (text: string, search: string) => Object.assign(document.createElement('a'), { textContent: text, href: search });
const shut = Object.assign(document.createElement('button'), { textContent: 'Empty the metro now', onclick: () => closeMetro(state) });
bar.append(clock, link('Huu', '?me=huu'), link('A friend', '?me=luiz'), link('A friend, Huu plays by himself', '?me=luiz&script'), shut);
document.body.append(bar);
const pads = [['left', '◀', 'left:max(18px,env(safe-area-inset-left))'], ['right', '▶', 'left:calc(max(18px,env(safe-area-inset-left)) + 82px)'], ['use', '♪', 'right:max(18px,env(safe-area-inset-right))']] as const;
const moves = pads.map(([name, text, place]) => {
  const box = document.createElement('div');
  box.className = 'demo-move';
  box.style.cssText = place;
  const button = Object.assign(document.createElement('button'), { textContent: text });
  button.addEventListener('pointerdown', () => (pressed[name] = true));
  for (const end of ['pointerup', 'pointercancel', 'pointerleave']) button.addEventListener(end, () => (pressed[name] = false));
  box.append(button);
  box.hidden = !touch;
  document.body.append(box);
  return box;
});

let elapsed = 0;
let shown = false;
let stage = 'street';
const tick = (input: StreetInput) => {
  elapsed += TICK_DT;
  if (elapsed >= metro) closeMetro(state);
  const inputs: Partial<Record<CharacterId, StreetInput>> = { [me]: input };
  if (scripted) inputs.huu = script(elapsed);
  for (const effect of stepWalkHome(state, TICK_DT, inputs)) if (effect.kind === 'lamp') panel?.close();
};

const size = new THREE.Vector2();
const draw = (seconds: number) => {
  const [w, h] = [innerWidth, innerHeight];
  if (size.x !== w || size.y !== h) renderer.setSize(w, h);
  size.set(w, h);
  const view = walkView(state, me)!;
  if (view.canPlay !== shown) panel?.show((shown = view.canPlay));
  if (view.stage !== stage) {
    if (view.stage === 'buzz') sound.buzz();
    if (view.stage === 'inside') sound.door();
    stage = view.stage;
  }
  for (const note of playback.due(now(), 0.05)) sound.strike(note.note, note.strength, audio.currentTime + Math.max(0, note.when - now()));
  sound.update({ speed: view.speed, pianist: view.pianist, stage: view.stage, t: elapsed });
  walk.update(view, seconds, w / h);
  overlay.update(view, touch ? '♪' : 'E');
  for (const box of moves) box.hidden = !touch || view.seated || view.stage !== 'street';
  bar.hidden = view.stage !== 'street' && view.stage !== 'done';
  clock.textContent = `${CHARACTER_NAMES[me]} · ${view.left === null ? 'the metro is still running' : `${Math.ceil(view.left)} s to the door`} · piano: ${view.pianist}`;
  renderer.render(scene, walk.camera.camera);
};

for (let t = 0; t < Number(query.get('at') ?? 0); t += TICK_DT) tick({ move: 1, use: false, played: false });

let last = performance.now();
let owed = 0;
let sent = 0;
const frame = (at: number) => {
  const seconds = Math.min(0.1, (at - last) / 1000);
  last = at;
  owed += seconds;
  for (; owed >= TICK_DT; owed -= TICK_DT) tick(typed());
  if (isHuu && at - sent > 100) {
    sent = at;
    wire.postMessage({ huu: state.friends.huu });
  }
  draw(seconds);
  requestAnimationFrame(frame);
};
Object.assign(window, {
  walkDemo: {
    state, walk, renderer, audio, sound, panel,
    // For the pictures: he walks on for so many seconds, then it is drawn once.
    play(seconds: number, input: Partial<StreetInput> = { move: 1 }) {
      for (let t = 0; t < seconds; t += TICK_DT) tick({ move: 0, use: false, played: false, ...input });
      walk.snap();
      for (let i = 0; i < 30; i++) draw(1 / 30);
      return { ...walkView(state, me)!, draws: renderer.info.render.calls, triangles: renderer.info.render.triangles };
    },
    draw,
  },
});
if (!query.has('still')) requestAnimationFrame(frame);
else draw(1 / 30);
document.body.dataset.ready = '1';
