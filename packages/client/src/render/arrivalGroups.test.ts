import { ARRIVAL_ROUTES, getCourse, type Box } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { landmarkAvoids, terminalDoors } from './arrivalLayout';
import { arrivalGroupItems, doorKeepOuts, footprintPoints, groupAvoids, groupItemsFor, groupPlacements, landmarkCircles, nearTerminal, type GroupItem } from './arrivalGroups';
import { CLEAR, PROP_BUDGET, dressMap, groundYAt, slopeOk } from './dressMap';
import { MODEL_MANIFEST } from './modelManifest';
import { PROP_THEMES } from './propLibrary';

const arrival = getCourse('arrival');
const items = arrivalGroupItems();

const segmentDistance = (ax: number, az: number, bx: number, bz: number, x: number, z: number) => {
  const dx = bx - ax;
  const dz = bz - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - t * dx, z - az - t * dz);
};
const toRoutes = (x: number, z: number) => Math.min(...ARRIVAL_ROUTES.flatMap((r) => r.points.slice(1).map((b, i) => segmentDistance(r.points[i]!.x, r.points[i]!.z, b.x, b.z, x, z))));
const toBox = (box: Box, x: number, z: number) => {
  const yaw = 2 * Math.atan2(box.rot.y, box.rot.w);
  const dx = x - box.center.x;
  const dz = z - box.center.z;
  const lx = Math.cos(yaw) * dx - Math.sin(yaw) * dz;
  const lz = Math.sin(yaw) * dx + Math.cos(yaw) * dz;
  return Math.hypot(Math.max(Math.abs(lx) - box.halfExtents.x, 0), Math.max(Math.abs(lz) - box.halfExtents.z, 0));
};
const toWalls = (x: number, z: number) => Math.min(...arrival.walls.map((w) => toBox(w, x, z)));
const describeItem = (g: GroupItem) => `${g.group} ${g.key} at ${g.x.toFixed(2)}, ${g.z.toFixed(2)}`;

