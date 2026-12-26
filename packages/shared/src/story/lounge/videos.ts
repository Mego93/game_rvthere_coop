import type { CharacterId } from '../../characters';
import {
  LOUNGE_PASSERS, LOUNGE_PASSER_FROM, LOUNGE_PASSER_TO, LOUNGE_POSES, LOUNGE_STARS, LOUNGE_STAR_RANGE, LOUNGE_STAR_SPEED, LOUNGE_VIDEO_SECONDS,
} from './constants';

export type LoungeVideoKind = 'sartorial' | 'buffet' | 'card' | 'guide' | 'review';
export type LoungeChoice = 0 | 1 | 2;
export interface LoungeWalkKey { t: number; x: number }
export interface LoungePasserPlan { at: number; dir: 1 | -1 }

const STAR_KINDS = ['sartorial', 'buffet', 'card'] as const;

// `order` is the star's place in the order of the three; -1 for the single videos.
export function loungeNextVideo(lastOrder: number, made: number, present: readonly CharacterId[]): { kind: LoungeVideoKind; star: CharacterId; order: number } | null {
  if (made > 0 && lastOrder < 0) return null;
  for (let order = lastOrder + 1; order < LOUNGE_STARS.length; order++) {
    if (present.includes(LOUNGE_STARS[order]!)) return { kind: STAR_KINDS[order]!, star: LOUNGE_STARS[order]!, order };
  }
  if (made > 0 || present.length === 0) return null;
  const other = present.find((id) => id !== 'luiz');
  return other ? { kind: 'guide', star: other, order: -1 } : { kind: 'review', star: 'luiz', order: -1 };
}

// Legs of at most 3.5 m and pauses of at most 1 s, so at least five stops fall in a video.
export function loungeStarWalk(rand: () => number, from: number): LoungeWalkKey[] {
  const keys: LoungeWalkKey[] = [{ t: 0, x: from }];
  let t = 0;
  let x = from;
  // A star standing outside his range walks into it first, so that he does not jump.
  if (Math.abs(x) > LOUNGE_STAR_RANGE) {
    t = (Math.abs(x) - LOUNGE_STAR_RANGE) / LOUNGE_STAR_SPEED;
    x = Math.sign(x) * LOUNGE_STAR_RANGE;
    keys.push({ t, x });
  }
  while (t < LOUNGE_VIDEO_SECONDS) {
    const length = 1.2 + rand() * 2.3;
    let side = rand() < 0.5 ? -1 : 1;
    if (Math.abs(x + side * length) > LOUNGE_STAR_RANGE) side = -side;
    const to = x + side * length;
    t += length / (1 + rand() * (LOUNGE_STAR_SPEED - 1));
    keys.push({ t, x: to });
    t += 0.4 + rand() * 0.6;
    keys.push({ t, x: to });
    x = to;
  }
  return keys;
}

export function loungeWalkAt(walk: readonly LoungeWalkKey[], t: number): { x: number; vx: number } {
  const next = walk.findIndex((key) => key.t > t);
  if (next < 0) return { x: walk[walk.length - 1]!.x, vx: 0 };
  const a = walk[next - 1]!;
  const b = walk[next]!;
  const vx = (b.x - a.x) / (b.t - a.t);
  return { x: a.x + vx * (t - a.t), vx };
}

export function loungeAsks(rand: () => number): LoungeChoice[] {
  const asks: LoungeChoice[] = [];
  for (let i = 0; i < LOUNGE_POSES; i++) {
    const twice = i >= 2 && asks[i - 1] === asks[i - 2] ? asks[i - 1]! : null;
    const open = ([0, 1, 2] as const).filter((choice) => choice !== twice);
    asks.push(open[Math.floor(rand() * open.length)]!);
  }
  return asks;
}

export function loungePassers(rand: () => number): LoungePasserPlan[] {
  return Array.from({ length: LOUNGE_PASSERS }, (): LoungePasserPlan => ({ at: LOUNGE_PASSER_FROM + rand() * (LOUNGE_PASSER_TO - LOUNGE_PASSER_FROM), dir: rand() < 0.5 ? -1 : 1 }))
    .sort((a, b) => a.at - b.at);
}
