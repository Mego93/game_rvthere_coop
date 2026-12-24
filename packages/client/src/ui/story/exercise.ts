import { GYM_BEAT_SECONDS, type CharacterId, type Spot, type Vec3 } from '@lodgy/shared';
import type { ClipName } from '../../render/humanMotion';

export type ExerciseKind = 'run' | 'bench' | 'squat' | 'mat';

// Where each place's friend is drawn (on the machine beside the spot he stands in), and what he does there.
export const GYM_PLACES: Record<string, { kind: ExerciseKind; x: number; y: number; z: number; yaw: number }> = {
  'gym-0': { kind: 'run', x: 22.5, y: 0.27, z: 11.8, yaw: 0 },
  'gym-1': { kind: 'run', x: 25.1, y: 0.27, z: 11.8, yaw: 0 },
  // Feet at the near end; lying, the head is toward +z.
  'gym-2': { kind: 'bench', x: 24.6, y: 0.62, z: 14.45, yaw: 0 },
  'gym-3': { kind: 'squat', x: 31.6, y: 0.05, z: 18.4, yaw: Math.PI },
  'gym-4': { kind: 'mat', x: 20.5, y: 0.2, z: 17.4, yaw: 0 },
  'gym-5': { kind: 'mat', x: 30.2, y: 0.2, z: 13.2, yaw: 0 },
};

export const gymPlaceAt = (spots: readonly Spot[], feet: Vec3): string | null =>
  spots.find((spot) => spot.kind === 'gym' && Math.hypot(spot.pos.x - feet.x, spot.pos.z - feet.z) <= spot.radius)?.id ?? null;

// s after a rep that its friend is still seen exercising: a beat and a missed one.
const STILL_AT_IT = 2 * GYM_BEAT_SECONDS + 0.4;

export function createRepTracker() {
  const counts = new Map<CharacterId, number>();
  const at = new Map<CharacterId, number>();
  let started = false;
  return {
    update(mine: Partial<Record<CharacterId, number>>, now: number): void {
      for (const [id, reps] of Object.entries(mine) as [CharacterId, number][]) {
        if (started && reps > (counts.get(id) ?? 0)) at.set(id, now);
        counts.set(id, reps);
      }
      started = true;
    },
    // null when the friend is not exercising.
    since(id: CharacterId, now: number): number | null {
      const last = at.get(id);
      return last === undefined || now - last > STILL_AT_IT ? null : now - last;
    },
  };
}

export interface ExercisePose {
  base: ClipName;
  lie: boolean;
  // Radians about the figure's side axis; negative raises the arms forward, and curls the chest up.
  arms: number;
  spine: number;
}

export function exercisePose(kind: ExerciseKind, since: number): ExercisePose {
  // 0 at the start and the end of a rep, 1 in its middle.
  const up = since >= GYM_BEAT_SECONDS - 1e-9 ? 0 : Math.sin((Math.PI * Math.max(0, since)) / GYM_BEAT_SECONDS) ** 2;
  if (kind === 'run') return { base: 'jog', lie: false, arms: 0, spine: 0 };
  if (kind === 'squat') return { base: up > 0.4 ? 'crouchIdle' : 'idle', lie: false, arms: -1.4 * up, spine: 0 };
  // The bar is pushed from the chest to straight arms.
  if (kind === 'bench') return { base: 'idle', lie: true, arms: -0.9 - 0.75 * up, spine: 0 };
  return { base: 'idle', lie: true, arms: -0.4 - 0.9 * up, spine: -1.1 * up };
}
