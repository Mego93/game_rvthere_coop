import { ARRIVAL_ROUTES, getCourse, type Box } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { DECK_TOP, buildingOf, terminalDoors, terminalFront } from './arrivalLayout';
import { KERB_HEIGHT, arrivalKerbs, arrivalMarkings, contactShadows, markingCorners, type Marking } from './arrivalMarkings';
import { placementsOf } from './arrivalScene';
import { dressMap, groundYAt } from './dressMap';

const arrival = getCourse('arrival');
const markings = arrivalMarkings(arrival, 4301);

const yawOf = (box: Box) => 2 * Math.atan2(box.rot.y, box.rot.w);
// How far (x, z) is outside a wall box: 0 inside or on it.
const outside = (box: Box, x: number, z: number) => {
  const yaw = yawOf(box);
  const dx = x - box.center.x;
  const dz = z - box.center.z;
  const lx = Math.cos(yaw) * dx - Math.sin(yaw) * dz;
  const lz = Math.sin(yaw) * dx + Math.cos(yaw) * dz;
  return Math.hypot(Math.max(Math.abs(lx) - box.halfExtents.x, 0), Math.max(Math.abs(lz) - box.halfExtents.z, 0));
};
const onWall = (x: number, z: number, y: number) => arrival.walls.some((w) => y > w.center.y - w.halfExtents.y - 0.02 && y < w.center.y + w.halfExtents.y && outside(w, x, z) === 0);
// Points across a marking: the corners, the middle and every metre along both axes.
const samples = (m: Marking): { x: number; z: number }[] => {
  const cos = Math.cos(m.yaw);
  const sin = Math.sin(m.yaw);
  const out: { x: number; z: number }[] = [];
  const nx = Math.max(1, Math.ceil(m.w));
  const nz = Math.max(1, Math.ceil(m.d));
  for (let i = 0; i <= nx; i++) {
    for (let j = 0; j <= nz; j++) {
      const lx = (i / nx - 0.5) * m.w;
      const lz = (j / nz - 0.5) * m.d;
      out.push({ x: m.x + lx * cos + lz * sin, z: m.z - lx * sin + lz * cos });
    }
  }
  return out;
};
const distToRoutes = (x: number, z: number) => {
  let best = Infinity;
  for (const route of ARRIVAL_ROUTES) {
    for (let i = 1; i < route.points.length; i++) {
      const a = route.points[i - 1]!;
      const b = route.points[i]!;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
      best = Math.min(best, Math.hypot(x - a.x - t * dx, z - a.z - t * dz));
    }
  }
  return best;
};

