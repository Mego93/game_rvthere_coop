import type { CharacterId } from '../characters';
import { VILLA_POOL_RECT } from '../courses/villaSolids';
import type { Vec3 } from '../math';
import {
  CANNONBALLS_A_DAY, CANNONBALL_HAPPINESS, FLOAT_HAPPINESS_DAY_LIMIT, FLOAT_HAPPINESS_PER_SECOND, FLOAT_TIREDNESS_DAY_LIMIT, FLOAT_TIREDNESS_PER_SECOND, POOL_STAY_SECONDS,
} from './constants';

const WATER_Y = -0.3;
const CANNONBALL_SPEED = 2;
// Feet higher than this are above the lawn.
const ABOVE_LAWN = 0.05;

export interface Swimmer {
  // s in the water today.
  wetFor: number;
  tiredness: number;
  happiness: number;
  cannonballs: number;
  wet: boolean;
  // Above the lawn since he last stood below it.
  high: boolean;
  vy: number;
}

export type Pool = Partial<Record<CharacterId, Swimmer>>;

export const newPool = (): Pool => ({});

export const inWater = (pos: Vec3): boolean =>
  pos.y < WATER_Y && pos.x >= VILLA_POOL_RECT.x0 && pos.x <= VILLA_POOL_RECT.x1 && pos.z >= VILLA_POOL_RECT.z0 && pos.z <= VILLA_POOL_RECT.z1;

export interface SwimStep {
  pos: Vec3;
  vy: number;
  moving: boolean;
  // He asks to float.
  floating: boolean;
}

export interface SwimResult {
  // What to add to his needs.
  tiredness: number;
  happiness: number;
  splash: boolean;
  floating: boolean;
}

export function stepSwimmer(pool: Pool, id: CharacterId, dt: number, step: SwimStep): SwimResult {
  const s = (pool[id] ??= { wetFor: 0, tiredness: 0, happiness: 0, cannonballs: 0, wet: false, high: false, vy: 0 });
  const wet = inWater(step.pos);
  const result: SwimResult = { tiredness: 0, happiness: 0, splash: false, floating: wet && step.floating && !step.moving };
  if (wet && !s.wet && s.high && Math.min(s.vy, step.vy) <= -CANNONBALL_SPEED) {
    result.splash = true;
    if (s.cannonballs < CANNONBALLS_A_DAY) result.happiness += CANNONBALL_HAPPINESS;
    s.cannonballs += 1;
  }
  if (wet) {
    s.wetFor += dt;
    s.high = false;
  } else if (step.pos.y > ABOVE_LAWN) s.high = true;
  else if (step.vy > -0.1) s.high = false;
  s.wet = wet;
  s.vy = step.vy;
  if (result.floating) {
    const tiredness = Math.max(FLOAT_TIREDNESS_DAY_LIMIT - s.tiredness, FLOAT_TIREDNESS_PER_SECOND * dt);
    const happiness = Math.min(FLOAT_HAPPINESS_DAY_LIMIT - s.happiness, FLOAT_HAPPINESS_PER_SECOND * dt);
    s.tiredness += tiredness;
    s.happiness += happiness;
    result.tiredness += tiredness;
    result.happiness += happiness;
  }
  return result;
}

export const stayedIn = (pool: Pool, id: CharacterId): boolean => (pool[id]?.wetFor ?? 0) >= POOL_STAY_SECONDS - 1e-6;

export const poolDone = (pool: Pool, present: readonly CharacterId[]): boolean => present.length > 0 && present.every((id) => stayedIn(pool, id));

// Both of today's floating limits are used up.
export const floatedOut = (pool: Pool, id: CharacterId): boolean =>
  (pool[id]?.tiredness ?? 0) <= FLOAT_TIREDNESS_DAY_LIMIT + 1e-6 && (pool[id]?.happiness ?? 0) >= FLOAT_HAPPINESS_DAY_LIMIT - 1e-6;
