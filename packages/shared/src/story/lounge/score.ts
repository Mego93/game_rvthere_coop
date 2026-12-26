import { LOUNGE_POSES, LOUNGE_VIDEO_SECONDS } from './constants';

export interface LoungeScoreParts { framed: number; good: number; passers: number; lit: number; leaned: boolean }

export function videoScore({ framed, good, passers, lit, leaned }: LoungeScoreParts): number {
  const score = (50 * framed) / LOUNGE_VIDEO_SECONDS + (50 * good) / LOUNGE_POSES - 5 * passers + (10 * lit) / LOUNGE_VIDEO_SECONDS + (leaned ? 10 : 0);
  // The sum of many ticks falls a hair short of a whole.
  return Math.round(Math.min(100, Math.max(0, score)) + 1e-6);
}

export const likesOf = (score: number): number => Math.round(3 + 9997 * (score / 100) ** 2);
