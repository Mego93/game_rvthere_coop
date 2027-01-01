import { clamp } from '../../math';

// Luiz on the trolley: the balance he keeps by leaning, and his stomach.

export interface Balance {
  // -1 to 1, toward the plane when positive; 1 either way tips the trolley over.
  tilt: number;
  rate: number;
}

export interface BalanceStep {
  lean: number;
  speed: number;
  slope: number;
  belt: boolean;
  bump: boolean;
  rand: () => number;
}

const RIGHTING = 2;
const FALLING = 4.5;
const FALLS_FROM = 0.35;
const DAMPING = 1.2;
const LEAN_FORCE = 2.6;
const KICK = 0.3;
const KICK_SPEED_MAX = 3.2;
const SLOPE_FORCE = 2.4;
const SHAKE = { slope: 10, belt: 10 };

export const newBalance = (): Balance => ({ tilt: 0, rate: 0 });

// True on the tick it tips over; it is then upright again.
export function stepBalance(b: Balance, dt: number, s: BalanceStep): boolean {
  const moving = Math.min(1, Math.abs(s.speed) / 2.5);
  const size = Math.abs(b.tilt);
  let force = Math.sign(b.tilt) * (FALLING * Math.max(0, size - FALLS_FROM) - RIGHTING * size) - DAMPING * b.rate + LEAN_FORCE * clamp(s.lean, -1, 1);
  if (moving > 0 && s.slope !== 0) force += (-SLOPE_FORCE * s.slope + SHAKE.slope * (s.rand() - 0.5) * 0.5) * moving;
  if (moving > 0 && s.belt) force += SHAKE.belt * (s.rand() - 0.5) * 0.5 * moving;
  b.rate += force * dt;
  if (s.bump) b.rate += (s.rand() < 0.5 ? -1 : 1) * KICK * Math.min(KICK_SPEED_MAX, Math.abs(s.speed)) * (0.8 + 0.4 * s.rand());
  b.tilt += b.rate * dt;
  if (Math.abs(b.tilt) < 1) return false;
  b.tilt = 0;
  b.rate = 0;
  return true;
}

export const botLean = (b: Balance): number => clamp(-(2.4 * b.tilt + 1.1 * b.rate), -1, 1);

export const addNausea = (nausea: number, by: number): number => clamp(nausea + by, 0, 100);
