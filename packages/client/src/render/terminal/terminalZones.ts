import { ARRIVAL_ZONES, type ZoneName } from '@lodgy/shared';

// How far under its floor a point still counts as in a zone: little under an upper floor, where a camera over a ground room reaches the slab.
const UNDER = 0.6;
const UNDER_UPPER = 0.2;

// Which zone a point is in: the rectangle with the highest floor at or under it, else 'outside'.
export function zoneAt(x: number, y: number, z: number): ZoneName {
  let found: ZoneName = 'outside';
  let floor = -Infinity;
  for (const zone of ARRIVAL_ZONES) {
    if (x < zone.x0 || x > zone.x1 || z < zone.z0 || z > zone.z1) continue;
    if (y < zone.floor - (zone.floor > 0 ? UNDER_UPPER : UNDER) || y > zone.ceiling + 0.6 || zone.floor <= floor) continue;
    found = zone.name;
    floor = zone.floor;
  }
  return found;
}

// What each zone can see besides itself, by hand: the openings of the layout, the gallery, the stairs, the glass front and the lounge's glass wall.
const PAIRS: readonly (readonly [ZoneName, ZoneName])[] = [
  ['hall', 'passport'],
  ['hall', 'baggage'],
  ['hall', 'duty-free'],
  ['hall', 'lounge'],
  ['hall', 'outside'],
  ['passport', 'baggage'],
  ['passport', 'duty-free'],
  ['passport', 'outside'],
  ['baggage', 'lounge'],
  ['baggage', 'apron'],
  ['baggage', 'outside'],
  ['duty-free', 'outside'],
  ['lounge', 'bridge+cabin'],
  ['lounge', 'apron'],
  ['lounge', 'outside'],
  ['bridge+cabin', 'apron'],
  ['apron', 'outside'],
];

export const ZONE_NAMES: readonly ZoneName[] = ['hall', 'passport', 'baggage', 'duty-free', 'lounge', 'bridge+cabin', 'apron', 'outside'];

export const sees = (from: ZoneName, to: ZoneName): boolean => from === to || PAIRS.some(([a, b]) => (a === from && b === to) || (a === to && b === from));
