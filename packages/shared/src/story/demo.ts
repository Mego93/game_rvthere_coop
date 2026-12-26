import type { CharacterId } from '../characters';
import {
  BUG_FIRST, BUG_LAST, BUG_SECONDS, CLAP_WANTED, CRASH_SECONDS, DEMO_BOARD_SECONDS, DEMO_NOTICE, DEMO_SECONDS, TIP_ARRIVAL_SECONDS, TIP_GESTURES, VOTE_SECONDS,
} from './constants';
import type { TipGesture } from './dinner';

export const DEMO_PHASES = Object.freeze(['notice', 'show', 'vote', 'board'] as const);
export type DemoPhase = (typeof DEMO_PHASES)[number];

export interface DemoView {
  phase: DemoPhase;
  presenter: CharacterId | null;
  // Whole s: left of the notice, the vote or the board, gone by in a show.
  t: number;
  order: CharacterId[];
  // The bug on screen; `id` rises with each, and `excuse` is the button that flashes.
  bug: { id: number; excuse: TipGesture } | null;
  // The screen stands still after a missed bug.
  frozen: boolean;
  scores: Partial<Record<CharacterId, number>>;
  claps: Partial<Record<CharacterId, number>>;
  boos: Partial<Record<CharacterId, number>>;
  // Voter to the friend voted for.
  votes: Partial<Record<CharacterId, CharacterId>>;
  winners: CharacterId[];
}

export interface Demo {
  phase: DemoPhase;
  // s into the phase, or into the show on stage.
  t: number;
  order: CharacterId[];
  index: number;
  progress: Partial<Record<CharacterId, number>>;
  // When the bugs of this show appear, how many have, and the one on screen.
  times: number[];
  shown: number;
  bug: { id: number; excuse: TipGesture; age: number } | null;
  bugs: number;
  // s the screen still stands frozen.
  frozen: number;
  answered: number;
  scores: Partial<Record<CharacterId, number>>;
  claps: Partial<Record<CharacterId, number>>;
  boos: Partial<Record<CharacterId, number>>;
  // Claps per friend in this show, and s since each friend's last noise of each kind.
  clapped: Partial<Record<CharacterId, number>>;
  quiet: Map<string, number>;
  votes: Partial<Record<CharacterId, CharacterId>>;
  winners: CharacterId[];
}

export type DemoEffect =
  | { kind: 'due' }
  | { kind: 'bug' }
  | { kind: 'crash' }
  // `friends` clapped enough for him.
  | { kind: 'applause'; presenter: CharacterId; friends: number }
  | { kind: 'result'; winners: CharacterId[] }
  | { kind: 'over' };

const EPSILON = 1e-6;

export const newDemo = (): Demo => ({
  phase: 'notice', t: 0, order: [], index: 0, progress: {}, times: [], shown: 0, bug: null, bugs: 0, frozen: 0, answered: 0,
  scores: {}, claps: {}, boos: {}, clapped: {}, quiet: new Map(), votes: {}, winners: [],
});

const bugCount = (percent: number): number => (percent >= 100 ? 1 : percent >= 75 ? 2 : percent >= 50 ? 3 : 4);
const bugTimes = (count: number): number[] => Array.from({ length: count }, (_, i) => (count === 1 ? BUG_FIRST : BUG_FIRST + ((BUG_LAST - BUG_FIRST) * i) / (count - 1)));
const presenterOf = (d: Demo): CharacterId | null => (d.phase === 'show' ? (d.order[d.index] ?? null) : null);

function stage(d: Demo): void {
  const count = bugCount(d.progress[d.order[d.index]!] ?? 0);
  Object.assign(d, { t: 0, times: bugTimes(count), shown: 0, bug: null, frozen: 0, answered: 0, clapped: {} });
}

export function startDemo(d: Demo, present: readonly CharacterId[], progress: Partial<Record<CharacterId, number>>, random: () => number): void {
  const order: CharacterId[] = present.filter((id) => id !== 'huu');
  for (let i = order.length - 1; i > 0; i--) {
    const at = Math.min(i, Math.floor(random() * (i + 1)));
    [order[i], order[at]] = [order[at]!, order[i]!];
  }
  if (present.includes('huu')) order.push('huu');
  Object.assign(d, { phase: 'show', order, index: 0, progress: { ...progress } });
  stage(d);
}

const miss = (d: Demo): void => {
  d.bug = null;
  d.frozen = CRASH_SECONDS;
};

function win(d: Demo, present: readonly CharacterId[], out: DemoEffect[]): void {
  const candidates = d.order.filter((id) => present.includes(id));
  const count = (id: CharacterId) => Object.values(d.votes).filter((vote) => vote === id).length;
  const rank = (id: CharacterId) => count(id) * 1000 + (d.scores[id] ?? 0);
  const best = Math.max(...candidates.map(rank));
  d.winners = candidates.filter((id) => rank(id) === best);
  Object.assign(d, { phase: 'board', t: 0 });
  out.push({ kind: 'result', winners: [...d.winners] });
}

