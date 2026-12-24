import { CASINO_WHEEL_SECONDS, type CasinoView, type DinnerPart } from '@lodgy/shared';
import { LOOP_SECONDS } from '../../../audio/music';
import { nameTagScale } from '../../../render/playerMesh';

export interface MusicPlan {
  name: 'dinnerMusic' | 'finaleMusic' | 'casinoMusic';
  volume: number;
  // s into the loop at which to start it, so that its beats fall on the game's.
  offset: number;
}

// `first` is the page time of the running beats' first one, null while there are none.
export function musicPlan(place: DinnerPart | 'casino' | null, first: number | null, now: number): MusicPlan | null {
  if (place === null) return null;
  const offset = first === null ? 0 : (((now - first) % LOOP_SECONDS) + LOOP_SECONDS) % LOOP_SECONDS;
  if (place === 'casino') return { name: 'casinoMusic', volume: 0.3, offset };
  return { name: place === 'finale' ? 'finaleMusic' : 'dinnerMusic', volume: place === 'finale' ? 0.55 : 0.4, offset };
}

// The wheel's noise is as long as its spin, and is stopped before it would start over.
export function wheelPlan(phase: CasinoView['phase'] | null, left: number, playing: boolean): { offset: number } | null {
  return playing && phase === 'wheel' && left > 0.1 ? { offset: Math.max(0, CASINO_WHEEL_SECONDS - left) } : null;
}

// In a small room the camera comes close to the figures: a tag keeps a modest share of the picture.
const TAG_DISTANCE = 7;
export const roomTagScale = (distance: number): number => Math.min(nameTagScale(distance), distance / TAG_DISTANCE);
