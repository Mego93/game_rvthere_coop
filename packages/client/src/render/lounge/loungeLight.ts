import { LAMP_EVERY, LAMP_HEIGHT, moodAt } from '../trolley/laneLight';

// The trolley run's lounge light, worked out once into the vertex colours: its mood and its lamps, hung at other places.

export { LAMP_EVERY, LAMP_HEIGHT };
const LAMP_Z = -1.6;
const LAMP_REACH = 6.5;
// A place well inside the trolley run's lounge.
const { warm: WARM, level: LEVEL, day: DAY } = moodAt(15);

// The lamps hang at 3, -3, 9, -9, so that none stands over the middle of the picture.
export const lampNear = (x: number): number => Math.round((x - 3) / LAMP_EVERY) * LAMP_EVERY + 3;

export function loungeLight(x: number, y: number, z: number, nx: number, ny: number, nz: number): [number, number, number] {
  const key = Math.max(0, nx * -0.35 + ny * 0.62 + nz * 0.7);
  let light = (ny < -0.5 ? 0.44 : 0.46 + 0.1 * Math.max(0, ny)) + 0.34 * key;
  if (z < -3) light *= 1 - Math.min(0.2, (-3 - z) * 0.045);
  const [dx, dy, dz] = [lampNear(x) - x, LAMP_HEIGHT - y, LAMP_Z - z];
  const d = Math.hypot(dx, dy, dz);
  const lamp = d < LAMP_REACH ? (1 - d / LAMP_REACH) ** 2 * (0.4 + 0.6 * Math.max(0, (nx * dx + ny * dy + nz * dz) / (d || 1))) * 1.5 : 0;
  const day = DAY * Math.max(0, 0.35 + 0.65 * (ny * 0.5 - nz * 0.4)) * 0.5;
  return [
    light * LEVEL * (1 + 0.1 * WARM) + lamp + day * 0.9,
    light * LEVEL * (0.985 - 0.01 * WARM) + lamp * 0.92 + day,
    light * LEVEL * (0.985 - 0.1 * WARM) + lamp * 0.8 + day * 1.08,
  ];
}

// Outdoors, behind the glass: the trolley run's low sun.
export { sunLight } from '../trolley/laneLight';