describe('arrival ground markings', () => {
  it('every marking lies flat on walkable ground, a hair above it, and never on a wall box', () => {
    expect(markings.length).toBeGreaterThan(150);
    for (const m of markings) {
      const base = groundYAt(arrival, m.x, m.z);
      expect(base, `${m.kind} at ${m.x},${m.z}`).not.toBeNull();
      expect(m.y).toBeGreaterThan(base!);
      expect(m.y - base!).toBeLessThan(0.05);
      for (const p of samples(m)) {
        const ground = groundYAt(arrival, p.x, p.z);
        expect(ground, `${m.kind} corner ${p.x},${p.z}`).not.toBeNull();
        expect(Math.abs(ground! - base!), `${m.kind} at ${p.x},${p.z} is not flat`).toBeLessThan(0.02);
        expect(onWall(p.x, p.z, m.y), `${m.kind} at ${p.x},${p.z} is on a wall`).toBe(false);
      }
    }
  });

  it('keeps the scattered marks out of the hall, where its floor would cover them', () => {
    const t = buildingOf('terminal');
    for (const m of markings.filter((k) => k.layer === 'dirt')) expect(Math.abs(m.x - t.center.x) > t.size.x / 2 || Math.abs(m.z - t.center.z) > t.size.z / 2, `${m.kind} at ${m.x},${m.z}`).toBe(true);
  });

  it('the corners helper agrees with the rotation the meshes use', () => {
    const [a, b, c, d] = markingCorners({ x: 10, z: 20, w: 4, d: 2, yaw: Math.PI / 2 }) as [{ x: number; z: number }, { x: number; z: number }, { x: number; z: number }, { x: number; z: number }];
    expect([a.x, a.z]).toEqual([expect.closeTo(9, 9), expect.closeTo(22, 9)]);
    expect([b.x, b.z]).toEqual([expect.closeTo(9, 9), expect.closeTo(18, 9)]);
    expect([c.x, c.z]).toEqual([expect.closeTo(11, 9), expect.closeTo(18, 9)]);
    expect([d.x, d.z]).toEqual([expect.closeTo(11, 9), expect.closeTo(22, 9)]);
  });

  it('puts a zebra crossing at each of the three terminal exits, just outside the front wall and no wider than the opening', () => {
    const doors = terminalDoors(arrival);
    const frontZ = terminalFront(arrival)[0]!.center.z;
    expect(doors).toHaveLength(3);
    for (const [from, to] of doors) {
      const stripes = markings.filter((m) => m.kind === 'zebra' && m.x > from && m.x < to);
      expect(stripes.length).toBeGreaterThanOrEqual(4);
      for (const s of stripes) {
        expect(s.z).toBeLessThan(frontZ);
        expect(s.z).toBeGreaterThan(frontZ - 12);
        expect(s.x - s.w / 2).toBeGreaterThanOrEqual(from);
        expect(s.x + s.w / 2).toBeLessThanOrEqual(to);
      }
    }
    expect(markings.filter((m) => m.kind === 'zebra')).toHaveLength(doors.length * 6);
  });

  it('paints at least 16 parking bays on the deck and some at the rental stop, four lines to a bay, all on the deck or the ground they belong to', () => {
    const deck = new Set(markings.filter((m) => m.kind === 'bay' && Math.abs(m.y - DECK_TOP) < 0.1).map((m) => m.bay));
    const stop = new Set(markings.filter((m) => m.kind === 'bay' && m.y < 0.1).map((m) => m.bay));
    expect(deck.size).toBeGreaterThanOrEqual(16);
    expect(stop.size).toBeGreaterThanOrEqual(4);
    for (const id of [...deck, ...stop]) expect(markings.filter((m) => m.kind === 'bay' && m.bay === id)).toHaveLength(4);
  });

  it('paints lane lines down the taxi lane, arrows along it and on the deck, and TAXI at the rank', () => {
    const lane = markings.filter((m) => m.kind === 'line' && m.z < -75 && m.z > -85 && m.x > -6 && m.x < 46);
    expect(lane.length).toBeGreaterThanOrEqual(2);
    expect(markings.filter((m) => m.kind === 'arrow' && m.z < -75 && m.z > -85).length).toBeGreaterThanOrEqual(3);
    expect(markings.filter((m) => m.kind === 'arrow' && m.y > 3).length).toBeGreaterThanOrEqual(3);
    const text = markings.filter((m) => m.kind === 'text');
    expect(text).toHaveLength(1);
    expect(text[0]!.cell).toBe('taxi');
    // In front of the three parked taxis.
    expect(text[0]!.x).toBeGreaterThan(-45);
    expect(text[0]!.x).toBeLessThan(-22);
    expect(text[0]!.z).toBeLessThan(-66);
  });

  it('scatters stains, tyre marks, cracks and drains by seed: the same seed gives the same marks, another gives other ones', () => {
    const count = (list: readonly Marking[], kind: string) => list.filter((m) => m.kind === kind).length;
    for (const kind of ['stain', 'tyre', 'crack', 'drain']) expect(count(markings, kind), kind).toBeGreaterThanOrEqual(8);
    expect(arrivalMarkings(arrival, 4301)).toEqual(markings);
    const other = arrivalMarkings(arrival, 77);
    expect(other).not.toEqual(markings);
    expect(other.filter((m) => m.kind === 'stain').map((m) => [m.x, m.z])).not.toEqual(markings.filter((m) => m.kind === 'stain').map((m) => [m.x, m.z]));
  });

  it('keeps every marking off the lanes only where it should: scattered marks keep clear of nothing, but fixed ones stay inside the district', () => {
    for (const m of markings) {
      expect(m.x).toBeGreaterThan(-110);
      expect(m.x).toBeLessThan(110);
      expect(m.z).toBeGreaterThan(-130);
      expect(m.z).toBeLessThan(100);
      expect(m.layer).toBe(['stain', 'tyre', 'crack', 'drain', 'edge'].includes(m.kind) ? 'dirt' : 'paint');
    }
  });
});

