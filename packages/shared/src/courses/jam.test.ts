import { describe, expect, test } from 'vitest';
import { hashSeed } from '../ambient';
import { PROP_KINDS, type PropKind } from '../constants';
import { JAM_CREEP_ROOM, JAM_MOVE_UP, jamPose } from '../jamQueue';
import { yawOf } from '../math';
import { TRAFFIC_HALF, type TrafficKind } from '../traffic';
import { courseIds, getCourse } from './index';
import { footOfBox, footOfRect, overlap, type Foot } from './footprint';
import { jam } from './jam';
import { JAM_BARRIERS, JAM_BLOCKS, JAM_DIVIDER, JAM_DOOR, JAM_KERB_LINES, JAM_PAVEMENTS, JAM_RIAD, JAM_SITES, JAM_STOP_RECT, JAM_STREET_SOLIDS } from './jamLayout';
import { quarter } from './quarter';

const pin = (value: unknown): number => hashSeed(JSON.stringify(value, (_, v: unknown) => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v)));

describe('the quarter under the jam (T9)', () => {
  test('is unchanged: its boxes, ground, checkpoints and lanes', () => {
    const { ground, terrain, walls, checkpoints, route, quarter: own } = quarter;
    expect({ all: pin({ ground, terrain, walls, checkpoints, route }), quarter: pin(own) }).toEqual({ all: 887923961, quarter: 506808981 });
  });
});

const flankerFeet = (): Foot[] => JAM_SITES.flatMap((site, i) => site.flankers.map((f, k) => ({ id: `flanker-${i}-${k}`, x: f.x, z: f.z, hx: TRAFFIC_HALF[f.kind as TrafficKind].x, hz: TRAFFIC_HALF[f.kind as TrafficKind].z, yaw: f.yaw })));
const propFeet = (): Foot[] => jam.props.map((p) => ({ id: p.id, x: p.pose.pos.x, z: p.pose.pos.z, hx: PROP_KINDS[p.kind as PropKind].halfExtents.x, hz: PROP_KINDS[p.kind as PropKind].halfExtents.z, yaw: yawOf(p.pose.rot) }));

describe('the course of the jam (T1)', () => {
  test('is a story course', () => {
    expect(getCourse('jam')).toBe(jam);
    expect(courseIds()).not.toContain('jam');
  });

  test('has nothing solid inside anything else: blocks, the riad, barriers, the divider, the fixed vehicles and the props', () => {
    const solid = [...JAM_BLOCKS.map(footOfRect), footOfRect(JAM_RIAD), ...JAM_BARRIERS.map(footOfRect), footOfRect(JAM_DIVIDER), ...flankerFeet(), ...propFeet()];
    const clashes: string[] = [];
    solid.forEach((a, i) => solid.slice(i + 1).forEach((b) => overlap(a, b) && clashes.push(`${a.id} ${b.id}`)));
    expect(clashes).toEqual([]);
  });

  test('keeps the street furniture out of the barriers, the riad, the fixed vehicles and the props', () => {
    const own = [footOfRect(JAM_RIAD), ...JAM_BARRIERS.map(footOfRect), footOfRect(JAM_DIVIDER), ...flankerFeet(), ...propFeet(), footOfRect(JAM_STOP_RECT)];
    const furniture = jam.walls.filter((w) => !w.unseen && w.halfExtents.x < 3 && w.halfExtents.z < 3).map((w, i) => footOfBox(`solid-${i}`, w));
    expect(furniture.flatMap((s) => own.filter((o) => overlap(s, o)).map((o) => `${o.id} at ${s.x.toFixed(2)},${s.z.toFixed(2)}`))).toEqual([]);
  });

  test('the riad leaves no sliver under 4 m, and its door is on the pavement in front of it', () => {
    for (const b of JAM_BLOCKS.filter((b) => b.x0 >= -52.5 && b.x1 <= -17.5 && b.z0 >= -110 && b.z1 <= -56)) expect(Math.min(b.x1 - b.x0, b.z1 - b.z0), b.id).toBeGreaterThanOrEqual(4);
    expect([JAM_DOOR.x, JAM_DOOR.z]).toEqual([JAM_RIAD.x0, (JAM_RIAD.z0 + JAM_RIAD.z1) / 2]);
  });

  test('has open paving where the works stood, and no fences', () => {
    const paved = (x: number, z: number) => JAM_PAVEMENTS.some((r) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1);
    for (let z = -33; z <= 56; z += 1) expect(paved(40, z), `z ${z}`).toBe(false);
    for (const z of [-20, 0, 20, 39]) expect([paved(34, z), paved(46, z)], `z ${z}`).toEqual([true, true]);
    expect(jam.walls.some((w) => w.halfExtents.x === 7.5 && w.center.x === 40)).toBe(false);
  });

  test('tells the client the riad and the way', () => {
    expect(jam.jam?.blockages.map((b) => [b.kind, b.props.length])).toEqual([['scooter', 1], ['cart', 4], ['argument', 0]]);
    expect(jam.jam?.door).toEqual(JAM_DOOR);
    expect(jam.jam?.marker).toEqual(JAM_DOOR);
    const [a, b] = jam.jam!.blockages[2]!.men!;
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeCloseTo(1.6);
    expect(jam.checkpoints).toHaveLength(4);
  });
});

