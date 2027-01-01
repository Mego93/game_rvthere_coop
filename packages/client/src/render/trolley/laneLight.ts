import { LANE_AREAS, floorAt } from './shared';

// The light is worked out once, into the vertex colours: a mood for each area, a lamp every few metres, daylight from the windows behind.

export interface Mood {
  // -1 cold to 1 warm.
  warm: number;
  level: number;
  // Daylight through the glass behind the lane.
  day: number;
}

const MOODS: readonly Mood[] = [
  { warm: 0.22, level: 0.96, day: 0.3 },
  { warm: 0.14, level: 1.03, day: 0 },
  { warm: -0.12, level: 1.02, day: 0 },
  { warm: 0.02, level: 1, day: 0.5 },
  { warm: -0.02, level: 1.08, day: 0.4 },
];
const BLEND = 4;
export const LAMP_EVERY = 6;
export const LAMP_HEIGHT = 5.4;
const LAMP_Z = -1.6;
const LAMP_REACH = 6.5;

export function moodAt(x: number): Mood {
  const i = Math.max(0, LANE_AREAS.findIndex((a) => x < a.x1));
  const area = LANE_AREAS[x >= LANE_AREAS.at(-1)!.x0 ? LANE_AREAS.length - 1 : i]!;
  const at = LANE_AREAS.indexOf(area);
  const mood = MOODS[at]!;
  const mix = (other: Mood | undefined, away: number): Mood => {
    if (!other || away >= BLEND) return mood;
    const k = 0.5 * (1 - away / BLEND);
    return { warm: mood.warm + (other.warm - mood.warm) * k, level: mood.level + (other.level - mood.level) * k, day: mood.day + (other.day - mood.day) * k };
  };
  return x - area.x0 < area.x1 - x ? mix(MOODS[at - 1], x - area.x0) : mix(MOODS[at + 1], area.x1 - x);
}

// The light on a point with this normal, as factors of its colour (linear).
export function laneLight(x: number, y: number, z: number, nx: number, ny: number, nz: number): [number, number, number] {
  const mood = moodAt(x);
  // From the front and above, so what faces the camera has shape.
  const key = Math.max(0, nx * -0.35 + ny * 0.62 + nz * 0.7);
  let light = (ny < -0.5 ? 0.44 : 0.46 + 0.1 * Math.max(0, ny)) + 0.34 * key;
  // What stands back in the hall steps back in the picture too.
  if (z < -3) light *= 1 - Math.min(0.2, (-3 - z) * 0.045);
  const nearest = Math.round(x / LAMP_EVERY) * LAMP_EVERY;
  const [dx, dy, dz] = [nearest - x, floorAt(nearest) + LAMP_HEIGHT - y, LAMP_Z - z];
  const d = Math.hypot(dx, dy, dz);
  const lamp = d < LAMP_REACH ? (1 - d / LAMP_REACH) ** 2 * (0.4 + 0.6 * Math.max(0, (nx * dx + ny * dy + nz * dz) / (d || 1))) * 1.5 : 0;
  const day = mood.day * Math.max(0, 0.35 + 0.65 * (ny * 0.5 - nz * 0.4)) * 0.5;
  const w = mood.warm;
  return [
    light * mood.level * (1 + 0.1 * w) + lamp + day * 0.9,
    light * mood.level * (0.985 - 0.01 * w) + lamp * 0.92 + day,
    light * mood.level * (0.985 - 0.1 * w) + lamp * 0.8 + day * 1.08,
  ];
}

// Outdoors, behind the glass: a low sun from the left.
export function sunLight(nx: number, ny: number, nz: number): [number, number, number] {
  const sun = Math.max(0, nx * -0.45 + ny * 0.6 + nz * 0.66);
  return [0.5 + 0.72 * sun, 0.53 + 0.6 * sun, 0.62 + 0.42 * sun];
}
