import { CHARACTER_IDS, type CharacterId } from '../characters';
import { beatPlausible, type BeatPress } from './beat';
import {
  ALONE_COLD_SECONDS, BEAT_LATE_SECONDS, BEAT_WINDOW, CALMS_MAX, CALM_HEALTH, CALM_RUN, COLD_HEALTH, MASSAGE_ARRIVAL_HEALTH, MASSAGE_ARRIVAL_SECONDS,
  MASSAGE_MISS_HEALTH, RESCUE_HEALTH, RESCUE_SECONDS, RESCUE_SHARE, SONG_BEAT_SECONDS, SONG_SECONDS, TEA_SECONDS, WAKE_REST_SECONDS, YELL_GAP_SECONDS, YELL_MISSES,
} from './constants';
import { massageSong, type Lane, type SongMove } from './massageSong';

export type MassagePart = 'arrival' | 'song' | 'tea';

// s of the song at which each section begins; a friend who joins plays from the next one.
const SECTIONS = [0, 40, 100, 175, 190, 225, SONG_SECONDS];
const BREATH = { from: 175, to: 190 };
const HEALTH_MAX = 100;
const EPSILON = 1e-6;

export interface MassageFriend {
  table: number;
  health: number;
  out: boolean;
  // s of the song from which moves are asked of him.
  from: number;
  // Moves hit and not yet past, and the first move of the song not yet judged.
  hits: Set<number>;
  next: number;
  good: number;
  asked: number;
  run: number;
  longest: number;
  misses: number;
  calmRun: number;
  yells: number;
  yelledAt: number;
  faints: number;
  // The beat of the last stray press that cost health.
  stray: number;
}

export interface Massage {
  late: boolean;
  song: SongMove[];
  part: MassagePart;
  // s into the part.
  t: number;
  done: boolean;
  friends: Partial<Record<CharacterId, MassageFriend>>;
  // Who was present at the last step.
  present: CharacterId[];
  calms: number;
  // The run that wakes whoever is out, from the last faint: the s left to count and the moves of the others in it.
  rescue: { from: number; left: number; until: number | null; good: number; asked: number } | null;
  // s left before the cold water wakes a friend playing alone, and whether it has once.
  alone: number | null;
  aloneUsed: boolean;
  lost: boolean;
  effects: MassageEffect[];
}

export type MassageEffect =
  | { kind: 'pay'; id: CharacterId }
  | { kind: 'yell'; id: CharacterId; neighbours: CharacterId[]; at: number }
  | { kind: 'calm' }
  | { kind: 'faint'; id: CharacterId }
  // `penalty`: the cold water costs happiness.
  | { kind: 'wake'; id: CharacterId; cold: boolean; penalty: boolean }
  | { kind: 'lost' | 'songEnd' | 'done' };

export interface MassageView {
  part: MassagePart;
  // s of the part left, whole.
  left: number;
  // s of the song gone by, to hundredths.
  time: number;
  late: boolean;
  friends: Partial<Record<CharacterId, { table: number; health: number; out: boolean; from: number; yells: number }>>;
  calms: number;
  // The run that wakes: the good moves of the others out of those asked, and the s left to count.
  rescue?: { out: CharacterId[]; good: number; asked: number; left: number };
  // The board at the tea.
  result?: MassageResult;
}

export interface MassageResult {
  // Good moves over moves asked, everyone present together.
  score: number;
  friends: Partial<Record<CharacterId, { longest: number; yells: number; faints: number }>>;
  relaxed: CharacterId | null;
  loudest: CharacterId | null;
}

export const newMassage = (late: boolean): Massage => ({
  late, song: massageSong(late), part: 'arrival', t: 0, done: false, friends: {}, present: [], calms: 0, rescue: null, alone: null, aloneUsed: false, lost: false, effects: [],
});

export const songTime = (m: Massage): number | null => (m.part === 'song' ? m.t : null);

const timeOf = (move: SongMove) => move.beat * SONG_BEAT_SECONDS;

// A table for a friend who has none yet; one who comes back keeps his place, health and counts.
export function joinMassage(m: Massage, id: CharacterId, health: number): void {
  const known = m.friends[id];
  if (known) {
    // Nothing of the time he was away is asked of him.
    if (!m.present.includes(id) && m.part === 'song') skip(m, known, m.t);
    return;
  }
  const taken = new Set(Object.values(m.friends).map((friend) => friend.table));
  let table = 0;
  while (taken.has(table)) table += 1;
  const from = m.part === 'arrival' ? 0 : m.part === 'song' ? SECTIONS.find((at) => at > m.t)! : SONG_SECONDS;
  const next = m.song.findIndex((move) => timeOf(move) >= from - EPSILON);
  m.friends[id] = {
    table, health: Math.max(health, MASSAGE_ARRIVAL_HEALTH), out: false, from, hits: new Set(), next: next < 0 ? m.song.length : next,
    good: 0, asked: 0, run: 0, longest: 0, misses: 0, calmRun: 0, yells: 0, yelledAt: -Infinity, faints: 0, stray: -1,
  };
  m.effects.push({ kind: 'pay', id });
}

