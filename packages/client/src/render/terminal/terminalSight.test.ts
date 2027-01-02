import { ARRIVAL_WALL_BOXES, LOUNGE_FLOOR, ROOM_HEIGHT, TERMINAL, TERMINAL_GROUND, mulberry32, type Box } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { FRONT_GLASS, LOUNGE_GLASS } from './terminalShell';
import { PORTALS, inSight, sightFrom, type Bounds } from './terminalSight';
import { zoneAt } from './terminalZones';

type P = { x: number; y: number; z: number };
const p = (x: number, y: number, z: number): P => ({ x, y, z });
const around = (x: number, y: number, z: number, r = 0.1): Bounds => ({ min: p(x - r, y - r, z - r), max: p(x + r, y + r, z + r) });
const seen = (eye: P, x: number, y: number, z: number, r = 0.1) => inSight(sightFrom(eye), zoneAt(x, y, z), around(x, y, z, r));

describe('terminal sight', () => {
  it('lists portals with four corners or none', () => {
    for (const portal of PORTALS) if (portal.corners) expect(portal.corners).toHaveLength(4);
    expect(PORTALS.some((q) => q.a === 'apron' && q.b === 'outside' && q.corners === null)).toBe(true);
  });

  it('narrows the hall seen from the passport hall', () => {
    const eye = p(0, 1.6, 22);
    for (const x of [-35, 35]) expect(seen(eye, x, 1, -10, 1)).toBe(false);
    expect(seen(eye, -21, 0.5, 10, 1)).toBe(false);
    expect(seen(eye, 0, 1, -10, 1)).toBe(true);
    expect(seen(eye, 0, 1, -30, 1)).toBe(true);
    expect(seen(eye, 60, 1, -30, 1)).toBe(false);
  });

  it('hides most of the duty free from the baggage hall corner', () => {
    const eye = p(-36, 1.6, 23.2);
    for (const [x, z] of [[26, 8], [38, 24.5], [16, 6]] as const) expect(seen(eye, x, 1, z, 0.5)).toBe(false);
  });

  it('sees all of the hall from its centre', () => {
    const eye = p(0, 1.6, -10);
    for (const x of [-39, 0, 39]) for (const z of [-23, -10, 3]) expect(seen(eye, x, 1, z)).toBe(true);
  });

  it('sees the hall from outside, and the apron through the building', () => {
    const eye = p(0, 1.6, -26);
    expect(seen(eye, 0, 1, -10)).toBe(true);
    expect(seen(eye, -30, 1, 0)).toBe(true);
    // Up through the glass front, the gallery and the lounge's glass.
    expect(seen(p(0, 1.6, -60), 0, 1, 40, 0.5)).toBe(false);
    expect(seen(p(0, 7, -40), 0, 5.9, 40, 0.5)).toBe(true);
  });

  it('sees both rooms from a doorway', () => {
    const eye = p(0, 1.6, 3.9);
    for (const [x, z] of [[-30, -20], [30, -20], [-11, 5], [11, 25]] as const) expect(seen(eye, x, 1, z)).toBe(true);
  });

  it('hides what the building covers from the apron', () => {
    const eye = p(0, 1.6, 40);
    expect(seen(eye, 0, 1, -40, 1)).toBe(false);
    expect(seen(eye, 15, 1, -35, 1)).toBe(false);
    expect(seen(eye, 90, 3, 10, 3)).toBe(true);
    expect(seen(eye, 0, 1, 60, 1)).toBe(true);
    expect(seen(p(-60, 1.6, 0), 60, 1, 0, 1)).toBe(false);
    expect(seen(p(-60, 1.6, 0), -50, 1, 40, 1)).toBe(true);
  });

  it('sees everything from above', () => {
    const eye = p(0, 12, 15);
    expect(seen(eye, 0, 1, -40, 1)).toBe(true);
    expect(seen(eye, -30, 1, 10)).toBe(true);
  });
});

const solid = (b: Box): Bounds => ({
  min: p(b.center.x - b.halfExtents.x, b.center.y - b.halfExtents.y, b.center.z - b.halfExtents.z),
  max: p(b.center.x + b.halfExtents.x, b.center.y + b.halfExtents.y, b.center.z + b.halfExtents.z),
});

