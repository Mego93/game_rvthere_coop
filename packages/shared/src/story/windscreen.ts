import { CHARACTER_IDS, type CharacterId } from '../characters';
import {
  ARM_REST_SECONDS, ARM_SECONDS, PUDDLE_STEAM, STEAM_ALONE_MAX, STEAM_ALONE_PER_SECOND, STEAM_PER_PASSENGER, STEAM_PER_SECOND, WIPE_PER_SECOND,
} from './constants';

export interface Windscreen {
  steam: number;
  // The s of wiping each arm has in it, and the s of rest a tired one still needs.
  arms: Partial<Record<CharacterId, { used: number; rest: number }>>;
  wiping: CharacterId[];
}

export interface WindscreenInput {
  passengers: number;
  // The driver, while he holds use; it counts only when he is alone.
  driverWiping: CharacterId | null;
  // The passengers who hold use.
  wiping: CharacterId[];
  // The car has just gone into a puddle fast enough to throw water.
  puddle: boolean;
}

export interface WindscreenView {
  steam: number;
  wiping: CharacterId[];
  tired: CharacterId[];
}

const EPSILON = 1e-6;
const MAX = 100;

export const newWindscreen = (): Windscreen => ({ steam: 0, arms: {}, wiping: [] });

export function stepWindscreen(w: Windscreen, input: WindscreenInput, dt: number): void {
  const alone = input.passengers === 0;
  if (!alone) w.steam = Math.min(MAX, w.steam + (STEAM_PER_SECOND + STEAM_PER_PASSENGER * input.passengers) * dt);
  else if (w.steam < STEAM_ALONE_MAX) w.steam = Math.min(STEAM_ALONE_MAX, w.steam + STEAM_ALONE_PER_SECOND * dt);
  if (input.puddle) w.steam = Math.min(MAX, w.steam + PUDDLE_STEAM);

  const holding = alone ? (input.driverWiping ? [input.driverWiping] : []) : input.wiping;
  w.wiping = [];
  for (const id of CHARACTER_IDS) {
    const arm = (w.arms[id] ??= { used: 0, rest: 0 });
    if (arm.rest > 0) {
      arm.rest = Math.max(0, arm.rest - dt);
      if (arm.rest > EPSILON) continue;
      arm.rest = 0;
      arm.used = 0;
    }
    if (!holding.includes(id)) {
      // An arm left alone recovers as fast as a tired one.
      arm.used = Math.max(0, arm.used - (dt * ARM_SECONDS) / ARM_REST_SECONDS);
      continue;
    }
    w.wiping.push(id);
    w.steam = Math.max(0, w.steam - WIPE_PER_SECOND * dt);
    arm.used += dt;
    if (arm.used >= ARM_SECONDS - EPSILON) arm.rest = ARM_REST_SECONDS;
  }
}

export const windscreenView = (w: Windscreen): WindscreenView => ({
  steam: Math.round(w.steam),
  wiping: w.wiping.filter((id) => (w.arms[id]?.rest ?? 0) === 0),
  tired: CHARACTER_IDS.filter((id) => (w.arms[id]?.rest ?? 0) > 0),
});
