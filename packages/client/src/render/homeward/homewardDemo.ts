import '@fontsource-variable/inter';
import '@fontsource-variable/rubik';
import { CHARACTER_IDS, EMOTES, type CharacterId } from '@lodgy/shared';
import * as THREE from 'three';
import { mulberry32 } from '../../../../shared/src/ambient';
import { installTheme } from '../../ui/theme';
import { setLiteHumans } from '../humanRig';
import { preloadAssets } from '../models';
import { loadTerminalAssets } from '../terminal/terminalAssets';
import { createCabinScene } from './cabinScene';
import { createHomewardOverlay } from './homewardOverlay';
import { createMetroScene, type MetroFigure } from './metroScene';
import {
  LAST_PHRASES, TURBULENCE_BEATS, TURBULENCE_LEAD, TURBULENCE_PERIOD, canMeet, cardsFor, chooseMoments, flightBeat, homeFlightView as flightView, lastWord, leaveTrain, metroView, newHomeFlight as newFlight, newMetro, stepHomeFlight as stepFlight, stepMetro, type FriendFacts, type LastWord, type WeekMoment,
} from '@lodgy/shared';
import { createWeekPictures } from './weekPictures';

// Development only (homeward.html, not in the build): the flight and Line 14 by themselves, played by one friend with bots for the rest.
// ?scene=flight|metro &me=huu &friends=1..6 &noluiz &at=<s> (played by bots first) &bots &week=full|few|empty &seed=1 &phone &still

const query = new URLSearchParams(location.search);
const noluiz = query.has('noluiz');
const asked = (CHARACTER_IDS as readonly string[]).includes(query.get('me') ?? '') ? (query.get('me') as CharacterId) : 'huu';
const me: CharacterId = noluiz && asked === 'luiz' ? 'huu' : asked;
const others = CHARACTER_IDS.filter((id) => id !== me && id !== 'luiz');
const count = Math.min(noluiz ? 5 : 6, Math.max(1, Number(query.get('friends') ?? 6)));
const present: CharacterId[] = [me, ...(me !== 'luiz' && !noluiz ? (['luiz'] as const) : []), ...others].slice(0, count);
const phone = query.has('phone') || matchMedia('(pointer: coarse)').matches;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const seed = Number(query.get('seed') ?? 1);
const allBots = query.has('bots');

// Made-up weeks, naming only friends who are there.
function week(kind: string): WeekMoment[] {
  if (kind === 'empty') return [];
  const who = (i: number) => present[i % present.length]!;
  const some = (...at: number[]) => [...new Set(at.map(who))];
  const one = (day: WeekMoment['day'], name: WeekMoment['kind'], i: number, numbers: Record<string, number> = {}): WeekMoment => ({ day, kind: name, friends: [who(i)], numbers });
  const moments: WeekMoment[] = [
    one('sunday', 'golfBest', 0, { points: 1240 }), one('sunday', 'coffeePaid', 1, { dh: 75 }),
    { day: 'monday', kind: 'buggyMedal', friends: some(2, 3), numbers: { medal: 1, seconds: 94 } },
    { day: 'monday', kind: 'outfits', friends: [...present], numbers: {} },
    { day: 'monday', kind: 'souvenirs', friends: [who(4)], numbers: { count: 3 } },
    { day: 'tuesday', kind: 'tipsPaid', friends: [who(5)], numbers: { dh: 120 } },
    one('tuesday', 'casinoWon', 1, { dh: 450 }), one('tuesday', 'casinoLost', 2, { dh: 300 }),
    one('wednesday', 'longestRun', 3, { moves: 14 }), one('wednesday', 'yells', 4, { times: 9 }), one('wednesday', 'faints', 5, { times: 2 }),
    { day: 'saturday', kind: 'carCost', friends: some(0, 1), numbers: { dh: 0 } },
    one('saturday', 'video', 2, { likes: 812 }),
    { day: 'saturday', kind: 'planeOnTime', friends: [...present], numbers: { seconds: 41 } },
  ];
  return kind === 'few' ? [moments[0]!, moments[9]!, moments[13]!] : moments;
}
const moments = week(query.get('week') ?? 'full');

