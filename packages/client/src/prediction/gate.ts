import type { PlayerSnapshot } from '@lodgy/shared';

// Prediction runs only while the player is unseated, off any body, not downed and not held in a place.
export const predictionActive = (entry: Pick<PlayerSnapshot, 'seat' | 'ground' | 'downed' | 'pinned'>): boolean =>
  entry.seat === null && entry.ground === null && entry.downed === null && !entry.pinned;