export function stepDemo(d: Demo, dt: number, present: readonly CharacterId[], random: () => number): DemoEffect[] {
  const out: DemoEffect[] = [];
  d.t += dt;
  for (const [key, since] of d.quiet) d.quiet.set(key, since + dt);
  if (d.phase === 'notice') {
    if (d.t >= DEMO_NOTICE - EPSILON) out.push({ kind: 'due' });
  } else if (d.phase === 'show') {
    const presenter = d.order[d.index]!;
    if (d.frozen > 0) d.frozen = d.frozen - dt > EPSILON ? d.frozen - dt : 0;
    if (d.bug) {
      d.bug.age += dt;
      // An answer sent in time may still be on its way.
      if (d.bug.age >= TIP_ARRIVAL_SECONDS - EPSILON) {
        miss(d);
        out.push({ kind: 'crash' });
      }
    }
    if (d.shown < d.times.length && d.t >= d.times[d.shown]! - EPSILON) {
      d.shown += 1;
      d.bugs += 1;
      d.bug = { id: d.bugs, excuse: TIP_GESTURES[Math.min(TIP_GESTURES.length - 1, Math.floor(random() * TIP_GESTURES.length))]!, age: 0 };
      out.push({ kind: 'bug' });
    }
    if (d.t < DEMO_SECONDS - EPSILON) return out;
    d.scores[presenter] = Math.round((d.progress[presenter] ?? 0) / 2 + (50 * d.answered) / d.times.length);
    const friends = present.filter((id) => id !== presenter && (d.clapped[id] ?? 0) >= CLAP_WANTED).length;
    out.push({ kind: 'applause', presenter, friends });
    d.index += 1;
    if (d.index < d.order.length) stage(d);
    else Object.assign(d, { phase: 'vote', t: 0, bug: null, frozen: 0 });
  } else if (d.phase === 'vote') {
    const voters = present.filter((id) => d.order.some((other) => other !== id && present.includes(other)));
    if (present.length <= 1 || voters.every((id) => d.votes[id] !== undefined) || d.t >= VOTE_SECONDS - EPSILON) win(d, present, out);
  } else if (d.t >= DEMO_BOARD_SECONDS - EPSILON) out.push({ kind: 'over' });
  return out;
}

export function excuse(d: Demo, id: CharacterId, choice: TipGesture, took: number): boolean {
  if (presenterOf(d) !== id || !d.bug) return false;
  if (choice === d.bug.excuse && took <= BUG_SECONDS + EPSILON) {
    d.answered += 1;
    d.bug = null;
  } else miss(d);
  return true;
}

export function noise(d: Demo, id: CharacterId, kind: 'clap' | 'boo', present: readonly CharacterId[]): boolean {
  const presenter = presenterOf(d);
  const key = `${kind}:${id}`;
  if (!presenter || id === presenter || !present.includes(id) || (d.quiet.get(key) ?? 1) < 1 - EPSILON) return false;
  d.quiet.set(key, 0);
  const tally = kind === 'clap' ? d.claps : d.boos;
  tally[presenter] = (tally[presenter] ?? 0) + 1;
  if (kind === 'clap') d.clapped[id] = (d.clapped[id] ?? 0) + 1;
  return true;
}

export function vote(d: Demo, voter: CharacterId, target: CharacterId, present: readonly CharacterId[]): boolean {
  if (d.phase !== 'vote' || voter === target || !present.includes(voter) || !present.includes(target) || !d.order.includes(target)) return false;
  d.votes[voter] = target;
  return true;
}

// Who has not shown his game yet is skipped; votes for him are given back.
export function demoLeft(d: Demo, id: CharacterId): void {
  for (const [voter, target] of Object.entries(d.votes)) if (target === id) delete d.votes[voter as CharacterId];
  const at = d.order.indexOf(id);
  if (d.phase !== 'show' || at < d.index) return;
  d.order.splice(at, 1);
  if (at !== d.index) return;
  if (d.index < d.order.length) stage(d);
  else Object.assign(d, { phase: 'vote', t: 0, bug: null, frozen: 0 });
}

export function demoView(d: Demo): DemoView {
  const left = (total: number) => Math.max(0, Math.ceil(total - d.t - EPSILON));
  return {
    phase: d.phase,
    presenter: presenterOf(d),
    t: d.phase === 'notice' ? left(DEMO_NOTICE) : d.phase === 'show' ? Math.floor(d.t + EPSILON) : d.phase === 'vote' ? left(VOTE_SECONDS) : left(DEMO_BOARD_SECONDS),
    order: [...d.order],
    bug: d.bug ? { id: d.bug.id, excuse: d.bug.excuse } : null,
    frozen: d.frozen > 0,
    scores: { ...d.scores },
    claps: { ...d.claps },
    boos: { ...d.boos },
    votes: { ...d.votes },
    winners: [...d.winners],
  };
}
