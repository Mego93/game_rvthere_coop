import type { Vec3 } from '@lodgy/shared';
import { zoneAt } from '../../render/terminal/terminalZones';

// A name changes only once the friend is this far past the border.
export const AREA_MARGIN = 0.8;
const HEIGHT_MARGIN = 0.4;

const ZONE_NAMES = { hall: 'Main hall', passport: 'Passport control', baggage: 'Baggage claim', 'duty-free': 'Duty-free', lounge: 'Lounge', apron: 'Apron' };

type Rect = readonly [name: string, x0: number, x1: number, z0: number, z1: number];
const CAFE: Rect = ['Café Atlas', 14, 31, -18, -3.5];
const GATE: Rect = ['Gate 2', 0, 15, 18, 26];
// The first that holds the point names it.
const OUTSIDE: readonly Rect[] = [
  ['Car rental', 56, 96, -132, -96],
  ['Car park', 40, 98, -76, -30],
  ['Service road', 40, 110, -132, 26],
  ['Taxi lane', -12, 56, -88, -72],
  ['Forecourt', -62, 56, -72, -24],
];

const holds = ([, x0, x1, z0, z1]: Rect, x: number, z: number) => x >= x0 && x <= x1 && z >= z0 && z <= z1;

function areaAt(x: number, y: number, z: number): string {
  const zone = zoneAt(x, y, z);
  if (zone === 'outside') return OUTSIDE.find((rect) => holds(rect, x, z))?.[0] ?? 'Airport';
  if (zone === 'bridge+cabin') return z > 55 ? 'Aircraft' : GATE[0];
  if (zone === 'hall' && holds(CAFE, x, z)) return CAFE[0];
  if (zone === 'lounge' && holds(GATE, x, z)) return GATE[0];
  return ZONE_NAMES[zone];
}

export function arrivalPlace({ x, y, z }: Vec3, previous: string | null = null): string {
  const found = areaAt(x, y, z);
  if (previous === null || found === previous) return found;
  const stillNear =
    [-AREA_MARGIN, AREA_MARGIN].some((d) => areaAt(x + d, y, z) === previous || areaAt(x, y, z + d) === previous) ||
    [-HEIGHT_MARGIN, HEIGHT_MARGIN].some((d) => areaAt(x, y + d, z) === previous);
  return stillNear ? previous : found;
}