describe('the gaps (T2)', () => {
  const GAP = 2.36;
  const queues = jam.jam!.queues;
  const vehicleFoot = (q: number, i: number, advance: number): Foot => {
    const half = TRAFFIC_HALF[queues[q]!.vehicles[i]!.kind];
    return { id: `queue-${q}-${i}`, ...jamPose(queues[q]!, i, advance), hx: half.x, hz: half.z };
  };
  // Everything solid that stands higher than the pavement.
  const solids = () => [...jam.walls.filter((w) => w.halfExtents.x < 200 && w.halfExtents.z < 200).map((w, i) => footOfBox(`wall-${i}`, w)), ...flankerFeet()];
  const ADVANCES = Array.from({ length: (JAM_CREEP_ROOM + JAM_MOVE_UP) * 2 + 1 }, (_, i) => i / 2);

  test('no vehicle stands in anything, at any place its queue can stand', () => {
    const fixed = [...solids(), footOfRect(JAM_DIVIDER)];
    const clashes = new Set<string>();
    queues.forEach((queue, q) => queue.vehicles.forEach((_, i) => ADVANCES.forEach((advance) => {
      const own = vehicleFoot(q, i, advance);
      for (const other of fixed) if (overlap(own, other)) clashes.add(`${own.id} ${other.id} at ${advance}`);
    })));
    expect([...clashes].slice(0, 10)).toEqual([]);
  });

  test('no queue reaches the next, however far either has moved', () => {
    const far = JAM_CREEP_ROOM + JAM_MOVE_UP;
    for (let q = 0; q + 1 < queues.length; q++) {
      queues[q]!.vehicles.forEach((_, i) => queues[q + 1]!.vehicles.forEach((_, k) => {
        for (const [a, b] of [[0, far], [far, 0], [0, 0], [far, far]] as const) expect(overlap(vehicleFoot(q, i, a), vehicleFoot(q + 1, k, b))).toBe(false);
      }));
    }
  });

  test('beside every vehicle 2.36 m stay free on one side, over all it creeps through', () => {
    const fixed = [...solids(), footOfRect(JAM_DIVIDER)];
    const narrow: string[] = [];
    queues.forEach((queue, q) => queue.vehicles.forEach((_, i) => ADVANCES.forEach((advance) => {
      const own = vehicleFoot(q, i, advance);
      const others = queue.vehicles.flatMap((_, k) => (k === i ? [] : [vehicleFoot(q, k, advance)]));
      const free = [-1, 1].some((side) => {
        const out = own.hx + GAP / 2;
        const strip: Foot = { ...own, id: 'strip', x: own.x + Math.cos(own.yaw) * side * out, z: own.z - Math.sin(own.yaw) * side * out, hx: GAP / 2 };
        return ![...fixed, ...others].some((other) => overlap(strip, other));
      });
      if (!free) narrow.push(`${own.id} at ${advance}`);
    })));
    expect(narrow.slice(0, 10)).toEqual([]);
  });

  test('at least 9 m are free between a group on one side and the next on the other', () => {
    for (const queue of queues) {
      for (let i = 3; i < queue.vehicles.length; i += 3) {
        const [ahead, behind] = [queue.vehicles[i - 1]!, queue.vehicles[i]!];
        expect(ahead.along - TRAFFIC_HALF[ahead.kind].z - (behind.along + TRAFFIC_HALF[behind.kind].z)).toBeGreaterThanOrEqual(9);
      }
    }
  });
});

describe('the way past the queues is closed to the car', () => {
  test('its own solids have keys, and narrow the two 9 m streets to about 5.85 m', () => {
    expect([...new Set(JAM_STREET_SOLIDS.map((s) => s.key))].sort()).toEqual(['jam.bollard', 'jam.parked', 'jam.stall']);
    for (const key of ['jam.stall', 'jam.parked']) expect(JAM_STREET_SOLIDS.filter((s) => s.key === key).length, key).toBeGreaterThan(3);
    const narrowing = JAM_STREET_SOLIDS.filter((s) => s.key !== 'jam.bollard').map((s) => footOfBox(s.key, { center: { x: s.x, y: 0, z: s.z }, halfExtents: { x: s.w / 2, y: 1, z: s.d / 2 }, rot: { x: 0, y: Math.sin((s.yaw ?? 0) / 2), z: 0, w: Math.cos((s.yaw ?? 0) / 2) } }));
    const across = (f: Foot, a: number) => Math.abs(f.hx * Math.cos(f.yaw + a)) + Math.abs(f.hz * Math.sin(f.yaw + a));
    // Out from the west kerb of the old works (x 35.5) and from the south kerb of the Safran (z -25.5).
    const west = narrowing.filter((f) => f.x < 40 && f.z > -23).map((f) => f.x + across(f, 0));
    const south = narrowing.filter((f) => f.z < -25).map((f) => f.z - across(f, Math.PI / 2));
    for (const x of west) expect(44.5 - x).toBeCloseTo(5.85, 0);
    for (const z of south) expect(z - -34.5).toBeCloseTo(5.85, 0);
  });

  test('along both kerbs nothing is as wide as the Lodgy open: bollards or what stands there', () => {
    const solids = [...jam.walls.filter((w) => w.halfExtents.x < 200 && w.halfExtents.z < 200).map((w, i) => footOfBox(`wall-${i}`, w)), ...flankerFeet()];
    const covered = (x: number, z: number) => solids.some((s) => Math.abs(s.x - x) < 8 && Math.abs(s.z - z) < 8 && overlap(s, { id: 'p', x, z, hx: 0.06, hz: 0.06, yaw: 0 }, 0));
    const open: string[] = [];
    for (const line of JAM_KERB_LINES) {
      let free = 0;
      for (let i = 1; i < line.length; i++) {
        const [[ax, az], [bx, bz]] = [line[i - 1]!, line[i]!];
        const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.05);
        for (let k = 0; k <= n; k++) {
          const [x, z] = [ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n];
          free = covered(x, z) ? 0 : free + Math.hypot(bx - ax, bz - az) / n;
          if (free >= 1.7) {
            open.push(`${x.toFixed(2)},${z.toFixed(2)}`);
            free = 0;
          }
        }
      }
    }
    expect(open).toEqual([]);
  });
});
