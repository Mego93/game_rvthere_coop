import { mulberry32 } from '../../ambient';
import { CHARACTER_IDS, type CharacterId } from '../../characters';
import { CHAT_MAX_LENGTH, EMOTES } from '../../constants';
import { deepFreeze } from '../../math';
import { METRO_CLOSE_SECONDS, METRO_DOORS_SECONDS, METRO_FIRST_STOP_AT, METRO_GRACE_SECONDS, METRO_INSTRUMENTS_MAX, METRO_RETURN_SECONDS, METRO_STOP_EVERY, METRO_WALK_SECONDS } from './constants';
import type { LastWord, MetroEffect, MetroPhase, MetroView } from './types';

export const LAST_PHRASES: Readonly<Record<CharacterId, string>> = deepFreeze({
  sounile: 'I will push our memories to main. Do not merge without me.',
  rafael: 'I love you all. Now, is there anything to eat?',
  nandan: 'You are even better than pizza. Do not tell pizza.',
  alexander: 'I spent everything this week. Best purchase ever.',
  luiz: 'One last complaint: it was too short.',
  huu: 'Le mal est fait.',
});

const EPSILON = 1e-6;
const DOORS_OPENING_SECONDS = 0.6;
const EASE_SECONDS = 3;
// Luiz was brought home; Huu needs time at his piano.
const FIRST: readonly CharacterId[] = ['luiz', 'huu'];

export interface Metro {
  seed: number;
  // Random draws made so far, so that the state stays plain.
  draws: number;
  phase: MetroPhase;
  // s into the phase, s since the start, and the s at which the next stop opens.
  t: number;
  clock: number;
  nextAt: number;
  openedAt: number;
  // Stops to come, in order; who is away keeps the place until the stop comes.
  queue: CharacterId[];
  aboard: CharacterId[];
  // Disconnected, and may come back.
  away: CharacterId[];
  // s of `clock` at which a train emptied by disconnections gives up.
  until: number;
  // The last one aboard has got off, with nobody away who could still come back.
  over: boolean;
  // Gone for good.
  gone: CharacterId[];
  current: CharacterId | null;
  walked: boolean;
  stopsDone: number;
  lastWord: LastWord | null;
  taxi: boolean;
}

function draw(metro: Metro, count: number): number {
  metro.draws += 1;
  return Math.floor(mulberry32((metro.seed ^ Math.imul(metro.draws, 0x9e3779b1)) >>> 0)() * count);
}

export function newMetro({ seed, present }: { seed: number; present: readonly CharacterId[] }): Metro {
  const aboard = CHARACTER_IDS.filter((id) => present.includes(id));
  const metro: Metro = {
    seed, draws: 0, phase: 'ride', t: 0, clock: 0, nextAt: METRO_FIRST_STOP_AT, openedAt: 0, queue: [], aboard, away: [], until: 0, over: false, gone: [],
    current: null, walked: false, stopsDone: 0, lastWord: null, taxi: !present.includes('luiz'),
  };
  const others = aboard.filter((id) => !FIRST.includes(id));
  metro.queue.push(...FIRST.filter((id) => aboard.includes(id)));
  while (others.length > 0) metro.queue.push(...others.splice(draw(metro, others.length), 1));
  return metro;
}

// Still on the train or at its open doors.
const near = (metro: Metro, id: CharacterId): boolean => !metro.gone.includes(id) && (metro.aboard.includes(id) || metro.current === id);

const instruments = (metro: Metro): number => Math.min(METRO_INSTRUMENTS_MAX, Math.max(0, CHARACTER_IDS.filter((id) => near(metro, id)).length - 1));

function go(metro: Metro, phase: MetroPhase) {
  metro.phase = phase;
  metro.t = 0;
}

// s until the phase ends by itself.
function wait(metro: Metro): number {
  if (metro.phase === 'ride') {
    if (metro.aboard.length > 0) return Math.max(0, metro.nextAt - metro.clock);
    return metro.away.length === 0 ? 0 : Math.max(0, metro.until - metro.clock);
  }
  if (metro.phase === 'done') return Infinity;
  const length = metro.phase === 'open' ? METRO_DOORS_SECONDS : metro.phase === 'walking' ? METRO_WALK_SECONDS : METRO_CLOSE_SECONDS;
  return Math.max(0, length - metro.t);
}

function turn(metro: Metro, out: MetroEffect[]) {
  if (metro.phase === 'ride') {
    if (metro.aboard.length === 0) {
      go(metro, 'done');
      out.push({ kind: 'done' });
      return;
    }
    // A stop that comes while its friend is away is dropped.
    while (!metro.aboard.includes(metro.queue[0]!)) metro.queue.shift();
    metro.current = metro.queue.shift()!;
    metro.lastWord = null;
    metro.openedAt = metro.clock;
    metro.nextAt += METRO_STOP_EVERY;
    go(metro, 'open');
    out.push({ kind: 'arrive', id: metro.current });
  } else if (metro.phase === 'open') {
    metro.walked = true;
    go(metro, 'walking');
  } else if (metro.phase === 'walking') {
    const id = metro.current!;
    metro.aboard = metro.aboard.filter((other) => other !== id);
    metro.over = metro.aboard.length === 0 && metro.away.length === 0;
    // Those away are waited for as when the last ones aboard drop.
    if (metro.aboard.length === 0) metro.until = metro.clock + METRO_GRACE_SECONDS;
    go(metro, 'closing');
    out.push({ kind: 'out', id, walked: metro.walked });
  } else {
    const id = metro.current!;
    if (!metro.gone.includes(id)) metro.gone.push(id);
    metro.current = null;
    metro.lastWord = null;
    metro.stopsDone += 1;
    go(metro, 'ride');
    out.push({ kind: 'cut', id, aboard: CHARACTER_IDS.filter((other) => metro.aboard.includes(other)) }, { kind: 'instruments', left: instruments(metro) });
    if (metro.aboard.length === 0 && (metro.over || metro.away.length === 0)) {
      go(metro, 'done');
      out.push({ kind: 'done' });
    }
  }
}

