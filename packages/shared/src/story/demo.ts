import type { CharacterId } from '../characters';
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
