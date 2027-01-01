// The light of the trolley run's lounge, worked out once into the vertex colours: warm, a lamp every few metres, daylight through the windows behind.

export const LAMP_EVERY = 6;
export const LAMP_HEIGHT = 5.4;
const LAMP_Z = -1.6;
const LAMP_REACH = 6.5;
const WARM = 0.75;
const LEVEL = 0.9;
const DAY = 0.3;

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
    light * LEVEL * (0.985 - 0.01 * WARM) + lamp * 0.8 + day,
    light * LEVEL * (0.97 - 0.15 * WARM) + lamp * 0.52 + day * 1.12,
  ];
}

// Outdoors, behind the glass: a low sun from the left.
export function sunLight(nx: number, ny: number, nz: number): [number, number, number] {
  const sun = Math.max(0, nx * -0.45 + ny * 0.6 + nz * 0.66);
  return [0.5 + 0.72 * sun, 0.53 + 0.6 * sun, 0.62 + 0.42 * sun];
}
