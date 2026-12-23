import { CHARACTER_IDS, PLAYER_EYE_HEIGHT, PLAYER_RADIUS, VILLA_FLOOR, VILLA_SOLIDS, VILLA_WALLS, getCourse, solidBox, vec3, type Box } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { cameraPlacement } from './shoulderCamera';
import { VILLA_CAMERA_BOXES, OLIVES, PALMS, PLACEMENTS, SHADE_TREES, SOFA_SEATS, VILLA_COURT, VILLA_POOL, seatFor } from './villaLayout';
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

  it('has a seat on the sofa for each couch spot, facing into the U and within a step of it', () => {
    const couch = villa.spots!.filter((spot) => spot.kind === 'couch');
    const sofa = VILLA_SOLIDS.filter((s) => s.key === 'proc.sofa');
    expect(SOFA_SEATS).toHaveLength(6);
    SOFA_SEATS.forEach((seat, i) => {
      expect(sofa.some((s) => Math.abs(seat.x - s.x) <= s.w / 2 && Math.abs(seat.z - s.z) <= s.d / 2), `seat ${i}`).toBe(true);
      // The figure's front is -z, turned by yaw: its spot lies that way.
      const ahead = (couch[i]!.pos.x - seat.x) * -Math.sin(seat.yaw) + (couch[i]!.pos.z - seat.z) * -Math.cos(seat.yaw);
      expect(ahead, `seat ${i}`).toBeGreaterThan(0.5);
      expect(Math.hypot(couch[i]!.pos.x - seat.x, couch[i]!.pos.z - seat.z), `seat ${i}`).toBeLessThan(1.1);
    });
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

  it('seats each friend on the seat with his index in the cast', () => {
    CHARACTER_IDS.forEach((id, index) => expect(seatFor(id, CHARACTER_IDS)).toMatchObject(SOFA_SEATS[index]!));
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
    // Further boxes of one model ('part.') and tree trunks place nothing of their own.
    for (const solid of VILLA_SOLIDS.filter((s) => /^(villa|airport)\./.test(s.key))) {
      const at = solid.drawn ?? solid;
      const placed = PLACEMENTS.filter((p) => p.key === solid.key && p.x === at.x && p.z === at.z);
      expect(placed, `${solid.key} ${solid.x},${solid.z}`).toHaveLength(1);
      expect(placed[0]!.y).toBe(solid.floor);
      expect(placed[0]!.size).toEqual({ x: at.w, y: solid.h, z: at.d });
    }
  });

  it('gives every tree and palm a slim box at its trunk, clear of the paths from the gravel court', () => {
    const trunks = VILLA_SOLIDS.filter((s) => s.key === 'tree.trunk');
    const trees = [...OLIVES, ...SHADE_TREES, ...PALMS];
    expect(trunks).toHaveLength(trees.length);
    for (const tree of trees) expect(trunks.some((t) => Math.hypot(t.x - tree.x, t.z - tree.z) < 0.6), `${tree.x},${tree.z}`).toBe(true);
    for (const trunk of trunks) {
      expect(Math.max(trunk.w, trunk.d)).toBeLessThanOrEqual(0.7);
      // The Lodgy's way out.
      expect(Math.abs(trunk.x) > 5 || trunk.z < 20, `${trunk.x},${trunk.z}`).toBe(true);
    }
  });

  it('draws a hand-made thing for every other solid', () => {
    for (const solid of VILLA_SOLIDS.filter((s) => s.key.startsWith('proc.'))) expect(THINGS[solid.key], solid.key).toBeTypeOf('function');
  });
});

describe('the third-person camera in the living room and kitchen', () => {
  const boxes = [...villa.ground, ...walls, ...VILLA_CAMERA_BOXES];
  const solidThings = VILLA_SOLIDS.filter((s) => s.key === 'proc.sofa').map(solidBox);
  const within = (box: Box, p: { x: number; y: number; z: number }) => inside(box, p.x, p.z) && Math.abs(p.y - box.center.y) < box.halfExtents.y;

  it('never sits in a wall, the ceiling or the sofa, wherever a player stands and however he looks', () => {
    const blocked = VILLA_SOLIDS.map(solidBox);
    const bad: string[] = [];
    for (let x = -12.4; x <= -4.4; x += 0.4) for (let z = -17; z <= -2.6; z += 0.4) {
      if ([...blocked, ...walls].some((b) => b.center.y - b.halfExtents.y < 1.5 && inside(b, x, z, PLAYER_RADIUS - 0.01))) continue;
      const head = vec3(x, VILLA_FLOOR.house + PLAYER_EYE_HEIGHT, z);
      for (let yaw = 0; yaw < 6.2; yaw += Math.PI / 6) for (const pitch of [-1.5, -0.9, -0.3, 0, 0.3, 0.7, 1.1, 1.5]) {
        const { position } = cameraPlacement(head, yaw, pitch, boxes);
        if ([...walls, ...VILLA_CAMERA_BOXES, ...solidThings].some((b) => within(b, position))) bad.push(`${x.toFixed(1)},${z.toFixed(1)} yaw ${yaw.toFixed(1)} pitch ${pitch}`);
      }
    }
    expect(bad.length, bad.slice(0, 5).join(' | ')).toBe(0);
  });
});
