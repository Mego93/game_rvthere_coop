import { mulberry32 } from '../../ambient';
import { CHARACTER_IDS, type CharacterId } from '../../characters';
import { TICK_DT } from '../../constants';
import {
  LOUNGE_ASK_EVERY, LOUNGE_BLOCK, LOUNGE_FIRST_ASK, LOUNGE_HALF_LANE, LOUNGE_HAPPINESS, LOUNGE_HAPPY_SCORE, LOUNGE_INTRO_SECONDS, LOUNGE_LEAN_AT,
  LOUNGE_LEAN_SECONDS, LOUNGE_LIGHT_REACH, LOUNGE_LIGHT_X, LOUNGE_LIKES_SECONDS, LOUNGE_LUIZ_X, LOUNGE_PASSER_EDGE, LOUNGE_PASSER_HURRY, LOUNGE_PASSER_SPEED, LOUNGE_PICTURE_SPEED,
  LOUNGE_PICTURE_WIDTH, LOUNGE_POSES, LOUNGE_POSE_HEARD, LOUNGE_POSE_SHOWN, LOUNGE_POSE_WITHIN, LOUNGE_REACH, LOUNGE_RUN_SPEED, LOUNGE_SLIDE_OFF, LOUNGE_SLIDE_SECONDS,
  LOUNGE_STAND_X, LOUNGE_STARS, LOUNGE_STAR_RANGE, LOUNGE_TOOK_SLACK, LOUNGE_TROLLEY_BY, LOUNGE_TROLLEY_FROM, LOUNGE_TROLLEY_HANDLE, LOUNGE_VIDEO_SECONDS, LOUNGE_WALK_SPEED,
} from './constants';
import { LOUNGE_CALL, LOUNGE_COMPLAINTS, loungeCaptions, loungeComments } from './lines';
import { likesOf, videoScore, type LoungeScoreParts } from './score';
import {
  loungeAsks, loungeNextVideo, loungePassers, loungeStarWalk, loungeWalkAt, type LoungeChoice, type LoungePasserPlan, type LoungeVideoKind, type LoungeWalkKey,
} from './videos';

export type LoungePhase = 'intro' | 'video' | 'likes' | 'slide' | 'done';
export type LoungeRole = 'star' | 'film' | 'light' | 'free' | 'luiz';

export interface LoungeInput { move: number; use: boolean; pose?: { choice: LoungeChoice; took: number } }

export interface LoungeResult { kind: LoungeVideoKind; star: CharacterId; score: number; likes: number; comment: string }

export interface LoungeFriend { x: number; vx: number; facing: 1 | -1; useHeld: boolean }

export interface LoungePasser { id: number; x: number; dir: 1 | -1; turnedBack: boolean; counted: boolean }

export interface Lounge {
  seed: number;
  suits: CharacterId[];
  // Who was present at the last step, in join order.
  present: CharacterId[];
  phase: LoungePhase;
  // s into the phase.
  t: number;
  friends: Partial<Record<CharacterId, LoungeFriend>>;
  video: { kind: LoungeVideoKind; star: CharacterId; index: number; suit: boolean; walk: LoungeWalkKey[]; asks: LoungeChoice[]; passers: LoungePasserPlan[] } | null;
  // The star's place in the order of the three, -1 before the first and after a single video.
  lastOrder: number;
  star: { x: number; vx: number };
  asked: number;
  open: number | null;
  posed: { choice: LoungeChoice; good: boolean; at: number } | null;
  good: number;
  passers: LoungePasser[];
  spawned: number;
  counted: number;
  framed: number;
  lit: number;
  lean: { at: number; says: string } | null;
  // `dropped`: its holder left, so the picture stays where it was.
  phone: { x: number; by: CharacterId | null; dropped: boolean };
  light: { x: number; by: CharacterId | null };
  eaten: number;
  dropped: number;
  green: number;
  results: LoungeResult[];
  // `holding`: its bringer has a hand on it; `shown`: somebody has reached it.
  trolley: { x: number; by: CharacterId | 'staff'; holding: boolean; shown: boolean } | null;
}