describe('arrival prop groups (43a2 test 2)', () => {
  it('has every group of D4, and every item is a manifest model of the airport theme', () => {
    const count = (name: string) => items.filter((g) => g.group === name).length;
    expect(count('taxi-queue')).toBeGreaterThanOrEqual(3);
    expect(count('taxi-queue')).toBeLessThanOrEqual(4);
    expect(count('luggage')).toBeGreaterThanOrEqual(9);
    expect(count('cafe')).toBeGreaterThanOrEqual(2);
    expect(count('benches') % 2).toBe(0);
    expect(count('benches')).toBeGreaterThanOrEqual(4);
    for (const name of ['lamps', 'hedges', 'low-walls', 'booth', 'drains']) expect(count(name), name).toBeGreaterThan(0);
    const keys = new Set(PROP_THEMES.airport.map((e) => e.key));
    for (const g of items) {
      expect(MODEL_MANIFEST[g.key], g.key).toBeDefined();
      expect(keys.has(g.key), g.key).toBe(true);
    }
  });

  it('keeps every footprint 1.5 m clear of the three walk lines', () => {
    for (const g of items) {
      const nearest = Math.min(...footprintPoints(g).map((p) => toRoutes(p.x, p.z)));
      expect(nearest, describeItem(g)).toBeGreaterThanOrEqual(CLEAR);
    }
  });

  it('keeps every footprint out of the wall boxes, and off the exits, the finish, the vehicle spawn, the start, the pickups, the props and the landmarks', () => {
    const doors = doorKeepOuts(arrival);
    expect(doors).toHaveLength(terminalDoors(arrival).length);
    const finish = arrival.finish;
    for (const g of items) {
      for (const p of footprintPoints(g)) {
        // A hedge or a low wall stands against the box it follows, a hair off; anything else keeps 0.3 m from every wall.
        expect(toWalls(p.x, p.z), describeItem(g)).toBeGreaterThanOrEqual(g.alongWall ? 0.05 : 0.3);
        for (const d of doors) expect(p.x > d.x0 && p.x < d.x1 && p.z > d.z0 && p.z < d.z1, `${describeItem(g)} blocks an exit`).toBe(false);
        expect(toBox(finish, p.x, p.z), `${describeItem(g)} in the finish`).toBeGreaterThan(0);
        for (const c of arrival.checkpoints) {
          expect(toBox(c.trigger, p.x, p.z), `${describeItem(g)} in a checkpoint`).toBeGreaterThan(0);
          expect(Math.hypot(p.x - c.spawn.pos.x, p.z - c.spawn.pos.z), `${describeItem(g)} on the vehicle spawn`).toBeGreaterThan(3);
        }
        expect(Math.hypot(p.x - arrival.playerStart!.pos.x, p.z - arrival.playerStart!.pos.z), `${describeItem(g)} on the start`).toBeGreaterThan(2);
        for (const placed of [...arrival.props, ...arrival.pickups]) expect(Math.hypot(p.x - placed.pose.pos.x, p.z - placed.pose.pos.z), `${describeItem(g)} on ${placed.id}`).toBeGreaterThan(1);
        for (const spot of arrival.spots ?? []) expect(Math.hypot(p.x - spot.pos.x, p.z - spot.pos.z), `${describeItem(g)} on a spot`).toBeGreaterThan(spot.radius);
        for (const c of landmarkCircles(arrival)) expect(Math.hypot(p.x - c.x, p.z - c.z), `${describeItem(g)} on a landmark`).toBeGreaterThan(c.r);
      }
    }
  });

  it('stands every item on the ground: flat under the footprint, with no step or slope', () => {
    for (const g of items) {
      const heights = footprintPoints(g).map((p) => groundYAt(arrival, p.x, p.z));
      expect(heights.every((h) => h !== null), describeItem(g)).toBe(true);
      const known = heights as number[];
      expect(Math.max(...known) - Math.min(...known), describeItem(g)).toBeLessThanOrEqual(0.1);
      expect(slopeOk(arrival, g.x, g.z), describeItem(g)).toBe(true);
    }
    const placements = groupPlacements(arrival, false);
    expect(placements).toHaveLength(items.length);
    placements.forEach((p, i) => expect(p.y).toBeCloseTo((groundYAt(arrival, p.x, p.z) ?? 0) + items[i]!.lift, 9));
  });

  it('puts the taxi queue nose to tail at the rank, the lamps 12 m apart, the luggage by the exits and the rank, the café by the left exit and the booth at the roadblock', () => {
    const queue = items.filter((g) => g.group === 'taxi-queue').sort((a, b) => a.x - b.x);
    for (let i = 1; i < queue.length; i++) {
      const gap = queue[i]!.x - queue[i - 1]!.x - queue[i]!.d;
      expect(gap, 'taxis do not overlap').toBeGreaterThan(0.5);
      expect(gap, 'and stand nose to tail').toBeLessThan(2.5);
    }
    // The rank's cover boxes stand at z -66; the queue is behind them.
    expect(Math.min(...queue.map((g) => Math.abs(g.z + 66)))).toBeLessThan(10);
    for (const side of [-16.6, 14.6]) {
      const zs = items.filter((g) => g.group === 'lamps' && g.x === side).map((g) => g.z).sort((a, b) => b - a);
      zs.slice(1).forEach((z, i) => expect(zs[i]! - z).toBe(12));
    }
    const lane = items.filter((g) => g.group === 'lamps' && g.z < -80).map((g) => g.x).sort((a, b) => a - b);
    lane.slice(1).forEach((x, i) => expect(x - lane[i]!).toBe(12));
    const exits = terminalDoors(arrival).map(([a, b]) => (a + b) / 2);
    for (const g of items.filter((i) => i.group === 'luggage')) {
      const byExit = exits.some((x) => Math.abs(g.x - x) < 12 && g.z > -30);
      const byRank = g.z < -60 && g.z > -70 && g.x > -50 && g.x < -15;
      expect(byExit || byRank, describeItem(g)).toBe(true);
    }
    for (const g of items.filter((i) => i.group === 'cafe')) expect(Math.hypot(g.x - exits[0]!, g.z + 24), describeItem(g)).toBeLessThan(16);
    for (const g of items.filter((i) => i.group === 'hedges' || i.group === 'low-walls')) expect(Math.min(...footprintPoints(g).map((p) => toWalls(p.x, p.z))), describeItem(g)).toBeLessThan(0.3);
    const booth = items.find((g) => g.group === 'booth')!;
    const barrier = arrival.props.filter((p) => p.kind === 'barrier' && p.pose.pos.x === 60);
    expect(barrier).toHaveLength(2);
    expect(Math.min(...barrier.map((p) => Math.hypot(booth.x - p.pose.pos.x, booth.z - p.pose.pos.z)))).toBeLessThan(10);
  });

  it('leaves the desktop-only booth out on a phone, and keeps the scattered dressing off every group', () => {
    expect(groupItemsFor(true).some((g) => g.group === 'booth')).toBe(false);
    expect(groupItemsFor(false).some((g) => g.group === 'booth')).toBe(true);
    const avoids = groupAvoids();
    expect(avoids).toHaveLength(items.length);
    for (const phone of [false, true]) {
      const placed = dressMap(arrival, 'airport', 4301, { phone, avoid: [...landmarkAvoids(arrival), ...avoids] });
      for (const p of placed) {
        if (p.role === 'wall' || p.role === 'building') continue;
        for (const a of avoids) expect(Math.hypot(p.x - a.x, p.z - a.z), `${p.key} on a group`).toBeGreaterThanOrEqual(a.r);
      }
    }
  });
});

describe('clutter near the terminal (43a2 D4)', () => {
  const near = nearTerminal;
  const clutterNear = (placed: ReturnType<typeof dressMap>) => placed.filter((p) => p.role === 'clutter' && near(p.x, p.z)).length;

  it('doubles the ground clutter within reach of the terminal and leaves it alone elsewhere', () => {
    const avoid = [...landmarkAvoids(arrival), ...groupAvoids()];
    const base = dressMap(arrival, 'airport', 4301, { phone: false, avoid });
    const dense = dressMap(arrival, 'airport', 4301, { phone: false, avoid, dense: near });
    expect(clutterNear(dense)).toBeGreaterThan(clutterNear(base) * 1.5);
    const far = (placed: ReturnType<typeof dressMap>) => placed.filter((p) => p.role === 'clutter' && !near(p.x, p.z)).length;
    expect(far(dense)).toBeGreaterThan(far(base) * 0.7);
  });

  it('counts the hand-placed items against the phone cap and the desktop cap', () => {
    const avoid = [...landmarkAvoids(arrival), ...groupAvoids()];
    for (const phone of [true, false]) {
      const cap = phone ? PROP_BUDGET.phone.cap : PROP_BUDGET.desktop.cap;
      const reserve = groupItemsFor(phone).length;
      const dressed = dressMap(arrival, 'airport', 4301, { phone, avoid, dense: near, reserve });
      expect(dressed.length + reserve).toBeLessThanOrEqual(cap);
    }
  });
});
