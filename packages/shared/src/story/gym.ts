import type { CharacterId } from '../characters';
import { GYM_BEAT_SECONDS, GYM_BEAT_WINDOW, GYM_REPS_EACH, GYM_REPS_MIN } from './constants';

export interface Gym {
  mine: Partial<Record<CharacterId, number>>;
  // The place each friend last did a rep at, and when.
  places: Partial<Record<CharacterId, string>>;
  last: Partial<Record<CharacterId, number>>;
}

export const newGym = (): Gym => ({ mine: {}, places: {}, last: {} });

// A rep at `place`, or false. `standing` tells whether another friend is still at the place he holds. `now` is in seconds and never goes back.
export function countBeat(gym: Gym, id: CharacterId, place: string, now: number, standing: (holder: CharacterId) => boolean): boolean {
  const last = gym.last[id];
  if (last !== undefined && now - last < GYM_BEAT_SECONDS - 2 * GYM_BEAT_WINDOW - 1e-6) return false;
  if ((Object.keys(gym.places) as CharacterId[]).some((other) => other !== id && gym.places[other] === place && standing(other))) return false;
  for (const other of Object.keys(gym.places) as CharacterId[]) if (gym.places[other] === place) delete gym.places[other];
  gym.places[id] = place;
  gym.last[id] = now;
  gym.mine[id] = (gym.mine[id] ?? 0) + 1;
  return true;
}

export const gymTotal = (gym: Gym): number => Object.values(gym.mine).reduce((sum, reps) => sum + reps, 0);

export const gymGoal = (present: readonly CharacterId[]): number => GYM_REPS_EACH * present.length;

export const gymDone = (gym: Gym, present: readonly CharacterId[]): boolean =>
  present.length > 0 && gymTotal(gym) >= gymGoal(present) && present.every((id) => (gym.mine[id] ?? 0) >= GYM_REPS_MIN);
