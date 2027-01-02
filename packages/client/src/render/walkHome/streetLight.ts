import { BAY } from '@lodgy/shared';

// The dawn's light, worked out once into the vertex colours; the slow turn to peach is the material's colour, not this.

export const WALL_Z = -2.6;
export const LAMP_Z = -1.15;
export const LAMP_Y = 3.55;
const LAMP_REACH = 5;

// A lamp stands at every second joint between two bays.
export const lampX = (x: number): number => (Math.round((x / BAY - 0.5) / 2) * 2 + 0.5) * BAY;

export interface Glow {
  x: number;
  y: number;
  z: number;
  reach: number;
  strength: number;
}

const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp = (t: number) => Math.min(1, Math.max(0, t));

function warmth(x: number, y: number, z: number, nx: number, ny: number, nz: number, g: Glow): number {
  const [dx, dy, dz] = [g.x - x, g.y - y, g.z - z];
  const d = Math.hypot(dx, dy, dz);
  if (d >= g.reach) return 0;
  const facing = Math.max(0, (nx * dx + ny * dy + nz * dz) / (d || 1));
  return smooth(1 - d / g.reach) * (0.35 + 0.65 * facing) * g.strength;
}

// Factors of a surface's colour (linear) at a point with this normal; `glows` are the lit windows near it.
export function streetLight(x: number, y: number, z: number, nx: number, ny: number, nz: number, glows: readonly Glow[] = []): [number, number, number] {
  const up = Math.max(0, ny);
  const down = Math.max(0, -ny);
  const front = Math.max(0, nz);
  // Sky from above and ahead, stone bouncing back a little from below.
  const sky = 0.5 + 0.3 * up + 0.24 * front - 0.16 * down;
  let r = sky * 0.93;
  let g = sky * 0.98;
  let b = sky * 1.1;
  // The sun is not up yet: a faint peach from the far right, the way he walks.
  const peach = Math.max(0, nx) * 0.34 + front * 0.07 * clamp(y / 7);
  r += peach * 1.05;
  g += peach * 0.72;
  b += peach * 0.5;
  // Corners between wall and ground hold less light.
  if (z < -1.6) {
    const near = clamp((-1.6 - z) / 1);
    const low = 1 - 0.3 * near * (1 - clamp(y / 1.1));
    r *= low;
    g *= low;
    b *= low;
  }
  let lamp = warmth(x, y, z, nx, ny, nz, { x: lampX(x), y: LAMP_Y, z: LAMP_Z, reach: LAMP_REACH, strength: 0.85 });
  for (const glow of glows) lamp += warmth(x, y, z, nx, ny, nz, glow);
  return [r + lamp * 1.1, g + lamp * 0.74, b + lamp * 0.38];
}
