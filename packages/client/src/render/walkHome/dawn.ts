import { LAST_SECONDS, type WalkView } from '@lodgy/shared';

const DAWN_SECONDS = 165;

// 0 blue to 1 peach: slow while somebody rides, then on to its end by the time he is at his door.
export function dawnAt({ phase, phaseSeconds: clock, left }: WalkView): number {
  if (phase !== 'street') return 1;
  const last = left === null ? 0 : Math.max(0, Math.min(1, 1 - left / LAST_SECONDS));
  const slow = Math.max(0, Math.min(1, (clock - last * LAST_SECONDS) / DAWN_SECONDS));
  return slow + (1 - slow) * last;
}
