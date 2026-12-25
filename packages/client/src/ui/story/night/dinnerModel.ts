import { BEAT_WINDOW, CHARACTER_IDS, CHARACTER_NAMES, DANCE_BEATS, DANCE_LEAD, TIP_PRICE, beatIndex, type CharacterId, type DinnerPart, type DinnerView, type TipGesture } from '@lodgy/shared';

export const PART_TITLES: Readonly<Record<DinnerPart, string>> = {
  arrival: 'Palais Jade Mahalle',
  meal: 'Dinner is served',
  dances1: 'The dancers',
  fire: 'The fire-eater',
  photo: 'The photographer',
  dances2: 'The dancers again',
  candles: 'The candle dancers',
  waiter: 'The waiter',
  finale: 'Happy birthday, Luiz!',
  board: 'The bill',
};

const TIPPERS: Partial<Record<DinnerPart, string>> = { dances1: 'Your dancer', dances2: 'Your dancer', fire: 'The fire-eater', photo: 'The photographer', candles: 'The candle dancers', waiter: 'The waiter' };
// s before the finale's first beat from which the ring is closing on it.
const RING_LEAD = 3;

export type BeatRole = 'dance' | 'clap' | 'finale';

export interface BeatPlan {
  role: BeatRole;
  // Page time of beat 0, s.
  start: number;
  period: number;
  beats: number;
}

export interface DinnerModelInput {
  view: DinnerView;
  me: CharacterId | null;
  // s since the view came.
  since: number;
  // Page time of the running beats' first one, from createBeatAnchor.
  start: number;
  now: number;
  // The invite has been answered, the gesture chosen: the view does not say either at once.
  answered: boolean;
  chosen: boolean;
}

export interface DinnerModel {
  title: string;
  left: number;
  invite: { left: number; partner: CharacterId | null } | null;
  tip: { gesture: TipGesture; left: number; from: string } | null;
  beat: BeatPlan | null;
  // s to the finale's first beat.
  countdown: number | null;
  level: number | null;
}

export function dinnerModel({ view, me, since, start, now, answered, chosen }: DinnerModelInput): DinnerModel {
  const { wave, tip, finale } = view;
  const until = start - now;
  const running = (beats: number, period: number) => now <= start + (beats - 1) * period + BEAT_WINDOW;
  let invite: DinnerModel['invite'] = null;
  let beat: BeatPlan | null = null;
  if (wave && me) {
    const open = wave.beatStartIn - since - DANCE_LEAD;
    if (!answered && open > 0 && wave.invited.includes(me) && !wave.accepted.includes(me)) invite = { left: open, partner: wave.invited.find((id) => id !== me) ?? null };
    // Who dances is only settled once the time to answer is over.
    if (wave.accepted.length > 0 && until <= DANCE_LEAD && running(wave.beats, wave.period)) beat = { role: wave.accepted.includes(me) ? 'dance' : 'clap', start, period: wave.period, beats: wave.beats };
  }
  if (finale && me && until <= RING_LEAD && running(finale.beats, finale.period)) beat = { role: 'finale', start, period: finale.period, beats: finale.beats };
  return {
    title: PART_TITLES[view.part],
    left: Math.max(0, Math.ceil(view.left - since - 1e-6)),
    invite,
    tip: tip && me && !chosen && tip.asked.includes(me) && tip.left > since ? { gesture: tip.gesture, left: tip.left - since, from: TIPPERS[view.part] ?? 'The house' } : null,
    beat,
    countdown: finale && until > 0 ? Math.ceil(until - 1e-6) : null,
    level: finale?.level || null,
  };
}

export function beatPress(plan: Pick<BeatPlan, 'start' | 'period' | 'beats'>, at: number): { beat: number; off: number } | null {
  const beat = beatIndex(plan.start, plan.period, at);
  return beat === null || beat >= plan.beats ? null : { beat, off: at - (plan.start + beat * plan.period) };
}

// Messages arrive unevenly: the beats keep the earliest word of them, unless it moved too far to be the network.
const JITTER = 0.3;

export function createBeatAnchor() {
  let held: { key: string; start: number } | null = null;
  const anchor = (key: string, beatStartIn: number, receivedAt: number): number => {
    const start = receivedAt + beatStartIn;
    if (!held || held.key !== key || Math.abs(start - held.start) > JITTER || start < held.start) held = { key, start };
    return held.start;
  };
  return Object.assign(anchor, {
    // The game stood still for this long: a short pause would otherwise pass for jitter.
    hold(seconds: number): void {
      if (held) held = { ...held, start: held.start + seconds };
    },
  });
}

// Page time the view counts from: it does not age while the game is paused.
export function createViewAge(): (view: object | null, now: number, halted: boolean) => number {
  let seen: object | null = null;
  let at = 0;
  let last = 0;
  return (view, now, halted) => {
    if (view !== seen) [seen, at] = [view, now];
    else if (halted) at += now - last;
    last = now;
    return at;
  };
}

// The time of a gesture is measured on this device, from when the hand is first shown.
export function createGestureClock() {
  let shown: { key: string; at: number; until: number; done: boolean } | null = null;
  return {
    show(key: string | null, left: number, now: number): void {
      if (key === null) shown = null;
      else if (shown?.key !== key) shown = { key, at: now, until: now + left, done: false };
    },
    choose(choice: TipGesture, now: number): { choice: TipGesture; took: number } | null {
      if (!shown || shown.done || now > shown.until) return null;
      shown.done = true;
      return { choice, took: now - shown.at };
    },
    chosen: (): boolean => shown?.done === true,
    // The game stood still for this long.
    hold(seconds: number): void {
      if (shown) shown = { ...shown, at: shown.at + seconds, until: shown.until + seconds };
    },
  };
}

export const tipResult = (kind: 'tipPaid' | 'tipDodged'): { text: string; good: boolean } =>
  kind === 'tipPaid' ? { text: `You paid ${TIP_PRICE} dh`, good: false } : { text: 'Dodged!', good: true };

export function dinnerBoard(view: DinnerView) {
  const { score } = view;
  if (!score) return null;
  const percent = (share: number) => `${Math.round(share * 100)} %`;
  return {
    party: percent(score.party),
    purse: percent(score.purse),
    bonus: score.bonus > 0 ? `Everyone +${score.bonus} happiness` : 'No bonus this time',
    rows: CHARACTER_IDS.flatMap((id) => {
      const friend = view.friends[id];
      return friend ? [{ id, name: CHARACTER_NAMES[id], dances: friend.dances, good: `${friend.good} / ${friend.dances * DANCE_BEATS}`, paid: `${friend.paid} dh`, dodged: friend.dodged }] : [];
    }),
  };
}