const facts = Object.fromEntries(CHARACTER_IDS.map((id, i) => {
  const r = mulberry32(seed * 31 + i);
  const to = (max: number) => Math.floor(r() * max);
  return [id, { health: 40 + to(61), food: to(101), happiness: 45 + to(56), tiredness: to(101), cash: to(900), bank: to(3000) } satisfies FriendFacts];
})) as Record<CharacterId, FriendFacts>;

installTheme(document);
const renderer = new THREE.WebGLRenderer({ antialias: !phone, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.info.autoReset = false;
document.body.append(renderer.domElement);
setLiteHumans(phone);

// Every render of a frame is counted here, since the pictures put the renderer's own counters back.
const counted = { draws: 0, triangles: 0, renders: 0 };
const plainRender = renderer.render.bind(renderer);
renderer.render = (s, c) => {
  const { calls, triangles } = renderer.info.render;
  plainRender(s, c);
  counted.draws += renderer.info.render.calls - calls;
  counted.triangles += renderer.info.render.triangles - triangles;
  counted.renders += 1;
};

const [, assets] = await Promise.all([preloadAssets(phone), loadTerminalAssets().catch(() => null)]);

const cabin = createCabinScene({ lite: phone, me, present, reducedMotion, model: assets });
cabin.build(assets);
const metro = createMetroScene({ lite: phone, me, present, reducedMotion });
const pictures = createWeekPictures({ lite: phone });
cabin.setPictures((index) => pictures.texture(index));
const inScene = (root: THREE.Object3D, background: number) => {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(background);
  scene.add(root);
  return scene;
};
const cabinWorld = inScene(cabin.root, 0x14111c);
const metroWorld = inScene(metro.root, 0x0d0b12);

let part: 'flight' | 'metro' = query.get('scene') === 'metro' ? 'metro' : 'flight';
const flight = newFlight({ seed, moments, present });
const ride = newMetro({ seed, present });
const cards = cardsFor(present, moments, facts, seed);

let drawn = chooseMoments(moments, { seed, present });
pictures.prepare(drawn);

const overlay = createHomewardOverlay(document.body, {
  me,
  onBeat: (press) => overlay.hit(flightBeat(flight, me, press) ? 'good' : 'miss'),
  onLeave: () => void leaveTrain(ride, me),
  onLastWord: (word) => say(me, word),
});

function say(id: CharacterId, word: LastWord) {
  if (lastWord(ride, id, word) && word.kind === 'emote') metro.emote(id, word.emote);
}

const rand = mulberry32(seed + 7);
// Each friend's press of each beat, s off it; null for a miss.
const presses = new Map(present.map((id) => [id, Array.from({ length: TURBULENCE_BEATS }, () => (rand() < 0.85 ? rand() * 0.24 - 0.12 : null))]));
const tried = new Set<string>();
// A place of his own for each, clear of the door; a stroll stays near enough to it that nobody comes within 0.8 m of another.
const PLACES = [-1.75, 1.75, -3.1, 3.1, -4.45, 4.45];
const STROLL = 0.25;
const walkers = new Map(present.map((id, i) => [id, { home: PLACES[i]!, x: PLACES[i]!, to: PLACES[i]!, wait: 2 + rand() * 6, yaw: 0, moving: false }]));
let stop = { id: null as CharacterId | null, speak: 0, leave: 0, spoken: false };

const keys = new Set<string>();
const typing = (target: EventTarget | null) => target instanceof HTMLInputElement || target instanceof HTMLSelectElement;
addEventListener('keydown', (e) => {
  if (typing(e.target)) return;
  keys.add(e.code);
  const emote = EMOTES[['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code)];
  if (emote && part === 'metro' && canMeet(ride, me, me)) {
    say(me, { kind: 'emote', emote });
    metro.emote(me, emote);
  }
  if (e.code === 'KeyH') panel.hidden = !panel.hidden;
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

// Just over Luiz's head and name, on the screen.
function aboveLuiz(): { x: number; y: number } | undefined {
  const luiz = cabin.root.getObjectByName('friend-luiz');
  if (!luiz) return undefined;
  const point = luiz.getWorldPosition(new THREE.Vector3());
  point.y += 2.3;
  point.project(cabin.camera);
  return { x: (point.x + 1) / 2, y: (1 - point.y) / 2 };
}

function stepFlightBots(seconds: number, all: boolean) {
  if (flightView(flight).part === 'turbulence') {
    for (const id of present) {
      if (id === me && !all) continue;
      presses.get(id)!.forEach((off, beat) => {
        const at = TURBULENCE_LEAD + beat * TURBULENCE_PERIOD;
        if (off === null || tried.has(`${id}:${beat}`) || flight.t < at + off || flight.t > at + 0.9) return;
        tried.add(`${id}:${beat}`);
        flightBeat(flight, id, { beat, off });
      });
    }
  }
  const effects = stepFlight(flight, seconds, present);
  cabin.react(effects);
  for (const e of effects) {
    if (e.kind === 'coffee') overlay.say(`Luiz: “${e.line}”`, aboveLuiz());
    if (e.kind === 'part' && e.part === 'lookback' && JSON.stringify(flight.pictures) !== JSON.stringify(drawn)) {
      drawn = flightView(flight).pictures;
      pictures.prepare(drawn);
    }
  }
  if (flight.done) {
    part = 'metro';
    overlay.hide();
  }
}

function stepMetroBots(seconds: number, all: boolean) {
  for (const [id, w] of walkers) {
    const played = id === me && !all;
    let go = 0;
    if (played) go = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
    else {
      w.wait -= seconds;
      if (w.wait <= 0) {
        w.wait = 5 + rand() * 7;
        w.to = w.home + (rand() * 2 - 1) * STROLL;
      }
      if (Math.abs(w.to - w.x) > 0.02) go = Math.max(-1, Math.min(1, (w.to - w.x) / Math.max(seconds * 0.6, 1e-6)));
    }
    const speed = played ? 2.2 : 0.6;
    w.x = Math.max(-5.5, Math.min(5.5, w.x + go * speed * seconds));
    w.moving = go !== 0;
    w.yaw = (Math.sign(go) * Math.PI) / 2;
  }
  const effects = stepMetro(ride, seconds);
  metro.react(effects);
  const current = ride.phase === 'open' ? ride.current : null;
  if (current !== stop.id) {
    const speak = 4 + rand() * 2;
    stop = { id: current, speak, leave: speak + 3 + rand() * 3, spoken: false };
  }
  if (current && (current !== me || all)) {
    if (!stop.spoken && ride.t >= stop.speak) {
      stop.spoken = true;
      say(current, rand() < 0.3 ? { kind: 'emote', emote: 'wave' } : { kind: 'phrase', text: LAST_PHRASES[current] });
    }
    if (ride.t >= stop.leave) leaveTrain(ride, current);
  }
}

const advance = (seconds: number, all: boolean) => (part === 'flight' ? stepFlightBots(seconds, all) : stepMetroBots(seconds, all));

const end = document.querySelector<HTMLElement>('#demo-end')!;
end.querySelector('button')!.addEventListener('click', () => location.reload());

const size = new THREE.Vector2();
let wasGone = false;
// The scenes and what is written over them, brought up to the rules.
function show(seconds: number) {
  const [w, h] = [innerWidth, innerHeight];
  if (size.x !== w || size.y !== h) renderer.setSize(w, h);
  size.set(w, h);
  if (part === 'flight') {
    const view = flightView(flight);
    cabin.update(view, seconds, w / h);
    overlay.flight(view, seconds);
    return;
  }
  const view = metroView(ride);
  const gone = ride.gone.includes(me);
  const figures: MetroFigure[] = present
    .filter((id) => (gone ? id === me : canMeet(ride, me, id)))
    .map((id) => {
      const walker = walkers.get(id)!;
      return { id, x: walker.x, yaw: walker.yaw, moving: walker.moving };
    });
  metro.update({ view, figures, gone }, seconds, w / h);
  if (!gone) overlay.metro(view, cards.find((c) => c.friend === view.current) ?? null);
  else if (!wasGone) overlay.hide();
  wasGone = gone;
  overlay.white(metro.white);
  end.hidden = !(gone && metro.white >= 1);
}

function render() {
  if (part === 'flight') renderer.render(cabinWorld, cabin.camera);
  else renderer.render(metroWorld, metro.camera);
}

// One frame's work; the counts are of everything drawn in it.
function frame(seconds: number) {
  renderer.info.reset();
  counted.draws = counted.triangles = counted.renders = 0;
  pictures.step(renderer);
  show(seconds);
  render();
}

const STEP = 1 / 30;
for (let t = 0; t < Number(query.get('at') ?? 0); t += STEP) {
  advance(STEP, true);
  show(STEP);
}

let last = performance.now();
const loop = (now: number) => {
  const seconds = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  advance(seconds, allBots);
  frame(seconds);
  requestAnimationFrame(loop);
};

const demo = {
  cabin, metro, overlay, renderer,
  // Plays on with bots for everyone, then draws once. `peak` is the most of any frame on the way that made a picture, and of the last one.
  play(seconds: number) {
    const peak = { draws: 0, triangles: 0 };
    const note = () => {
      peak.draws = Math.max(peak.draws, counted.draws);
      peak.triangles = Math.max(peak.triangles, counted.triangles);
    };
    for (let t = 0; t < seconds - 1e-9; t += STEP) {
      advance(Math.min(STEP, seconds - t), true);
      renderer.info.reset();
      counted.draws = counted.triangles = counted.renders = 0;
      pictures.step(renderer);
      show(STEP);
      if (counted.renders > 0) {
        render();
        note();
      }
    }
    frame(0);
    note();
    last = performance.now();
    return { draws: counted.draws, triangles: counted.triangles, peak, view: part === 'flight' ? flightView(flight) : metroView(ride) };
  },
  draw: frame,
  state: () => ({ part, flight, ride, me, present, counted: { ...counted } }),
};
Object.assign(window, { homewardDemo: demo });

const panel = document.querySelector<HTMLElement>('#demo-panel')!;
const option = (label: string, key: string, values: readonly (readonly [string, string])[], now: string, apply: (value: string, next: URLSearchParams) => void) => {
  const row = document.createElement('label');
  const select = document.createElement('select');
  for (const [value, text] of values) select.add(new Option(text, value, false, value === now));
  select.addEventListener('change', () => {
    const next = new URLSearchParams(location.search);
    next.delete('at');
    apply(select.value, next);
    location.search = next.toString();
  });
  row.append(label, select);
  panel.append(row);
};
const set = (key: string) => (value: string, next: URLSearchParams) => next.set(key, value);
option('Scene', 'scene', [['flight', 'flight'], ['metro', 'metro']], query.get('scene') ?? 'flight', set('scene'));
option('Friends', 'friends', [1, 2, 3, 4, 5, 6].map((n) => [`${n}`, `${n}`] as const), `${count}`, set('friends'));
option('Me', 'me', CHARACTER_IDS.map((id) => [id, id] as const), me, set('me'));
option('Jump to', 'jump', [['', '—'], ['flight:0', 'turbulence'], ['flight:45', 'look back'], ['flight:120', 'landing'], ...present.map((_, i) => [`metro:${10 + i * 24}`, `stop ${i + 1}`] as const)], '', (value, next) => {
  const [scene, at] = value.split(':');
  next.set('scene', scene!);
  next.set('at', at!);
});

show(0);
render();
if (!query.has('still')) requestAnimationFrame(loop);
document.body.dataset.ready = '1';
