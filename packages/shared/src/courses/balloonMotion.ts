import { vec3, type Vec3 } from '../math';
import { CHUTE_SECONDS, LIFT_DELAY, RIDE_SECONDS, TAKEOFF_SECONDS, TOUCHDOWN_AT, SUNRISE_SECONDS, type FlightPart } from '../story/flightConstants';

// 0 to 1 with no speed at either end.
const ease = (t: number): number => {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
};

const CHUTE_DESCENT = 5.5;
const CHUTE_OUT = 10.5 / Math.SQRT2;

export function parachuteAt(t: number, basketY: number, spot: { x: number; z: number }, still: boolean): Vec3 {
  if (t < CHUTE_DESCENT) {
    const k = Math.max(0, t) / CHUTE_DESCENT;
    const sway = still ? 0 : 0.35 * Math.sin(t * 2.2) * (1 - k);
    return vec3(-CHUTE_OUT + sway, basketY + 24 - 22 * k, -CHUTE_OUT - sway);
  }
  const u = (t - CHUTE_DESCENT) / (CHUTE_SECONDS - CHUTE_DESCENT);
  // Across first, then down: he has to clear the wall.
  const across = ease(u / 0.7);
  return vec3(spot.x * across - CHUTE_OUT * (1 - across), basketY + 2 * (1 - ease((u - 0.7) / 0.3)), spot.z * across - CHUTE_OUT * (1 - across));
}

const LAND_START = 26;
const TAKEOFF_TRAVEL = 60;
const RIDE_TRAVEL = 170;
const SUNRISE_TRAVEL = 200;
const CRUISE = 85;

// Rides gone by before each part.
const RIDES: Record<FlightPart, number> = { takeoff: 0, stop1: 0, ride1: 0, stop2: 1, ride2: 1, stop3: 2, ride3: 2, stop4: 3, sunrise: 3, board: 3 };

export function journeyAt(part: FlightPart, t: number): { travel: number; climb: number } {
  if (part === 'takeoff') return { travel: TAKEOFF_TRAVEL * ease(t / TAKEOFF_SECONDS), climb: CRUISE * ease(t / TAKEOFF_SECONDS) };
  const travel = TAKEOFF_TRAVEL + RIDE_TRAVEL * RIDES[part];
  if (part === 'sunrise') return { travel: travel + SUNRISE_TRAVEL * ease(t / TOUCHDOWN_AT), climb: CRUISE * (1 - ease((t - LAND_START) / (TOUCHDOWN_AT - LAND_START))) };
  if (part === 'board') return { travel: travel + SUNRISE_TRAVEL, climb: 0 };
  return { travel: travel + (part.startsWith('ride') ? RIDE_TRAVEL * ease(t / RIDE_SECONDS) : 0), climb: CRUISE };
}

const ASTERN = 280;
// Deep enough that a high balloon passes under the group's basket, and no lower than the new ones reach.
const SINK = 22;
const AHEAD = 220;
const BELOW = 60;

export function strangersOffset(part: FlightPart, t: number, coming: boolean): Vec3 {
  if (!part.startsWith('ride')) return vec3(0, 0, 0);
  if (!coming) return vec3(0, 0 - SINK * ease(t / 3), ASTERN * ease((t - 2) / 6));
  return vec3(0, 0 - BELOW * (1 - ease((t - 9) / (RIDE_SECONDS - 9))), 0 - AHEAD * (1 - ease(t / 9)));
}

const UNDER = 22;

// The first stop's balloons wait far ahead on the ground until there is room under us, come in there, then rise.
export function takeoffOffset(t: number): Vec3 {
  const under = Math.max(-UNDER, 16 - journeyAt('takeoff', t).climb);
  return vec3(0, 0 + under * (1 - ease((t - 25) / (TAKEOFF_SECONDS - 25))), 0 - AHEAD * (1 - ease((t - 12) / 13)));
}

export const liftOffset = (sinceRide: number): Vec3 => strangersOffset('ride1', (sinceRide * RIDE_SECONDS) / (RIDE_SECONDS + LIFT_DELAY), true);

const TIPPED = 1.35;
const BUMPING = 3;

export function tipAt(t: number): number {
  const since = t - TOUCHDOWN_AT;
  if (since <= 0) return 0;
  if (since < BUMPING) return 0.08 * Math.abs(Math.sin((Math.PI * since) / 1.5));
  return TIPPED * ease((since - BUMPING) / (SUNRISE_SECONDS - TOUCHDOWN_AT - BUMPING));
}
