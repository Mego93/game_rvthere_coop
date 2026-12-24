import { GYM_REPS_MIN, VILLA_POOL_RECT, type CharacterId, type StoryStateMessage, type Vec3 } from '@lodgy/shared';

export interface GymView {
  total: string;
  own: string;
  ring: boolean;
}

export function gymView(gym: StoryStateMessage['gym'], character: CharacterId | null, atPlace: boolean, pending: boolean): GymView | null {
  if (!gym || !character || !pending) return null;
  const mine = gym.mine[character] ?? 0;
  return { total: `${gym.done} / ${gym.goal} reps`, own: `Yours: ${mine}${mine < GYM_REPS_MIN ? ` (at least ${GYM_REPS_MIN})` : ''}`, ring: atPlace };
}

// Feet this far under the lawn are in the water.
const WATER_FEET = -0.3;

export const inPool = (feet: Vec3): boolean =>
  feet.y < WATER_FEET && feet.x > VILLA_POOL_RECT.x0 && feet.x < VILLA_POOL_RECT.x1 && feet.z > VILLA_POOL_RECT.z0 && feet.z < VILLA_POOL_RECT.z1;

export function floatStep(on: boolean, { feet, use, moving }: { feet: Vec3 | null; use: boolean; moving: boolean }): { on: boolean; send: boolean } {
  const next = feet !== null && use && !moving && inPool(feet);
  return { on: next, send: next !== on };
}

const SPLASH_REACH = 3;

export const wetBy = (jumper: string, splash: Vec3, self: string, feet: Vec3 | null): boolean =>
  jumper !== self && feet !== null && Math.hypot(splash.x - feet.x, splash.z - feet.z) <= SPLASH_REACH;

export function poolLine(pool: StoryStateMessage['pool'], character: CharacterId | null, present: readonly CharacterId[], inWater: boolean): string | null {
  if (!pool || !character || !inWater) return null;
  return `Pool: ${present.filter((id) => pool.stayed.includes(id)).length} of ${present.length} have had their swim`;
}

export const SUNSET_SECONDS = 3;

export const sunsetBlend = (since: number | null, now: number): number => (since === null ? 0 : Math.min(1, Math.max(0, (now - since) / SUNSET_SECONDS)));

