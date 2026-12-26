import { hash, noise } from '../campGeometry';
import { journeyAt } from './shared';

// The land under the flight, in its own coordinates: x as the scene's, z the scene's less the travel.

export const LAND = { halfX: 420, from: -1250, to: 470 } as const;
// The sandy fields the balloon leaves and lands on.
export const FIELDS_Z = [0, 0 - journeyAt('board', 0).travel] as const;
export const FIELD_FLAT = 26;
// Where the fields' sand is drawn: the top of what the landed friends walk on, under the basket's floor.
export const GROUND_Y = -0.2;

// The same kind of noise as the camp's from a table, quick enough to paint with.
const TABLE = Float32Array.from({ length: 65536 }, (_, i) => hash(i & 255, i >> 8));
export function fastNoise(x: number, z: number, size: number): number {
  const u = x / size;
  const v = z / size;
  const i = Math.floor(u);
  const j = Math.floor(v);
  const a = (u - i) * (u - i) * (3 - 2 * (u - i));
  const b = (v - j) * (v - j) * (3 - 2 * (v - j));
  const at = (p: number, q: number) => TABLE[((q & 255) << 8) | (p & 255)]!;
  const low = at(i, j) + (at(i + 1, j) - at(i, j)) * a;
  const high = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * a;
  return low + (high - low) * b;
}

export const smooth = (from: number, to: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

// Dry river beds crossing the way, and one running along it.
const RIVERS: readonly ((x: number, z: number) => number)[] = [
  ...[[-165, 0.2, 1], [-455, -0.25, 4], [-985, 0.15, 2], [235, -0.1, 5]].map(([at, slope, phase]) => (x: number, z: number) => Math.abs(z - at! - slope! * x - 46 * Math.sin(x / 88 + phase!) - 17 * Math.sin(x / 33 + phase! * 2)) * 0.9),
  (x, z) => Math.abs(x + 150 - 48 * Math.sin(z / 118) - 15 * Math.sin(z / 41 + 2)),
];
export const riverAt = (x: number, z: number): number => Math.min(...RIVERS.map((river) => river(x, z)));

// Tracks: two along the way and three across it.
const TRACKS: readonly ((x: number, z: number) => number)[] = [
  (x, z) => Math.abs(x - 34 - 26 * Math.sin(z / 137) - 9 * Math.sin(z / 49)),
  (x, z) => Math.abs(x + 74 + 34 * Math.sin(z / 171 + 1.4)),
  ...[[-68, 0.45, 0.5], [-390, -0.6, 3], [-830, 0.3, 5]].map(([at, slope, phase]) => (x: number, z: number) => Math.abs(z - at! - slope! * x - 24 * Math.sin(x / 63 + phase!)) * 0.85),
];
export const trackAt = (x: number, z: number): number => Math.min(...TRACKS.map((track) => track(x, z)));

export const VILLAGES: readonly { x: number; z: number; houses: number; turn: number }[] = [
  { x: -96, z: -128, houses: 17, turn: 0.3 },
  { x: 128, z: -318, houses: 20, turn: 1.9 },
  { x: -205, z: -590, houses: 14, turn: 0.9 },
  { x: 96, z: -880, houses: 18, turn: 2.6 },
  { x: -120, z: 120, houses: 12, turn: 1.2 },
  { x: 215, z: -40, houses: 13, turn: 0.4 },
];

export const GROVES: readonly { x: number; z: number; rx: number; rz: number; share: number }[] = [
  { x: -76, z: -158, rx: 44, rz: 30, share: 0.22 },
  { x: 92, z: -300, rx: 40, rz: 55, share: 0.17 },
  { x: -66, z: -440, rx: 55, rz: 34, share: 0.2 },
  { x: 60, z: 78, rx: 26, rz: 30, share: 0.1 },
  { x: 72, z: -650, rx: 34, rz: 50, share: 0.13 },
  { x: -84, z: -968, rx: 60, rz: 34, share: 0.18 },
];

// Cultivated ground lies in a patchwork beside each village: irregular plots, each with its earth bank.
const PLOT = 15;
const FARMS = VILLAGES.map((v) => ({ x: v.x + Math.cos(v.turn) * 30, z: v.z + Math.sin(v.turn) * 30, cos: Math.cos(v.turn), sin: Math.sin(v.turn), village: v }));

// Null off the farms; else how far to the plot's bank (m) and a number of its own.
export function plotAt(x: number, z: number): { bank: number; kind: number } | null {
  const farm = FARMS.find((f) => Math.abs(f.x - x) < 75 && Math.abs(f.z - z) < 75);
  if (!farm) return null;
  const spread = Math.hypot(x - farm.x, z - farm.z) + (fastNoise(x, z, 23) - 0.5) * 38;
  if (spread > 48 || Math.hypot(x - farm.village.x, z - farm.village.z) < 17) return null;
  // Longer one way than the other, and a little bent.
  const bent = (fastNoise(x + 50, z, 19) - 0.5) * 5;
  const u = ((x - farm.x) * farm.cos + (z - farm.z) * farm.sin + bent) / (PLOT * 1.25);
  const v = (-(x - farm.x) * farm.sin + (z - farm.z) * farm.cos - bent) / (PLOT * 0.8);
  let first = 9;
  let second = 9;
  let kind = 0;
  for (let i = Math.floor(u) - 1; i <= Math.floor(u) + 1; i++) {
    for (let j = Math.floor(v) - 1; j <= Math.floor(v) + 1; j++) {
      // City blocks' distance gives straight-sided plots.
      const d = Math.max(Math.abs(u - i - 0.15 - 0.7 * hash(i + 7, j)), Math.abs(v - j - 0.15 - 0.7 * hash(i, j + 13)));
      if (d < first) {
        second = first;
        first = d;
        kind = hash(i + 29, j + 31);
      } else if (d < second) second = d;
    }
  }
  return { bank: ((second - first) / 2) * PLOT, kind };
}

export const fieldDistance = (x: number, z: number): number => Math.min(...FIELDS_Z.map((at) => Math.hypot(x, z - at)));

// m above the fields. Gentle near the way, more rugged far to the sides.
export function heightAt(x: number, z: number): number {
  const flat = smooth(FIELD_FLAT, 95, fieldDistance(x, z));
  if (flat === 0) return 0;
  const roll = (noise(x + 31, z - 17, 96) - 0.5) * 9 + (noise(x, z, 39) - 0.5) * 3.2 + (noise(x - 7, z + 3, 17) - 0.5) * 0.7;
  const hills = smooth(70, 230, Math.abs(x)) * Math.max(0, noise(x + 200, z, 150) - 0.3) * 30;
  const river = Math.exp(-((riverAt(x, z) / 10) ** 2)) * 3.2;
  return flat * (roll + hills - river);
}