export type LoungeEffect =
  | { kind: 'video'; video: LoungeVideoKind; star: CharacterId }
  | { kind: 'ask'; choice: LoungeChoice; n: number }
  // `choice` is null when nobody answered.
  | { kind: 'pose'; good: boolean; choice: LoungeChoice | null }
  | { kind: 'phone'; id: CharacterId }
  | { kind: 'light'; id: CharacterId; held: boolean }
  | { kind: 'turnedBack'; id: number; by: CharacterId }
  | { kind: 'inPicture'; id: number }
  | { kind: 'complain'; text: string }
  | { kind: 'likes'; score: number; likes: number; comment: string }
  | { kind: 'slide' }
  | { kind: 'call'; text: string }
  | { kind: 'done'; results: LoungeResult[]; score: number; happiness: number };

export interface LoungeView {
  phase: LoungePhase;
  left: number;
  video: { kind: LoungeVideoKind; star: CharacterId; index: number; seconds: number; suit: boolean; caption: string } | null;
  star: { x: number; vx: number } | null;
  asked: { choice: LoungeChoice; left: number; n: number } | null;
  posed: { choice: LoungeChoice; good: boolean } | null;
  good: number;
  picture: { x: number; by: CharacterId | 'tripod' | 'stand'; standX: number };
  light: { x: number; by: CharacterId | null; lit: boolean };
  passers: LoungePasser[];
  luiz: { x: number; green: number; leaning: boolean; says: string | null; slid: number };
  props: { eaten: number; dropped: number };
  score: { score: number } & LoungeScoreParts;
  results: LoungeResult[];
  friends: { id: CharacterId; x: number; vx: number; facing: 1 | -1; role: LoungeRole }[];
  trolley: { x: number; by: CharacterId | 'staff' } | null;
  loudspeaker: string | null;
}

const EPSILON = 1e-6;
const SPOTS: Readonly<Record<CharacterId, number>> = { sounile: -5.5, rafael: -4.5, nandan: 4, alexander: 5, luiz: LOUNGE_LUIZ_X, huu: -1.8 };
const HALF_PICTURE = LOUNGE_PICTURE_WIDTH / 2;

