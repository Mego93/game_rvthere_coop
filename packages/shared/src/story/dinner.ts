import { CHARACTER_IDS, type CharacterId } from '../characters';
import { PALAIS_LUIZ, PALAIS_SEATS } from '../courses/palaisLayout';
import { beatPlausible, type BeatPress } from './beat';
import {
  CLAP_BONUS_MAX, CLAP_NEEDED, DANCE_BEATS, DANCE_FAIR, DANCE_GOOD, DANCE_HAPPINESS, DANCE_LEAD, DANCE_PERIOD, DANCE_SECONDS, DINNER_PARTS, DINNER_PART_SECONDS,
  FINALE_BEATS, FINALE_HAPPINESS, FINALE_LEAD, FINALE_LEVEL_MAX, FINALE_LUIZ_HAPPINESS, FINALE_PERIOD, FINALE_RUN, INVITE_SECONDS,
  SCORE_BONUS, SCORE_FAIR, SCORE_GOOD, TIP_ARRIVAL_SECONDS, TIP_DODGE_SECONDS, TIP_GESTURES, TIP_PRICE, WAVES_MAX, WAVE_TIP_SECONDS,
} from './constants';

export type DinnerPart = (typeof DINNER_PARTS)[number];
export type TipGesture = (typeof TIP_GESTURES)[number];

export interface DinnerFriendView {
  // Dances accepted, good beats over them, dh paid in tips and tips dodged.
  dances: number;
  good: number;
  paid: number;
  dodged: number;
  // What the friend does to get out of the tip being asked, for all to see.
  gesture?: TipGesture;
}

// The dinner as the clients show it. `left` is in s of the part; `beatStartIn` is s until the first beat, negative once they run.
export interface DinnerView {
  part: DinnerPart;
  left: number;
  wave?: { invited: CharacterId[]; accepted: CharacterId[]; beatStartIn: number; period: number; beats: number };
  // `left` is the time to answer in.
  tip?: { asked: CharacterId[]; gesture: TipGesture; left: number };
  finale?: { beatStartIn: number; period: number; beats: number; level: number };
  friends: Partial<Record<CharacterId, DinnerFriendView>>;
  // Nobody plays Luiz: he is a figure at the table.
  luizGuest: boolean;
  score?: { party: number; purse: number; bonus: number };
}

export type DinnerEffect =
  | { kind: 'meal' | 'flash' | 'cake' | 'complain' | 'board' | 'done' }
  | { kind: 'invited' | 'tipPaid' | 'tipDodged' | 'laugh'; id: CharacterId }
  | { kind: 'happiness'; id: CharacterId; amount: number };

interface Friend {
  dances: number;
  good: number;
  paid: number;
  dodged: number;
  gesture?: TipGesture;
  // Beats of the dances he was there to be asked to, and tips asked of him.
  possible: number;
  asked: number;
}

type Beats = Map<CharacterId, Set<number>>;

export interface Dinner {
  rand: () => number;
  // Index into DINNER_PARTS, and s into that part.
  part: number;
  t: number;
  started: boolean;
  done: boolean;
  friends: Partial<Record<CharacterId, Friend>>;
  // Who was invited in this dances part, and how many waves it had.
  invited: Set<CharacterId>;
  waves: number;
  wave: { t: number; invited: CharacterId[]; answered: Set<CharacterId>; accepted: CharacterId[]; closed: boolean; hits: Beats; asked: boolean } | null;
  tip: { t: number; asked: CharacterId[]; gesture: TipGesture; answers: Map<CharacterId, boolean> } | null;
  // Whether this part's table tip has been asked.
  tipped: boolean;
  finale: { hits: Beats; counted: number; run: number; level: number };
  score: { party: number; purse: number; bonus: number } | null;
}

const TABLE_ACTS: readonly DinnerPart[] = ['fire', 'photo', 'candles', 'waiter'];
const isDances = (part: DinnerPart): boolean => part === 'dances1' || part === 'dances2';
const WAVE_SECONDS = INVITE_SECONDS + DANCE_SECONDS + WAVE_TIP_SECONDS;

// Each friend keeps one chair for the evening; the others fill the chairs beside Luiz's marked one.
export function dinnerSeat(id: CharacterId): string {
  if (id === 'luiz') return PALAIS_LUIZ.seat;
  return PALAIS_SEATS.filter((seat) => seat.id !== PALAIS_LUIZ.seat)[CHARACTER_IDS.filter((entry) => entry !== 'luiz').indexOf(id)]!.id;
}