// The front and back walls with their glass bands taken out.
const unglazed = (s: Bounds): Bounds[] => {
  const mid = (s.min.z + s.max.z) / 2;
  const glass = s.max.z - s.min.z > 0.5 ? null : Math.abs(mid - TERMINAL.z1) < 0.05 ? FRONT_GLASS : Math.abs(mid - TERMINAL.z0) < 0.05 ? LOUNGE_GLASS : null;
  if (!glass) return [s];
  const out: Bounds[] = [];
  if (s.min.y < glass.from) out.push({ min: s.min, max: p(s.max.x, Math.min(s.max.y, glass.from), s.max.z) });
  if (s.max.y > glass.to) out.push({ min: p(s.min.x, Math.max(s.min.y, glass.to), s.min.z), max: s.max });
  return out;
};

const { terminal, interior, lintels, bridge, plane } = ARRIVAL_WALL_BOXES;
const slabs = TERMINAL_GROUND.filter((g) => Math.abs(g.center.y + g.halfExtents.y - LOUNGE_FLOOR) < 0.01 && Math.abs(g.center.y - g.halfExtents.y - ROOM_HEIGHT) < 0.01);
const OPAQUE: readonly Bounds[] = [...[...terminal, ...interior, ...lintels, ...bridge, ...plane].map(solid).flatMap(unglazed), ...slabs.map(solid)];

function crosses(a: P, b: P, s: Bounds): boolean {
  let near = 0;
  let far = 1;
  for (const k of ['x', 'y', 'z'] as const) {
    const d = b[k] - a[k];
    if (d === 0) {
      if (a[k] < s.min[k] || a[k] > s.max[k]) return false;
      continue;
    }
    const t0 = (s.min[k] - a[k]) / d;
    const t1 = (s.max[k] - a[k]) / d;
    near = Math.max(near, Math.min(t0, t1));
    far = Math.min(far, Math.max(t0, t1));
  }
  return near <= far;
}

const EYES: readonly (readonly [number, number, number, number, number, number])[] = [
  // x0, x1, z0, z1, floor, highest eye
  [-40, 40, -24, 4, 0, 7.9],
  [-12, 12, 4, 26, 0, 3.6],
  [-40, -12, 4, 26, 0, 3.6],
  [12, 40, 4, 26, 0, 3.6],
  [-40, 40, 4, 26, 4, 7.9],
  [6, 9, 26, 56.3, 4, 5.8],
  [-24, 10, 56.3, 59.7, 3.5, 5.6],
  [-60, 60, 26, 80, 0, 7.9],
  [-60, 60, -60, -24, 0, 7.9],
];

describe('terminal sight against rays', () => {
  it('never hides what a clear line reaches', () => {
    const random = mulberry32(43);
    const within = (a: number, b: number) => a + random() * (b - a);
    const misses: string[] = [];
    let clear = 0;
    let blocked = 0;
    let kept = 0;
    for (const [x0, x1, z0, z1, floor, top] of EYES) {
      for (let e = 0; e < 250; e++) {
        const player = e % 2 === 0;
        const eye = p(within(x0, x1), player ? floor + 1.6 : within(floor + 1, top), within(z0, z1));
        const sight = sightFrom(eye);
        for (let t = 0; t < 200; t++) {
          const from = EYES[Math.floor(random() * EYES.length)]!;
          const near = t % 4 !== 0;
          const target = near ? p(within(from[0], from[1]), within(from[4] + 0.1, from[5]), within(from[2], from[3])) : p(within(-110, 110), within(0.1, 8), within(-60, 100));
          const yes = inSight(sight, zoneAt(target.x, target.y, target.z), around(target.x, target.y, target.z));
          if (OPAQUE.some((s) => crosses(eye, target, s))) {
            blocked++;
            if (yes) kept++;
          } else {
            clear++;
            if (!yes) misses.push(`${JSON.stringify(eye)} -> ${JSON.stringify(target)}`);
          }
        }
      }
    }
    console.log(`sight: ${clear} clear, ${blocked} blocked, ${((100 * kept) / blocked).toFixed(1)}% of blocked still kept`);
    expect(clear).toBeGreaterThan(20000);
    expect(misses.slice(0, 5)).toEqual([]);
    expect(misses).toHaveLength(0);
  });
});