describe('arrival kerbs', () => {
  const kerbs = arrivalKerbs(arrival);

  it('are 15 cm high, sit flat on the ground, and touch no wall box', () => {
    expect(kerbs.length).toBeGreaterThan(10);
    for (const k of kerbs) {
      expect(k.halfExtents.y * 2).toBeCloseTo(KERB_HEIGHT, 9);
      expect(KERB_HEIGHT).toBe(0.15);
      const base = groundYAt(arrival, k.center.x, k.center.z)!;
      expect(k.center.y - k.halfExtents.y).toBeCloseTo(base, 2);
      for (const sx of [-1, 0, 1]) {
        for (const sz of [-1, 0, 1]) {
          const x = k.center.x + sx * k.halfExtents.x;
          const z = k.center.z + sz * k.halfExtents.z;
          expect(Math.abs(groundYAt(arrival, x, z)! - base), `kerb at ${x},${z}`).toBeLessThan(0.02);
          expect(onWall(x, z, base + 0.07), `kerb at ${x},${z} is in a wall`).toBe(false);
        }
      }
    }
  });

  it('edge the taxi lane on both sides, and leave a gap wherever a walk line crosses', () => {
    const sides = [-75.9, -84.1];
    for (const z of sides) expect(kerbs.some((k) => Math.abs(k.center.z - z) < 0.5 && k.halfExtents.x > 2)).toBe(true);
    for (const k of kerbs) {
      for (const s of [-1, 1]) {
        const along = k.halfExtents.x >= k.halfExtents.z;
        const x = k.center.x + (along ? s * k.halfExtents.x : 0);
        const z = k.center.z + (along ? 0 : s * k.halfExtents.z);
        expect(distToRoutes(x, z), `kerb end ${x},${z}`).toBeGreaterThan(0.9);
      }
    }
  });

  it('line the front of the terminal except at the exits', () => {
    const doors = terminalDoors(arrival);
    const front = kerbs.filter((k) => Math.abs(k.center.z - -28.8) < 0.3);
    expect(front.length).toBeGreaterThanOrEqual(2);
    for (const k of front) for (const [from, to] of doors) expect(k.center.x + k.halfExtents.x <= from + 0.01 || k.center.x - k.halfExtents.x >= to - 0.01).toBe(true);
  });
});

describe('contact shadows', () => {
  const placements = placementsOf(arrival);
  const blobs = contactShadows(arrival, placements);

  it('go under every cover box, the buildings\' feet and the dressing, on the ground', () => {
    expect(blobs.length).toBeGreaterThan(placements.length / 2);
    for (const b of blobs) {
      expect(['blob', 'edge']).toContain(b.kind);
      expect(b.layer).toBe('dirt');
      expect(b.alpha).toBeGreaterThan(0);
      expect(b.alpha).toBeLessThanOrEqual(0.6);
    }
    // One under the first parked taxi.
    expect(blobs.some((b) => b.kind === 'blob' && Math.hypot(b.x - -40, b.z - -66) < 0.5)).toBe(true);
    // And an edge along the terminal's front.
    expect(blobs.some((b) => b.kind === 'edge' && b.z < -24 && b.z > -27 && b.w > 4)).toBe(true);
  });
});