function skip(m: Massage, friend: MassageFriend, to: number) {
  while (friend.next < m.song.length && timeOf(m.song[friend.next]!) < to - EPSILON) friend.next += 1;
  friend.from = Math.max(friend.from, to);
}

const friendsOf = (m: Massage) => CHARACTER_IDS.flatMap((id) => (m.friends[id] ? [{ id, friend: m.friends[id] }] : []));
const here = (m: Massage) => friendsOf(m).filter(({ id }) => m.present.includes(id)).sort((a, b) => a.friend.table - b.friend.table);
const asks = (friend: MassageFriend, at: number) => !friend.out && at >= friend.from - EPSILON;

// A good or missed move of a friend who is awake counts for the run that wakes, when it fell in it.
function inRun(m: Massage, at: number, good: boolean) {
  const run = m.rescue;
  if (!run || at < run.from - EPSILON || (run.until !== null && at > run.until + EPSILON)) return;
  run.asked += 1;
  if (good) run.good += 1;
}

function hurt(m: Massage, id: CharacterId, friend: MassageFriend) {
  friend.health = Math.max(0, friend.health - MASSAGE_MISS_HEALTH);
  if (friend.health > 0 || friend.out) return;
  friend.out = true;
  friend.faints += 1;
  friend.misses = 0;
  friend.calmRun = 0;
  friend.run = 0;
  m.effects.push({ kind: 'faint', id });
  m.rescue = { from: m.t, left: RESCUE_SECONDS, until: null, good: 0, asked: 0 };
}

// What is decided the moment a friend faints or leaves: whether anyone is left awake.
function everyoneOut(m: Massage, fainted: boolean) {
  const friends = here(m);
  if (friends.length === 0 || m.lost || !friends.every(({ friend }) => friend.out)) return;
  if (!fainted) {
    if (m.alone === null) wakeAll(m, true, true);
    return;
  }
  if (friends.length === 1 && !m.aloneUsed) {
    m.aloneUsed = true;
    m.alone = ALONE_COLD_SECONDS;
    m.rescue = null;
    return;
  }
  m.lost = true;
  m.effects.push({ kind: 'lost' });
}

function wakeAll(m: Massage, cold: boolean, penalty: boolean) {
  for (const { id, friend } of friendsOf(m)) {
    if (!friend.out) continue;
    friend.out = false;
    friend.health = cold ? COLD_HEALTH : RESCUE_HEALTH;
    skip(m, friend, m.t + WAKE_REST_SECONDS);
    m.effects.push({ kind: 'wake', id, cold, penalty });
  }
  m.rescue = null;
  m.alone = null;
}

function yell(m: Massage, id: CharacterId, friend: MassageFriend) {
  if (friend.misses < YELL_MISSES || friend.out || m.t - friend.yelledAt < YELL_GAP_SECONDS - EPSILON) return;
  friend.misses = 0;
  friend.yells += 1;
  friend.yelledAt = m.t;
  const row = here(m);
  const at = row.findIndex((entry) => entry.id === id);
  m.effects.push({ kind: 'yell', id, neighbours: [row[at - 1], row[at + 1]].flatMap((entry) => (entry ? [entry.id] : [])), at: m.t });
}

export function pressMove(m: Massage, id: CharacterId, lane: Lane, press: BeatPress): boolean {
  const friend = m.friends[id];
  const at = press.beat * SONG_BEAT_SECONDS;
  if (m.part !== 'song' || m.lost || !friend || !m.present.includes(id) || !Number.isInteger(press.beat) || press.beat < 0 || !beatPlausible({ beat: press.beat, off: 0 }, at, m.t) || !asks(friend, at)) return false;
  const index = m.song.findIndex((move) => move.beat === press.beat && move.lane === lane);
  if (index < 0) {
    if (friend.stray === press.beat) return false;
    friend.stray = press.beat;
    hurt(m, id, friend);
    everyoneOut(m, friend.out);
    return true;
  }
  // Badly timed for a move that is due: the move is left to be missed.
  if (Math.abs(press.off) > BEAT_WINDOW + EPSILON || index < friend.next || friend.hits.has(index)) return false;
  friend.hits.add(index);
  friend.good += 1;
  friend.asked += 1;
  friend.run += 1;
  friend.calmRun += 1;
  friend.misses = 0;
  friend.longest = Math.max(friend.longest, friend.run);
  inRun(m, at, true);
  return true;
}