const clamp = (value: number, limit: number) => Math.min(limit, Math.max(-limit, value));
const randFor = (l: Lounge, salt: number) => mulberry32((l.seed ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0);
const pick = <T>(rand: () => number, of: readonly T[]): T => of[Math.floor(rand() * of.length)]!;

function meet(l: Lounge, present: readonly CharacterId[]) {
  l.present = [...present];
  for (const id of present) l.friends[id] ??= { x: SPOTS[id], vx: 0, facing: 1, useHeld: false };
  for (const id of CHARACTER_IDS) {
    const friend = l.friends[id];
    if (!friend || present.includes(id)) continue;
    friend.vx = 0;
    friend.useHeld = false;
    if (l.phone.by === id) [l.phone.by, l.phone.dropped] = [null, true];
    if (l.light.by === id) l.light.by = null;
  }
}

export function newLounge({ seed, present, suits }: { seed: number; present: readonly CharacterId[]; suits: readonly CharacterId[] }): Lounge {
  const l: Lounge = {
    seed, suits: [...suits], present: [], phase: 'intro', t: 0, friends: {}, video: null, lastOrder: -1, star: { x: 0, vx: 0 }, asked: 0, open: null, posed: null, good: 0,
    passers: [], spawned: 0, counted: 0, framed: 0, lit: 0, lean: null, phone: { x: LOUNGE_STAND_X, by: null, dropped: false }, light: { x: LOUNGE_LIGHT_X, by: null },
    eaten: 0, dropped: 0, green: 0, results: [], trolley: null,
  };
  meet(l, present);
  return l;
}

const isFree = (l: Lounge, id: CharacterId) => id !== 'luiz' && id !== l.video?.star;
const somebodyFree = (l: Lounge) => l.present.some((id) => isFree(l, id));
const stopper = (l: Lounge, id: CharacterId) => isFree(l, id) && l.phone.by !== id && l.light.by !== id;
const parts = (l: Lounge): LoungeScoreParts => ({ framed: l.framed, good: l.good, passers: l.counted, lit: l.lit, leaned: l.lean !== null });

function startVideo(l: Lounge, next: { kind: LoungeVideoKind; star: CharacterId; order: number }, out: LoungeEffect[]) {
  const index = l.results.length;
  const rand = randFor(l, index);
  const from = l.friends[next.star]!.x;
  const after = next.order < 0 ? 0 : LOUNGE_STARS.filter((id, order) => order > next.order && l.present.includes(id)).length;
  l.green = Math.max(l.green, index / (index + 1 + after));
  l.lastOrder = next.order;
  l.video = { kind: next.kind, star: next.star, index, suit: l.suits.includes(next.star), walk: next.kind === 'review' ? [{ t: 0, x: LOUNGE_LUIZ_X }] : loungeStarWalk(rand, from), asks: loungeAsks(rand), passers: loungePassers(rand) };
  Object.assign(l, { phase: 'video', t: 0, asked: 0, open: null, posed: null, good: 0, passers: [], spawned: 0, counted: 0, framed: 0, lit: 0, lean: null, eaten: 0, dropped: 0 });
  l.star = { x: from, vx: 0 };
  l.phone = { x: LOUNGE_STAND_X, by: null, dropped: false };
  l.light = { x: LOUNGE_LIGHT_X, by: null };
  out.push({ kind: 'video', video: next.kind, star: next.star });
}

function settlePose(l: Lounge, choice: LoungeChoice | null, good: boolean, out: LoungeEffect[]) {
  l.open = null;
  if (good) l.good += 1;
  if (choice !== null) l.posed = { choice, good, at: l.t };
  if (l.video!.kind === 'buffet') {
    if (good) l.eaten += 1;
    else l.dropped += 1;
  }
  out.push({ kind: 'pose', good, choice });
}

function answer(l: Lounge, pose: NonNullable<LoungeInput['pose']>, out: LoungeEffect[]) {
  if (l.open === null) return;
  const since = l.t - (LOUNGE_FIRST_ASK + l.open * LOUNGE_ASK_EVERY);
  const { choice, took } = pose;
  if (choice !== 0 && choice !== 1 && choice !== 2) return;
  // His own time cannot pass ours, nor fall short of it by more than the delay allowed.
  if (!Number.isFinite(took) || took < 0 || since > LOUNGE_POSE_HEARD + EPSILON || took > since + LOUNGE_TOOK_SLACK
    || took < since - (LOUNGE_POSE_HEARD - LOUNGE_POSE_WITHIN) - LOUNGE_TOOK_SLACK) return;
  settlePose(l, choice, choice === l.video!.asks[l.open] && took <= LOUNGE_POSE_WITHIN + EPSILON, out);
}

function leanIn(l: Lounge, out: LoungeEffect[]) {
  const says = pick(randFor(l, 100 + l.video!.index), LOUNGE_COMPLAINTS);
  l.lean = { at: l.t, says };
  out.push({ kind: 'complain', text: says });
}

function use(l: Lounge, id: CharacterId, out: LoungeEffect[]) {
  const video = l.video!;
  const x = l.friends[id]!.x;
  if (id === 'luiz') {
    if (video.star !== 'luiz' && !l.lean) leanIn(l, out);
    return;
  }
  if (id === video.star) return;
  if (l.light.by === id) {
    l.light = { x, by: null };
    out.push({ kind: 'light', id, held: false });
  } else if (l.phone.by === null && Math.abs(x - LOUNGE_STAND_X) <= LOUNGE_REACH) {
    l.phone.by = id;
    l.phone.dropped = false;
    out.push({ kind: 'phone', id });
  } else if (l.phone.by !== id && l.light.by === null && Math.abs(x - l.light.x) <= LOUNGE_REACH) {
    l.light = { x, by: id };
    out.push({ kind: 'light', id, held: true });
  }
}

function hear(l: Lounge, inputs: Partial<Record<CharacterId, LoungeInput>>, out: LoungeEffect[]) {
  for (const id of l.present) {
    const input = inputs[id];
    const friend = l.friends[id]!;
    const down = input?.use === true;
    if (l.phase === 'video') {
      if (down && !friend.useHeld) use(l, id, out);
      if (input?.pose && id === l.video!.star) answer(l, input.pose, out);
    }
    friend.useHeld = down;
  }
}

function walk(l: Lounge, dt: number, inputs: Partial<Record<CharacterId, LoungeInput>>) {
  const starring = l.phase === 'video' || l.phase === 'likes' ? l.video!.star : null;
  for (const id of l.present) {
    const friend = l.friends[id]!;
    const raw = inputs[id]?.move ?? 0;
    const move = Number.isFinite(raw) ? clamp(raw, 1) : 0;
    if (id === starring) {
      [friend.x, friend.vx] = [l.star.x, l.phase === 'video' ? l.star.vx : 0];
    } else if (id === 'luiz') {
      [friend.x, friend.vx] = [LOUNGE_LUIZ_X, 0];
      continue;
    } else if (l.phase === 'video' && l.phone.by === id) {
      friend.vx = 0;
      l.phone.x = clamp(l.phone.x + move * LOUNGE_PICTURE_SPEED * dt, LOUNGE_HALF_LANE);
      continue;
    } else {
      const x = clamp(friend.x + move * LOUNGE_WALK_SPEED * dt, LOUNGE_HALF_LANE);
      [friend.vx, friend.x] = [move * LOUNGE_WALK_SPEED, x];
    }
    if (friend.vx !== 0) friend.facing = friend.vx > 0 ? 1 : -1;
  }
}

function walkPassers(l: Lounge, dt: number, speed: number) {
  for (const passer of l.passers) passer.x += passer.dir * speed * dt;
  l.passers = l.passers.filter((passer) => Math.abs(passer.x) <= LOUNGE_PASSER_EDGE + EPSILON);
}

function stepPassers(l: Lounge, dt: number, out: LoungeEffect[]) {
  walkPassers(l, dt, LOUNGE_PASSER_SPEED);
  const plans = l.video!.passers;
  while (l.spawned < plans.length && l.t >= plans[l.spawned]!.at - EPSILON) {
    const { at, dir } = plans[l.spawned]!;
    l.passers.push({ id: l.video!.index * plans.length + l.spawned, x: -dir * LOUNGE_PASSER_EDGE + dir * LOUNGE_PASSER_SPEED * Math.max(0, l.t - at), dir, turnedBack: false, counted: false });
    l.spawned += 1;
  }
  for (const passer of l.passers) {
    if (passer.turnedBack) continue;
    const by = l.present.find((id) => {
      const ahead = (l.friends[id]!.x - passer.x) * passer.dir;
      return stopper(l, id) && ahead >= 0 && ahead <= LOUNGE_BLOCK;
    });
    if (by) {
      passer.turnedBack = true;
      passer.dir = passer.dir === 1 ? -1 : 1;
      out.push({ kind: 'turnedBack', id: passer.id, by });
    } else if (!passer.counted && Math.abs(passer.x - l.phone.x) <= HALF_PICTURE) {
      passer.counted = true;
      l.counted += 1;
      out.push({ kind: 'inPicture', id: passer.id });
    }
  }
}

function endVideo(l: Lounge, out: LoungeEffect[]) {
  const video = l.video!;
  const score = videoScore(parts(l));
  const likes = likesOf(score);
  const comment = pick(randFor(l, 200 + video.index), loungeComments(score));
  l.results.push({ kind: video.kind, star: video.star, score, likes, comment });
  out.push({ kind: 'likes', score, likes, comment });
  Object.assign(l, { phase: 'likes', t: 0, open: null, posed: null });
  for (const passer of l.passers) Object.assign(passer, { dir: passer.x < 0 ? -1 : 1, counted: true });
  l.star.vx = 0;
  l.phone.by = null;
  l.light.by = null;
}

function stepVideo(l: Lounge, dt: number, inputs: Partial<Record<CharacterId, LoungeInput>>, out: LoungeEffect[]) {
  const video = l.video!;
  l.t += dt;
  l.star = loungeWalkAt(video.walk, l.t);
  walk(l, dt, inputs);

  if (l.phone.by === null) {
    if (!somebodyFree(l)) l.phone = { x: l.star.x, by: null, dropped: false };
    else if (!l.phone.dropped) l.phone.x = LOUNGE_STAND_X;
  }
  if (l.light.by) l.light.x = l.friends[l.light.by]!.x;

  if (l.open !== null && l.t > LOUNGE_FIRST_ASK + l.open * LOUNGE_ASK_EVERY + LOUNGE_POSE_HEARD + EPSILON) settlePose(l, null, false, out);
  if (l.asked < LOUNGE_POSES && l.t >= LOUNGE_FIRST_ASK + l.asked * LOUNGE_ASK_EVERY - EPSILON) {
    l.open = l.asked++;
    out.push({ kind: 'ask', choice: video.asks[l.open]!, n: l.open });
  }
  if (l.posed && l.t - l.posed.at >= LOUNGE_POSE_SHOWN - EPSILON) l.posed = null;

  stepPassers(l, dt, out);
  if (Math.abs(l.star.x - l.phone.x) <= HALF_PICTURE + EPSILON) l.framed += dt;
  if (l.light.by && Math.abs(l.star.x - l.light.x) <= LOUNGE_LIGHT_REACH + EPSILON) l.lit += dt;
  if (!l.lean && l.t >= LOUNGE_LEAN_AT - EPSILON && (video.star === 'luiz' || !l.present.includes('luiz'))) leanIn(l, out);
}

// The friend furthest right who is not Luiz, else the staff.
function bringer(l: Lounge): CharacterId | 'staff' {
  let best: CharacterId | 'staff' = 'staff';
  for (const id of l.present) if (id !== 'luiz' && (best === 'staff' || l.friends[id]!.x > l.friends[best]!.x)) best = id;
  return best;
}

function fetchTrolley(l: Lounge, h: number) {
  const trolley = l.trolley!;
  if (trolley.by !== 'staff' && !l.present.includes(trolley.by)) Object.assign(trolley, { by: bringer(l), holding: false });
  const friend = trolley.by === 'staff' ? null : l.friends[trolley.by]!;
  if (friend && !trolley.holding) {
    const gap = trolley.x + LOUNGE_TROLLEY_HANDLE - friend.x;
    const step = clamp(gap, LOUNGE_RUN_SPEED * h);
    friend.x += step;
    friend.vx = step === 0 ? 0 : step / h;
    friend.facing = step < 0 ? -1 : 1;
    trolley.holding = Math.abs(gap - step) <= EPSILON;
    if (!trolley.holding) return;
    [trolley.shown, friend.vx, friend.facing] = [true, 0, -1];
    return;
  }
  trolley.shown = true;
  const left = trolley.x - LOUNGE_LUIZ_X;
  const step = Math.min(left, LOUNGE_RUN_SPEED * h, (left * h) / Math.max(h, LOUNGE_TROLLEY_BY - (l.t - h)));
  trolley.x -= step;
  if (!friend) return;
  friend.x = trolley.x + LOUNGE_TROLLEY_HANDLE;
  friend.vx = step > 0 ? -step / h : 0;
  friend.facing = -1;
}

export function stepLounge(l: Lounge, dt: number, inputs: Partial<Record<CharacterId, LoungeInput>>, present: readonly CharacterId[]): LoungeEffect[] {
  const out: LoungeEffect[] = [];
  meet(l, present);
  if (l.phase === 'done' || present.length === 0 || !(dt >= 0) || !Number.isFinite(dt)) return out;
  hear(l, inputs, out);
  let rest = dt;
  while (l.phase as LoungePhase !== 'done') {
    if (l.phase === 'video' && !present.includes(l.video!.star)) endVideo(l, out);
    if (rest <= EPSILON) break;
    const length = { intro: LOUNGE_INTRO_SECONDS, video: LOUNGE_VIDEO_SECONDS, likes: LOUNGE_LIKES_SECONDS, slide: LOUNGE_SLIDE_SECONDS }[l.phase as Exclude<LoungePhase, 'done'>];
    const h = Math.min(rest, TICK_DT, length - l.t);
    rest -= h;
    if (l.phase === 'video') stepVideo(l, h, inputs, out);
    else {
      l.t += h;
      walkPassers(l, h, LOUNGE_PASSER_HURRY);
      if (l.phase !== 'slide') walk(l, h, inputs);
      else {
        fetchTrolley(l, h);
        if (l.t >= LOUNGE_TROLLEY_BY - EPSILON && l.t - h < LOUNGE_TROLLEY_BY - EPSILON) out.push({ kind: 'call', text: LOUNGE_CALL });
      }
    }
    if (l.t < length - EPSILON) continue;
    if (l.phase === 'video') endVideo(l, out);
    else if (l.phase === 'slide') {
      const score = l.results.reduce((sum, result) => sum + result.score, 0) / l.results.length;
      l.phase = 'done';
      l.t = 0;
      out.push({ kind: 'done', results: l.results.map((result) => ({ ...result })), score, happiness: score >= LOUNGE_HAPPY_SCORE ? LOUNGE_HAPPINESS : 0 });
    } else {
      const next = loungeNextVideo(l.lastOrder, l.results.length, present);
      if (next) startVideo(l, next, out);
      else {
        Object.assign(l, { phase: 'slide', t: 0, green: 1 });
        for (const id of present) l.friends[id]!.vx = 0;
        const by = bringer(l);
        l.trolley = { x: LOUNGE_TROLLEY_FROM - LOUNGE_TROLLEY_HANDLE, by, holding: false, shown: by === 'staff' };
        out.push({ kind: 'slide' });
      }
    }
  }
  return out;
}

export function loungeView(l: Lounge): LoungeView {
  const { phase, t, video } = l;
  const inVideo = phase === 'video';
  const ending = phase === 'slide' || phase === 'done';
  const slideT = phase === 'done' ? LOUNGE_SLIDE_SECONDS : t;
  const length = { intro: LOUNGE_INTRO_SECONDS, video: LOUNGE_VIDEO_SECONDS, likes: LOUNGE_LIKES_SECONDS, slide: LOUNGE_SLIDE_SECONDS, done: 0 }[phase];
  const seconds = inVideo ? t : LOUNGE_VIDEO_SECONDS;
  const captions = video ? loungeCaptions(video.kind, video.suit) : [];
  const leaning = inVideo && l.lean !== null && t - l.lean.at < LOUNGE_LEAN_SECONDS - EPSILON;
  return {
    phase,
    left: Math.max(0, length - t),
    video: video && !ending ? { kind: video.kind, star: video.star, index: video.index, seconds, suit: video.suit, caption: captions[Math.min(captions.length - 1, Math.floor((seconds / LOUNGE_VIDEO_SECONDS) * captions.length))]! } : null,
    star: video && !ending ? { ...l.star } : null,
    asked: inVideo && l.open !== null ? { choice: video!.asks[l.open]!, left: Math.max(0, LOUNGE_POSE_WITHIN - (t - LOUNGE_FIRST_ASK - l.open * LOUNGE_ASK_EVERY)), n: l.open } : null,
    posed: l.posed ? { choice: l.posed.choice, good: l.posed.good } : null,
    good: l.good,
    picture: { x: l.phone.x, by: l.phone.by ?? (inVideo && !somebodyFree(l) ? 'tripod' : 'stand'), standX: LOUNGE_STAND_X },
    light: { x: l.light.x, by: l.light.by, lit: inVideo && l.light.by !== null && Math.abs(l.star.x - l.light.x) <= LOUNGE_LIGHT_REACH + EPSILON },
    passers: l.passers.map((passer) => ({ ...passer })),
    luiz: { x: LOUNGE_LUIZ_X, green: l.green, leaning, says: leaning ? l.lean!.says : null, slid: ending ? Math.min(1, slideT / LOUNGE_SLIDE_OFF) : 0 },
    props: { eaten: l.eaten, dropped: l.dropped },
    score: { score: videoScore(parts(l)), ...parts(l) },
    results: l.results.map((result) => ({ ...result })),
    friends: l.present.map((id) => {
      const friend = l.friends[id]!;
      const role: LoungeRole = video && (inVideo || phase === 'likes') && video.star === id ? 'star' : id === 'luiz' ? 'luiz' : l.phone.by === id ? 'film' : l.light.by === id ? 'light' : 'free';
      return { id, x: friend.x, vx: friend.vx, facing: friend.facing, role };
    }),
    trolley: l.trolley?.shown ? { x: l.trolley.x, by: l.trolley.by } : null,
    loudspeaker: ending && slideT >= LOUNGE_TROLLEY_BY - EPSILON ? LOUNGE_CALL : null,
  };
}
