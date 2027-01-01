import { ARRIVAL_DECOR, ARRIVAL_ZONES, TERMINAL, type ZoneName } from '@lodgy/shared';
import { zoneAt } from './terminalZones';

// The inside is lit once, into the vertex colours: neutral ambient, a soft key from above, a pool under every lamp, daylight through the glass front and a little shade where things meet the floor. It costs nothing to draw, on a phone too.

export interface Lamp {
  x: number;
  y: number;
  z: number;
  zone: ZoneName;
  strength: number;
  radius: number;
}

const lamp = (x: number, y: number, z: number, strength: number, radius: number): Lamp => ({ x, y, z, zone: zoneAt(x, y, z), strength, radius });

export const LAMPS: readonly Lamp[] = [
  ...ARRIVAL_DECOR.filter((d) => d.kind === 'lantern').map((d) => lamp(d.pos.x, d.pos.y, d.pos.z, 0.42, 9)),
  // Downlights: the café, the check-in, the rooms under the lounge, the lounge itself and the cabin.
  ...[[22, -7], [-18, -12], [13, -19], [-13, -19], [0, -2]].map(([x, z]) => lamp(x!, 6.5, z!, 0.22, 10)),
  ...[-32, -20, -6, 6, 20, 32].flatMap((x) => [8, 20].map((z) => lamp(x, 3.4, z, 0.2, 7))),
  ...[-32, -10, 10, 32].flatMap((x) => [9, 21].map((z) => lamp(x, 7.4, z, 0.18, 8))),
  ...[-18, -10, -2, 6].map((x) => lamp(x, 5.5, 58, 0.22, 5)),
];

// bakedLight runs once a vertex, so each zone's lamps and floors are picked out once.
const lampsIn = new Map<ZoneName, Lamp[]>();
for (const l of LAMPS) lampsIn.set(l.zone, [...(lampsIn.get(l.zone) ?? []), l]);
const floorsOf = (name: ZoneName): number[] => ARRIVAL_ZONES.filter((z) => z.name === name).map((z) => z.floor);
const raised: Partial<Record<ZoneName, number[]>> = { lounge: floorsOf('lounge'), 'bridge+cabin': floorsOf('bridge+cabin') };

const floorOf = (zone: ZoneName, y: number): number => raised[zone]?.find((floor) => y >= floor - 0.7) ?? 0;

// The light on a point with this normal in this zone, as factors of the surface's colour (linear).
export function bakedLight(x: number, y: number, z: number, nx: number, ny: number, nz: number, zone: ZoneName): [number, number, number] {
  const sky = ny < -0.5 ? 0.8 : 0.66 + 0.16 * Math.max(0, ny) + 0.14 * Math.max(0, nx * 0.45 + ny * 0.55 + nz * 0.7) + 0.05 * Math.abs(nx);
  let r = sky;
  let g = sky * 0.995;
  let b = sky * 0.985;
  for (const l of lampsIn.get(zone) ?? []) {
    const dx = l.x - x;
    const dy = l.y - y;
    const dz = l.z - z;
    // Clearly out of reach: skip before the dearer hypot, which still decides the rim.
    if (dx * dx + dy * dy + dz * dz > l.radius * l.radius * 1.000001) continue;
    const d = Math.hypot(dx, dy, dz);
    if (d >= l.radius) continue;
    const fall = (1 - d / l.radius) ** 2;
    const facing = 0.45 + 0.55 * Math.max(0, (nx * dx + ny * dy + nz * dz) / (d || 1));
    const add = l.strength * fall * facing * 1.1;
    r += add;
    g += add * 0.92;
    b += add * 0.8;
  }
  if (zone === 'hall' && z < TERMINAL.z1 + 11) {
    const day = 0.2 * (1 - Math.max(0, z - TERMINAL.z1) / 11);
    r += day * 0.9;
    g += day;
    b += day * 1.1;
  }
  // Daylight through the lounge's glass wall.
  if (zone === 'lounge' && z > TERMINAL.z0 - 9) {
    const day = 0.26 * (1 - Math.max(0, TERMINAL.z0 - z) / 9);
    r += day * 0.92;
    g += day;
    b += day * 1.08;
  }
  // The passport and baggage halls are lit a little cool.
  if (zone === 'passport' || zone === 'baggage') {
    r *= 0.96;
    b *= 1.04;
  }
  // Corners and the foot of the outer walls fall into shade.
  if (ny > 0.5 && zone !== 'apron' && zone !== 'bridge+cabin') {
    const toWall = Math.min(TERMINAL.x1 - Math.abs(x), Math.max(0, z - TERMINAL.z1), Math.max(0, TERMINAL.z0 - z), Math.abs(z - 4), Math.abs(Math.abs(x) - 12) + (z < 4 ? 9 : 0));
    const dim = 0.84 + 0.16 * Math.min(1, Math.max(0, toWall) / 2.2);
    r *= dim;
    g *= dim;
    b *= dim;
  }
  const height = y - floorOf(zone, y);
  const shade = Math.abs(ny) < 0.5 && height < 0.7 ? 0.74 + (0.26 * Math.max(0, height)) / 0.7 : 1;
  // White must not burn out: walls stay under full white so that figures and signs read.
  const cap = 1.12;
  return [Math.min(cap, r * shade), Math.min(cap, g * shade), Math.min(cap, b * shade)];
}