function judge(m: Massage) {
  for (const { id, friend } of here(m)) {
    while (friend.next < m.song.length && m.t > timeOf(m.song[friend.next]!) + BEAT_LATE_SECONDS + EPSILON) {
      const index = friend.next++;
      const at = timeOf(m.song[index]!);
      if (friend.hits.delete(index) || !asks(friend, at)) continue;
      friend.asked += 1;
      friend.run = 0;
      friend.calmRun = 0;
      friend.misses += 1;
      inRun(m, at, false);
      hurt(m, id, friend);
      yell(m, id, friend);
    }
  }
}

function calm(m: Massage) {
  const awake = here(m).filter(({ friend }) => !friend.out);
  if (m.calms >= CALMS_MAX || awake.length === 0 || !awake.every(({ friend }) => friend.calmRun >= CALM_RUN)) return;
  m.calms += 1;
  for (const { friend } of awake) {
    friend.calmRun = 0;
    friend.health = Math.min(HEALTH_MAX, friend.health + CALM_HEALTH);
  }
  m.effects.push({ kind: 'calm' });
}

function stepRescue(m: Massage, dt: number) {
  if (m.alone !== null) {
    m.alone -= dt;
    if (m.alone <= EPSILON) wakeAll(m, true, false);
    return;
  }
  const run = m.rescue;
  if (!run) return;
  if (run.until === null) {
    if (m.t <= BREATH.from || m.t > BREATH.to) run.left -= dt;
    if (run.left > EPSILON) return;
    run.left = 0;
    run.until = m.t;
  } else if (m.t > run.until + BEAT_LATE_SECONDS + EPSILON) {
    const rescued = run.asked > 0 && run.good / run.asked >= RESCUE_SHARE - EPSILON;
    wakeAll(m, !rescued, !rescued);
  }
}

export function stepMassage(m: Massage, present: readonly CharacterId[], dt: number, _rand: () => number): MassageEffect[] {
  m.present = [...present];
  if (!m.done && !m.lost) {
    m.t += dt;
    if (m.part === 'arrival') {
      if (m.t >= MASSAGE_ARRIVAL_SECONDS - EPSILON) [m.part, m.t] = ['song', 0];
    } else if (m.part === 'song') {
      const out = () => here(m).filter(({ friend }) => friend.out).length;
      const before = out();
      judge(m);
      calm(m);
      everyoneOut(m, out() > before);
      if (!m.lost) stepRescue(m, dt);
      if (!m.lost && m.t >= SONG_SECONDS - EPSILON) {
        wakeAll(m, true, true);
        [m.part, m.t] = ['tea', 0];
        m.effects.push({ kind: 'songEnd' });
      }
    } else if (m.t >= TEA_SECONDS - EPSILON) {
      m.done = true;
      m.effects.push({ kind: 'done' });
    }
  }
  return m.effects.splice(0);
}

const PART_SECONDS: Record<MassagePart, number> = { arrival: MASSAGE_ARRIVAL_SECONDS, song: SONG_SECONDS, tea: TEA_SECONDS };

export function massageView(m: Massage): MassageView {
  const run = m.rescue;
  return {
    part: m.part,
    left: Math.max(0, Math.ceil(PART_SECONDS[m.part] - m.t - EPSILON)),
    time: m.part === 'song' ? Math.round(m.t * 100) / 100 : m.part === 'arrival' ? 0 : SONG_SECONDS,
    late: m.late,
    friends: Object.fromEntries(friendsOf(m).map(({ id, friend }) => [id, { table: friend.table, health: friend.health, out: friend.out, from: Math.round(friend.from * 100) / 100, yells: friend.yells }])),
    calms: m.calms,
    ...(m.part === 'tea' ? { result: massageResult(m) } : {}),
    ...(run ? { rescue: { out: friendsOf(m).filter(({ friend }) => friend.out).map(({ id }) => id), good: run.good, asked: run.asked, left: Math.max(0, Math.ceil(run.left - EPSILON)) } } : {}),
  };
}

export function massageResult(m: Massage, present: readonly CharacterId[] = m.present): MassageResult {
  const row = friendsOf(m).filter(({ id }) => present.includes(id)).sort((a, b) => a.friend.table - b.friend.table);
  const asked = row.reduce((sum, { friend }) => sum + friend.asked, 0);
  // A tie goes to the first in table order.
  const best = (of: (friend: MassageFriend) => number) => row.reduce<(typeof row)[number] | null>((top, entry) => (of(entry.friend) > (top ? of(top.friend) : 0) ? entry : top), null)?.id ?? null;
  return {
    score: asked > 0 ? row.reduce((sum, { friend }) => sum + friend.good, 0) / asked : 0,
    friends: Object.fromEntries(row.map(({ id, friend }) => [id, { longest: friend.longest, yells: friend.yells, faints: friend.faints }])),
    relaxed: best((friend) => friend.longest),
    loudest: best((friend) => friend.yells),
  };
}