export function stepMetro(metro: Metro, dt: number): MetroEffect[] {
  const out: MetroEffect[] = [];
  if (!(dt > 0)) return out;
  let left = dt;
  for (;;) {
    const next = wait(metro);
    if (next > left + EPSILON) break;
    metro.t += next;
    metro.clock += next;
    left = Math.max(0, left - next);
    turn(metro, out);
  }
  metro.t += left;
  metro.clock += left;
  return out;
}

export function leaveTrain(metro: Metro, id: CharacterId): boolean {
  if (metro.phase !== 'open' || metro.current !== id) return false;
  metro.walked = false;
  go(metro, 'walking');
  return true;
}

export function lastWord(metro: Metro, id: CharacterId, word: LastWord): boolean {
  if ((metro.phase !== 'open' && metro.phase !== 'walking') || metro.current !== id || metro.gone.includes(id)) return false;
  if (word?.kind === 'emote') {
    if (!EMOTES.includes(word.emote)) return false;
    metro.lastWord = { kind: 'emote', emote: word.emote };
    return true;
  }
  if ((word?.kind !== 'phrase' && word?.kind !== 'chat') || typeof word.text !== 'string') return false;
  const text = word.text.trim();
  if (text.length === 0 || text.length > CHAT_MAX_LENGTH) return false;
  metro.lastWord = { kind: word.kind, text };
  return true;
}

// Luiz goes first among those to come, Huu first after him, anybody else at random after both.
function seat(metro: Metro, id: CharacterId) {
  const after = metro.queue.reduce((last, other, i) => (FIRST.includes(other) ? i + 1 : last), 0);
  const place = id === 'luiz' ? 0 : id === 'huu' ? (metro.queue[0] === 'luiz' ? 1 : 0) : after + draw(metro, metro.queue.length - after + 1);
  metro.queue.splice(place, 0, id);
}

export function joinMetro(metro: Metro, id: CharacterId): 'train' | 'street' {
  if (metro.phase === 'done' || metro.over || metro.gone.includes(id)) return 'street';
  if (metro.phase === 'closing' && metro.current === id) return 'street';
  if (near(metro, id)) return 'train';
  const back = metro.away.includes(id);
  if (metro.aboard.length === 0) {
    if (!back) return 'street';
    metro.nextAt = Math.max(metro.nextAt, metro.clock + METRO_RETURN_SECONDS);
  }
  metro.away = metro.away.filter((other) => other !== id);
  metro.aboard.push(id);
  if (!metro.queue.includes(id)) seat(metro, id);
  if (id === 'luiz' && !back) metro.taxi = false;
  return 'train';
}

export function quitMetro(metro: Metro, id: CharacterId): void {
  if (!near(metro, id)) return;
  const was = metro.aboard.includes(id);
  metro.aboard = metro.aboard.filter((other) => other !== id);
  if (was && metro.aboard.length === 0) metro.until = metro.clock + METRO_GRACE_SECONDS;
  if (metro.current !== id) {
    metro.away.push(id);
    return;
  }
  // Gone at once; the next step closes the doors.
  metro.gone.push(id);
  go(metro, 'closing');
  metro.t = METRO_CLOSE_SECONDS;
}

export const canMeet = (metro: Metro, a: CharacterId, b: CharacterId): boolean => near(metro, a) && near(metro, b);

const ease = (x: number): number => {
  const k = Math.min(1, Math.max(0, x));
  return k * k * (3 - 2 * k);
};

function speed(metro: Metro): number {
  if (metro.phase !== 'ride' && metro.phase !== 'done') return 0;
  const up = metro.stopsDone === 0 && metro.phase === 'ride' ? 1 : ease(metro.t / EASE_SECONDS);
  const down = metro.phase === 'done' || metro.aboard.length === 0 ? 1 : ease((metro.nextAt - metro.clock) / EASE_SECONDS);
  return Math.min(up, down);
}

function doors(metro: Metro): number {
  if (metro.phase === 'open' || metro.phase === 'walking') return Math.min(1, (metro.clock - metro.openedAt) / DOORS_OPENING_SECONDS);
  return metro.phase === 'closing' ? Math.max(0, 1 - metro.t / METRO_CLOSE_SECONDS) : 0;
}

export function metroView(metro: Metro): MetroView {
  return {
    phase: metro.phase,
    t: metro.t,
    left: metro.phase === 'open' ? Math.max(0, METRO_DOORS_SECONDS - metro.t) : 0,
    current: metro.current,
    aboard: CHARACTER_IDS.filter((id) => metro.aboard.includes(id)),
    doors: doors(metro),
    speed: speed(metro),
    stopsDone: metro.stopsDone,
    stopsTotal: metro.stopsDone + metro.queue.filter((id) => metro.aboard.includes(id)).length + (metro.current === null ? 0 : 1),
    lastWord: metro.lastWord && { ...metro.lastWord },
    instruments: instruments(metro),
    taxi: metro.taxi,
  };
}
