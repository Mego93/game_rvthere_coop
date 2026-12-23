import { CHARACTER_IDS, VILLA_SOLIDS, VILLA_WALLS, getCourse, type Box } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { COUCH_Z, OLIVES, PALMS, PLACEMENTS, VILLA_COURT, VILLA_POOL, seatFor } from './villaLayout';
import { THINGS } from './villaThings';

const villa = getCourse('villa');
const walls = VILLA_WALLS;
const inside = (box: Box, x: number, z: number, margin = 0) => Math.abs(x - box.center.x) <= box.halfExtents.x + margin && Math.abs(z - box.center.z) <= box.halfExtents.z + margin;

describe('villa layout', () => {
  it('stays inside the grounds and clear of every wall', () => {
    const points = [...PLACEMENTS.map((p) => ({ name: p.key, x: p.x, z: p.z })), ...OLIVES.map((p) => ({ name: 'olive', x: p.x, z: p.z })), ...PALMS.map((p) => ({ name: p.key, x: p.x, z: p.z }))];
    for (const point of points) {
      expect(Math.abs(point.x), `${point.name} ${point.x},${point.z}`).toBeLessThan(40);
      expect(point.z, `${point.name} ${point.x},${point.z}`).toBeGreaterThan(-30);
      expect(point.z, `${point.name} ${point.x},${point.z}`).toBeLessThan(40);
      if (point.z > 30 || point.name.startsWith('villa.atm') || point.name.startsWith('villa.kiosk')) continue;
      for (const wall of walls) expect(inside(wall, point.x, point.z, 0.2), `${point.name} ${point.x},${point.z} in a wall`).toBe(false);
    }
  });

  it('draws two three-seat couches, each centred under the middle of three couch spots and clear of the walls', () => {
    const couch = villa.spots!.filter((spot) => spot.kind === 'couch');
    const placed = PLACEMENTS.filter((p) => p.key === 'villa.couch');
    expect(placed).toHaveLength(2);
    placed.forEach((p, i) => {
      expect(p.x).toBeCloseTo(couch[i * 3 + 1]!.pos.x);
      for (const spot of couch.slice(i * 3, i * 3 + 3)) expect(Math.abs(spot.pos.x - p.x)).toBeLessThanOrEqual(p.size.x! / 2);
      for (const wall of walls) expect(inside(wall, p.x - p.size.x! / 2, p.z, 0)).toBe(false);
    });
    expect(placed[0]!.x + placed[0]!.size.x! / 2).toBeLessThan(placed[1]!.x - placed[1]!.size.x! / 2);
  });

  it('puts a bed and a laptop on every spot of those kinds', () => {
    for (const kind of ['bed', 'laptop'] as const) {
      const spots = villa.spots!.filter((spot) => spot.kind === kind);
      expect(spots).toHaveLength(6);
      const key = kind === 'bed' ? 'villa.bedMade' : 'villa.laptop';
      const placed = PLACEMENTS.filter((p) => p.key === key);
      expect(placed).toHaveLength(6);
      for (const spot of spots) expect(placed.some((p) => Math.abs(p.x - spot.pos.x) < 0.01), `${spot.id}`).toBe(true);
    }
  });

  it('turns the couches so the backrest, on the model\'s +z side, is away from the room', () => {
    for (const couch of PLACEMENTS.filter((p) => p.key === 'villa.couch')) expect(couch.yaw).toBeCloseTo(Math.PI);
  });

  it('seats each friend on the couch spot with his index in the cast', () => {
    const couch = villa.spots!.filter((spot) => spot.kind === 'couch');
    CHARACTER_IDS.forEach((id, index) => {
      const seat = seatFor(id, CHARACTER_IDS);
      expect(seat.x).toBeCloseTo(couch[index]!.pos.x);
      expect(Math.abs(seat.z - couch[index]!.pos.z)).toBeLessThan(1);
    });
    expect(COUCH_Z).toBeLessThan(couch[0]!.pos.z + 1);
  });

  it('spans the pickleball net across its court and keeps the pool inside its hole', () => {
    const net = VILLA_SOLIDS.find((solid) => solid.key === 'proc.net')!;
    expect(net.x).toBeCloseTo((VILLA_COURT.x0 + VILLA_COURT.x1) / 2);
    expect(net.z).toBeCloseTo((VILLA_COURT.z0 + VILLA_COURT.z1) / 2);
    const hole = villa.ground.find((box) => box.center.y < -1);
    expect(hole).toBeDefined();
    expect(hole!.center.x).toBeCloseTo((VILLA_POOL.x0 + VILLA_POOL.x1) / 2);
  });

  it('adds both olive trees and palms', () => {
    expect(OLIVES.length).toBeGreaterThanOrEqual(8);
    expect(PALMS.length).toBeGreaterThanOrEqual(4);
  });

  it('gives every solid model of the shared list a placement that fills its box', () => {
    for (const solid of VILLA_SOLIDS.filter((s) => !s.key.startsWith('proc.'))) {
      const placed = PLACEMENTS.find((p) => p.key === solid.key && p.x === solid.x && p.z === solid.z);
      expect(placed, `${solid.key} ${solid.x},${solid.z}`).toBeDefined();
      expect(placed!.y).toBe(solid.floor);
      expect(placed!.size).toEqual({ x: solid.w, y: solid.h, z: solid.d });
    }
  });

  it('draws a hand-made thing for every other solid', () => {
    for (const solid of VILLA_SOLIDS.filter((s) => s.key.startsWith('proc.'))) expect(THINGS[solid.key], solid.key).toBeTypeOf('function');
  });
});