const partSeconds = (part: DinnerPart, present: number): number => (part === 'dances1' || part === 'dances2' ? Math.min(WAVES_MAX, Math.ceil(present / 2)) * WAVE_SECONDS : DINNER_PART_SECONDS[part]);

export const dinnerTimeline = (present: readonly CharacterId[]): { part: DinnerPart; seconds: number }[] => DINNER_PARTS.map((part) => ({ part, seconds: partSeconds(part, present.length) }));

export const newDinner = (rand: () => number): Dinner => ({
  rand, part: 0, t: 0, started: false, done: false, friends: {}, invited: new Set(), waves: 0, wave: null, tip: null, tipped: false, finale: { hits: new Map(), counted: 0, run: 0, level: 0 }, score: null,
});

const friendOf = (d: Dinner, id: CharacterId): Friend => (d.friends[id] ??= { dances: 0, good: 0, paid: 0, dodged: 0, possible: 0, asked: 0 });

export function answerInvite(d: Dinner, id: CharacterId, accept: boolean): boolean {
  const wave = d.wave;
  if (!wave || wave.closed || wave.answered.has(id) || !wave.invited.includes(id)) return false;
  wave.answered.add(id);
  if (accept) {
    wave.accepted.push(id);
    friendOf(d, id).dances += 1;
  }
  return true;
}

function hit(hits: Beats, id: CharacterId, press: BeatPress, lead: number, period: number, beats: number, now: number): boolean {
  if (!Number.isInteger(press.beat) || press.beat < 0 || press.beat >= beats || !beatPlausible(press, lead + press.beat * period, now)) return false;
  const mine = hits.get(id) ?? new Set<number>();
  if (mine.has(press.beat)) return false;
  hits.set(id, mine.add(press.beat));
  return true;
}

const waveBeat = (d: Dinner, id: CharacterId, press: BeatPress, dancing: boolean): boolean =>
  d.wave !== null && d.wave.accepted.includes(id) === dancing && hit(d.wave.hits, id, press, INVITE_SECONDS + DANCE_LEAD, DANCE_PERIOD, DANCE_BEATS, d.wave.t);

export const danceBeat = (d: Dinner, id: CharacterId, press: BeatPress): boolean => waveBeat(d, id, press, true);
export const clapBeat = (d: Dinner, id: CharacterId, press: BeatPress): boolean => waveBeat(d, id, press, false);
export const finaleBeat = (d: Dinner, id: CharacterId, press: BeatPress): boolean => DINNER_PARTS[d.part] === 'finale' && hit(d.finale.hits, id, press, FINALE_LEAD, FINALE_PERIOD, FINALE_BEATS, d.t);

export function chooseGesture(d: Dinner, id: CharacterId, choice: TipGesture, took: number): boolean {
  const tip = d.tip;
  if (!tip || tip.answers.has(id) || !tip.asked.includes(id) || tip.t > TIP_ARRIVAL_SECONDS + 1e-6) return false;
  tip.answers.set(id, choice === tip.gesture && took <= TIP_DODGE_SECONDS + 1e-9);
  friendOf(d, id).gesture = choice;
  return true;
}

function askTip(d: Dinner, asked: CharacterId[]) {
  if (asked.length === 0) return;
  d.tip = { t: 0, asked, gesture: TIP_GESTURES[Math.min(TIP_GESTURES.length - 1, Math.floor(d.rand() * TIP_GESTURES.length))]!, answers: new Map() };
}

function settleTip(d: Dinner, present: readonly CharacterId[], out: DinnerEffect[]) {
  const tip = d.tip!;
  d.tip = null;
  const paid: CharacterId[] = [];
  let asked = 0;
  for (const id of tip.asked) {
    const dodged = tip.answers.get(id) === true;
    // Who left before answering is not charged.
    if (!present.includes(id) && !tip.answers.has(id)) continue;
    asked += 1;
    const friend = friendOf(d, id);
    friend.asked += 1;
    if (dodged) friend.dodged += 1;
    else {
      friend.paid += TIP_PRICE;
      paid.push(id);
    }
    out.push({ kind: dodged ? 'tipDodged' : 'tipPaid', id });
  }
  if (paid.length === 1 && asked > 1) out.push({ kind: 'laugh', id: paid[0]! });
}

