// The drawn shape of the stony desert's hills, where the car cannot go: beyond the boundary ridge's foot and on the far land. The course's ground is untouched.
import { hashSeed } from '@lodgy/shared';

export const STONY_COURSE = 'agafay';
// m from the road; nearer than this the drawn ground is the solid one.
export const HILL_FROM = 104;
const HILL_FULL = 116;
const FAR_FULL = 90;

const smoothstep = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

const seed = hashSeed('stony-hills');
const lattice = (i: number, j: number) => (Math.imul(Math.imul(i, 0x27d4eb2d) ^ Math.imul(j, 0x165667b1) ^ seed, 0x2545f491) >>> 0) / 4294967296;

function noise(x: number, z: number, spacing: number): number {
  const u = x / spacing;
  const v = z / spacing;
  const i = Math.floor(u);
  const j = Math.floor(v);
  const a = smoothstep(u - i);
  const b = smoothstep(v - j);
  const low = lattice(i, j) + (lattice(i + 1, j) - lattice(i, j)) * a;
  const high = lattice(i, j + 1) + (lattice(i + 1, j + 1) - lattice(i, j + 1)) * a;
  return low + (high - low) * b;
}

// 1 along the bottom of a winding rain-cut fold, 0 well away from one.
export function gullyAt(x: number, z: number): number {
  const wander = (noise(x, z, 31) - 0.5) * 18;
  const crease = 1 - Math.abs(noise(x + wander, z - wander, 17) * 2 - 1);
  return Math.max(0, (crease - 0.6) / 0.4) ** 2;
}

// 0 in the hollows to 1 on the rounded tops.
export const domeAt = (x: number, z: number): number => smoothstep((noise(x, z, 56) * 0.75 + noise(x, z, 23) * 0.25 - 0.3) / 0.5);

// m added to the drawn ground at (x, z), `d` m from the road.
export function stonyRise(x: number, z: number, d: number): number {
  if (d <= HILL_FROM) return 0;
  return smoothstep((d - HILL_FROM) / (HILL_FULL - HILL_FROM)) * (domeAt(x, z) * 17 - 2.5 - gullyAt(x, z) * 3.2);
}

// m added to the far land, `gap` m beyond the last tile.
export function stonyFarHills(x: number, z: number, gap: number): number {
  if (gap <= 0) return 0;
  return smoothstep(gap / FAR_FULL) * 30 * smoothstep((noise(x, z, 190) - 0.3) / 0.55);
}

// The drawn ground's colour factor: pale crests, darker folds and faint level bands of rock.
export function stonyShade(x: number, y: number, z: number, d: number): [number, number, number] {
  const far = smoothstep((d - 45) / 55);
  const fold = gullyAt(x, z) * far;
  const crest = (domeAt(x, z) - 0.4) * 0.3 * far;
  const band = Math.sin(y * 1.7 + noise(x, z, 40) * 5) * 0.05 * far;
  const light = 1 + crest + band - fold * 0.42;
  return [light, light * (1 - fold * 0.05), light * (1 - fold * 0.09)];
}
