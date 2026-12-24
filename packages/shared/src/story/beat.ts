import { BEAT_EARLY_SECONDS, BEAT_LATE_SECONDS, BEAT_WINDOW } from './constants';

export interface BeatPress {
  beat: number;
  // s the press was off its beat, measured on the player's own device.
  off: number;
}

// The beat a press at `at` hits, of those every `period` from `start`; null when it hits none.
export function beatIndex(start: number, period: number, at: number): number | null {
  const beat = Math.round((at - start) / period);
  return beat >= 0 && Math.abs(at - (start + beat * period)) <= BEAT_WINDOW + 1e-9 ? beat : null;
}

export const beatPlausible = (press: BeatPress, expectedAt: number, now: number): boolean =>
  Math.abs(press.off) <= BEAT_WINDOW + 1e-9 && now - expectedAt >= -BEAT_EARLY_SECONDS - 1e-6 && now - expectedAt <= BEAT_LATE_SECONDS + 1e-6;