function startWave(d: Dinner, present: readonly CharacterId[], out: DinnerEffect[]): boolean {
  if (d.waves >= WAVES_MAX) return false;
  const left = present.filter((id) => !d.invited.has(id));
  if (left.length === 0) return false;
  // Two at a time, drawn from those not yet asked.
  const invited: CharacterId[] = [];
  while (invited.length < 2 && left.length > 0) invited.push(...left.splice(Math.min(left.length - 1, Math.floor(d.rand() * left.length)), 1));
  for (const id of invited) {
    d.invited.add(id);
    friendOf(d, id);
    out.push({ kind: 'invited', id });
  }
  d.waves += 1;
  d.wave = { t: 0, invited, answered: new Set(), accepted: [], closed: false, hits: new Map(), asked: false };
  return true;
}

function endDance(d: Dinner, present: readonly CharacterId[], out: DinnerEffect[]) {
  const wave = d.wave!;
  const clappers = present.filter((id) => !wave.accepted.includes(id) && (wave.hits.get(id)?.size ?? 0) >= CLAP_NEEDED).length;
  for (const id of wave.invited) {
    if (!present.includes(id)) continue;
    const friend = friendOf(d, id);
    friend.possible += DANCE_BEATS;
    if (!wave.accepted.includes(id)) continue;
    const good = Math.min(DANCE_BEATS, (wave.hits.get(id)?.size ?? 0) + Math.min(CLAP_BONUS_MAX, clappers));
    friend.good += good;
    out.push({ kind: 'happiness', id, amount: good >= DANCE_GOOD ? DANCE_HAPPINESS.good : good >= DANCE_FAIR ? DANCE_HAPPINESS.fair : DANCE_HAPPINESS.poor });
  }
}

function stepWave(d: Dinner, dt: number, present: readonly CharacterId[], out: DinnerEffect[]) {
  const wave = d.wave!;
  wave.t += dt;
  if (wave.t >= INVITE_SECONDS - 1e-6) wave.closed = true;
  // The tip is held out as the dance ends; the last beat's message is still heard for a moment.
  if (!wave.asked && wave.t >= INVITE_SECONDS + DANCE_SECONDS - 1e-6) {
    wave.asked = true;
    askTip(d, wave.accepted.filter((id) => present.includes(id)));
  }
  if (wave.t >= WAVE_SECONDS - 1e-6) {
    if (d.tip) settleTip(d, present, out);
    endDance(d, present, out);
    for (const friend of Object.values(d.friends)) delete friend.gesture;
    d.wave = null;
  }
}

// The group's beat is good when at least half of those present hit it; a run of them makes Luiz dance harder.
function countFinale(d: Dinner, present: readonly CharacterId[], out: DinnerEffect[]) {
  const finale = d.finale;
  while (finale.counted < FINALE_BEATS && d.t >= FINALE_LEAD + finale.counted * FINALE_PERIOD + 1 - 1e-6) {
    const hits = present.filter((id) => finale.hits.get(id)?.has(finale.counted)).length;
    finale.counted += 1;
    finale.run = present.length > 0 && hits * 2 >= present.length ? finale.run + 1 : 0;
    if (finale.run < FINALE_RUN) continue;
    finale.run = 0;
    if (finale.level >= FINALE_LEVEL_MAX) continue;
    finale.level += 1;
    if (present.includes('luiz')) out.push({ kind: 'complain' });
  }
}

export function dinnerScore(d: Dinner): { party: number; purse: number; bonus: number } {
  const all = Object.values(d.friends);
  const sum = (key: 'good' | 'possible' | 'asked' | 'dodged') => all.reduce((total, friend) => total + friend[key], 0);
  const party = sum('possible') > 0 ? sum('good') / sum('possible') : 0;
  const purse = sum('asked') > 0 ? sum('dodged') / sum('asked') : 1;
  const total = (party + purse) / 2;
  return { party, purse, bonus: total >= SCORE_GOOD - 1e-9 ? SCORE_BONUS.good : total >= SCORE_FAIR - 1e-9 ? SCORE_BONUS.fair : 0 };
}

function enter(d: Dinner, part: DinnerPart, present: readonly CharacterId[], out: DinnerEffect[]) {
  d.tipped = false;
  if (part === 'meal') out.push({ kind: 'meal' });
  else if (part === 'finale') out.push({ kind: 'cake' });
  else if (isDances(part)) {
    d.invited.clear();
    d.waves = 0;
    startWave(d, present, out);
  } else if (part === 'board') {
    d.score = dinnerScore(d);
    if (d.score.bonus > 0) for (const id of present) out.push({ kind: 'happiness', id, amount: d.score.bonus });
    out.push({ kind: 'board' });
  }
}

// One tick of the timeline; `present` are the friends who are played and here.
export function stepDinner(d: Dinner, dt: number, present: readonly CharacterId[]): DinnerEffect[] {
  const out: DinnerEffect[] = [];
  if (d.done) return out;
  if (!d.started) {
    d.started = true;
    enter(d, DINNER_PARTS[0], present, out);
  }
  const part = DINNER_PARTS[d.part]!;
  d.t += dt;
  let over = false;
  if (isDances(part)) {
    if (d.wave) stepWave(d, dt, present, out);
    over = !d.wave && !startWave(d, present, out);
  } else {
    const seconds = partSeconds(part, present.length);
    if (TABLE_ACTS.includes(part)) {
      if (d.tip) {
        d.tip.t += dt;
        if (d.tip.t >= TIP_ARRIVAL_SECONDS - 1e-6 || d.tip.asked.every((id) => d.tip!.answers.has(id))) settleTip(d, present, out);
      } else if (!d.tipped && d.t >= seconds - WAVE_TIP_SECONDS - 1e-6) {
        d.tipped = true;
        if (part === 'photo') out.push({ kind: 'flash' });
        askTip(d, [...present]);
      }
    }
    if (part === 'finale') countFinale(d, present, out);
    over = d.t >= seconds - 1e-6;
    if (over && part === 'finale') {
      for (const id of present) out.push({ kind: 'happiness', id, amount: id === 'luiz' ? FINALE_LUIZ_HAPPINESS : FINALE_HAPPINESS });
    }
  }
  // The tip of a dance is settled with its wave, or sooner once everyone asked has answered.
  if (isDances(part) && d.tip) {
    d.tip.t += dt;
    if (d.tip.t >= TIP_ARRIVAL_SECONDS - 1e-6 || d.tip.asked.every((id) => d.tip!.answers.has(id))) settleTip(d, present, out);
  }
  if (!over) return out;
  if (d.tip) settleTip(d, present, out);
  for (const friend of Object.values(d.friends)) delete friend.gesture;
  if (part === 'board') {
    d.done = true;
    out.push({ kind: 'done' });
    return out;
  }
  d.part += 1;
  d.t = 0;
  enter(d, DINNER_PARTS[d.part]!, present, out);
  return out;
}

export function dinnerView(d: Dinner, present: readonly CharacterId[]): DinnerView {
  const part = DINNER_PARTS[d.part]!;
  const wave = d.wave;
  const wavesLeft = () => {
    const uninvited = present.filter((id) => !d.invited.has(id)).length;
    return Math.min(WAVES_MAX - d.waves, Math.ceil(uninvited / 2));
  };
  const left = isDances(part) ? (wave ? WAVE_SECONDS - wave.t : 0) + wavesLeft() * WAVE_SECONDS : partSeconds(part, present.length) - d.t;
  return {
    part,
    left: Math.max(0, left),
    ...(wave ? { wave: { invited: [...wave.invited], accepted: [...wave.accepted], beatStartIn: INVITE_SECONDS + DANCE_LEAD - wave.t, period: DANCE_PERIOD, beats: DANCE_BEATS } } : {}),
    ...(d.tip ? { tip: { asked: [...d.tip.asked], gesture: d.tip.gesture, left: Math.max(0, TIP_ARRIVAL_SECONDS - d.tip.t) } } : {}),
    ...(part === 'finale' ? { finale: { beatStartIn: FINALE_LEAD - d.t, period: FINALE_PERIOD, beats: FINALE_BEATS, level: d.finale.level } } : {}),
    friends: Object.fromEntries(Object.entries(d.friends).map(([id, f]) => [id, { dances: f.dances, good: f.good, paid: f.paid, dodged: f.dodged, ...(f.gesture ? { gesture: f.gesture } : {}) }])),
    luizGuest: !present.includes('luiz'),
    ...(d.score ? { score: { ...d.score } } : {}),
  };
}
