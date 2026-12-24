import RAPIER from '@dimforge/rapier3d-compat';
import { afterEach, beforeAll, describe, expect, test } from 'vitest';
import { GRAVITY, PLAYER_HEIGHT, PLAYER_JUMP_SPEED, PLAYER_RADIUS, PLAYER_STEP_HEIGHT, TICK_DT } from '../constants';
import { rotate, vec3, yawOf, type Pose } from '../math';
import { NEUTRAL_INPUT } from '../protocol';
import { buildStatics } from '../statics';
import { inSpace, wheelsInBay, headingOff } from '../story/parking';
import { terrainHeightAt } from '../terrain';
import { createRig, type Rig } from '../testRig';
import { getVehicleConfig } from '../vehicles';
import { createWorld, type World } from '../world';
import { courseIds, getCourse } from './index';
import { quarter } from './quarter';
import { QUARTER_PARK_PATHS,
  QUARTER_ASPHALT, QUARTER_BAY, QUARTER_BLOCKS, QUARTER_BOUNDS, QUARTER_JUNCTIONS, QUARTER_KERB, QUARTER_LANDMARKS, QUARTER_OPEN, QUARTER_PARK, QUARTER_PAVEMENTS, QUARTER_ROADS, QUARTER_ROUNDABOUTS, QUARTER_SIGNS, QUARTER_SOLIDS, QUARTER_TOWER, QUARTER_WORKS,
  quarterFloor, quarterInside, roadDistance, type QuarterSolid,
} from './quarterLayout';

declare const console: { info(...args: unknown[]): void };

const worlds: World[] = [];
let physics: InstanceType<typeof RAPIER.World>;
const lodgy = getVehicleConfig('lodgy');

beforeAll(async () => {
  await RAPIER.init();
  physics = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
  buildStatics(RAPIER, physics, quarter);
  physics.step();
});
afterEach(() => {
  for (const world of worlds.splice(0)) world.dispose();
});

const STILL = { x: 0, y: 0, z: 0, w: 1 };
const inOpen = (x: number, z: number) => QUARTER_OPEN.some((r) => quarterInside(r, x, z));
const paved = (x: number, z: number) => QUARTER_PAVEMENTS.some((r) => quarterInside(r, x, z));
const floorAt = (x: number, z: number) => quarterFloor(x, z) + (paved(x, z) ? QUARTER_KERB : 0);
const onAsphalt = (x: number, z: number) => QUARTER_ASPHALT.some((r) => quarterInside(r, x, z));
const inBlock = (x: number, z: number) => QUARTER_BLOCKS.some((r) => quarterInside(r, x, z));
const inSolid = (s: QuarterSolid, x: number, z: number, margin = 0) => {
  const [c, n] = [Math.cos(s.yaw ?? 0), Math.sin(s.yaw ?? 0)];
  const [dx, dz] = [x - s.x, z - s.z];
  return Math.abs(dx * c - dz * n) <= s.w / 2 + margin && Math.abs(dx * n + dz * c) <= s.d / 2 + margin;
};

// Shortest way over the open edges between two nodes, without the edges named.
function graphDistance(from: string, to: [number, number], without: string[] = []): number {
  const { nodes, edges } = QUARTER_ROADS;
  const goal = 'goal';
  const all: Record<string, [number, number]> = { ...nodes, [goal]: to };
  const links = edges.filter((e) => !e.closed && !without.includes(e.id)).flatMap((e) => {
    const [a, b] = [nodes[e.from]!, nodes[e.to]!];
    const onIt = a[1] === to[1] && b[1] === to[1] && (a[0] - to[0]) * (b[0] - to[0]) < 0;
    return onIt ? [[e.from, goal], [goal, e.to]] : [[e.from, e.to]];
  });
  const dist: Record<string, number> = { [from]: 0 };
  for (let pass = 0; pass < 30; pass++) {
    for (const [a, b] of links) {
      const length = Math.hypot(all[a!]![0] - all[b!]![0], all[a!]![1] - all[b!]![1]);
      for (const [p, q] of [[a!, b!], [b!, a!]]) if ((dist[p!] ?? Infinity) + length < (dist[q!] ?? Infinity)) dist[q!] = dist[p!]! + length;
    }
  }
  return dist[goal] ?? Infinity;
}

describe('the roads (rule 1)', () => {
  const bay: [number, number] = [QUARTER_BAY.x, -30];
  const plan: Record<string, [number, number]> = {
    start: [40, 290], gate: [40, 50], westCorner: [-200, 50], roundA: [-200, -120], roundB: [-130, -120], bigRound: [-130, -255], avenue: [-60, -120], restaurantWest: [-60, -30], bay: [60, -30], towerNorth: [60, -180], tower: [240, -180], eastCorner: [240, 50],
  };

  test('the nodes are where the plan has them', () => {
    for (const [id, [x, z]] of Object.entries(plan)) expect(QUARTER_ROADS.nodes[id], id).toEqual([x, z]);
  });

  test('the bay is 950 to 1,200 m from the start by road, and either way alone is at most 1,200', () => {
    const [sx, sz] = QUARTER_ROADS.nodes.start!;
    const direct = roadDistance(sx, sz);
    const east = graphDistance('start', bay, ['remparts-west']);
    const west = graphDistance('start', bay, ['remparts-east']);
    console.info(`quarter routes from the start: shortest ${direct}, west only ${west}, east only ${east}`);
    expect(direct).toBeGreaterThanOrEqual(950);
    expect(direct).toBeLessThanOrEqual(1200);
    expect(direct).toBeCloseTo(graphDistance('start', bay), 6);
    for (const route of [west, east]) expect(route).toBeLessThanOrEqual(1200);
  });

  test('road distance falls toward the bay, from both sides and off the road', () => {
    expect(roadDistance(QUARTER_BAY.x, -30)).toBeCloseTo(0, 6);
    expect(roadDistance(40, 200)).toBeCloseTo(roadDistance(40, 290) - 90, 6);
    expect(roadDistance(40, 56)).toBeLessThan(roadDistance(40, 200));
    // Straight below the bay, behind the roadworks: the way round, not the way through.
    expect(roadDistance(30, 50)).toBeGreaterThan(600);
    expect(roadDistance(-34, -200)).toBeGreaterThan(100);
    expect(Number.isFinite(roadDistance(300, 330))).toBe(true);
  });

  test('no open road passes the roadworks', () => {
    expect(QUARTER_ROADS.edges.filter((e) => e.closed).map((e) => e.id)).toEqual(['roadworks']);
    for (let x = QUARTER_WORKS.x0 + 0.5; x < QUARTER_WORKS.x1; x += 1) {
      for (let z = QUARTER_WORKS.z0 + 0.5; z < QUARTER_WORKS.z1; z += 1) expect(onAsphalt(x, z) || inOpen(x, z), `${x},${z}`).toBe(false);
    }
  });
});

describe('the ground (rule 2)', () => {
  test('streets are 9 m, avenues 12 m, and pavements 0.12 m', () => {
    expect([...new Set(QUARTER_ROADS.edges.map((e) => e.width))].sort((a, b) => a - b)).toEqual([9, 12]);
    expect(QUARTER_KERB).toBe(0.12);
    expect(quarter.ground.length).toBeGreaterThan(20);
    // A pavement's top, a kerb above the road beside it, on the flat and on a grade.
    for (const [x, z] of [[47, 250], [47, 150], [40 - 7.5, 150]] as const) {
      const hit = physics.castRay(new RAPIER.Ray({ x, y: 30, z }, { x: 0, y: -1, z: 0 }), 60, true)!;
      expect(30 - hit.timeOfImpact - quarterFloor(x, z), `${x},${z}`).toBeCloseTo(QUARTER_KERB, 2);
    }
  });

  test('no grade is over 3 %, and the park is uneven', () => {
    let steep = 0;
    // West of the park, where only the grade moves the ground.
    for (let z = QUARTER_BOUNDS.z0; z < QUARTER_BOUNDS.z1 - 2; z += 2) steep = Math.max(steep, Math.abs(quarterFloor(-200, z + 2) - quarterFloor(-200, z)) / 2);
    expect(steep).toBeGreaterThan(0.015);
    expect(steep).toBeLessThanOrEqual(0.03);
    const p = QUARTER_PARK;
    let rough = 0;
    for (let x = p.x0 + 6; x < p.x1 - 6; x += 2) rough = Math.max(rough, Math.abs(quarterFloor(x, -190) - quarterFloor(-119.9, -190)));
    expect(rough).toBeGreaterThan(0.03);
    expect(terrainHeightAt(quarter, 40, 150)).toBeCloseTo(quarterFloor(40, 150), 3);
  });

  test('a friend set down on a whole metre stands there, and takes no fall', () => {
    const world = createWorld(RAPIER, { courseId: 'quarter', vehicleId: 'lodgy', story: true });
    worlds.push(world);
    world.addPlayer('p1');
    world.step(new Map());
    for (const [x, z] of [[30, -30], [31, -30], [-34, -190], [43, 251]] as const) {
      world.teleportPlayer('p1', { x, y: quarterFloor(x, z) + 0.2, z });
      for (let i = 0; i < 150; i++) world.step(new Map());
      expect(world.snapshot().players[0]!.grounded, `${x},${z}`).toBe(true);
      expect(world.snapshot().players[0]!.health, `${x},${z}`).toBe(100);
    }
  });

  test('the Lodgy climbs onto a pavement and drives off it again', () => {
    const rig = createRig(RAPIER, 'lodgy', quarter.checkpoints[0]!.spawn, quarter);
    rig.run(1);
    // Turn right off the start lane onto the east pavement, straighten, and back.
    const drive = (heading: number, until: () => boolean) => {
      for (let i = 0; i < 600 && !until(); i++) {
        const state = rig.vehicle.state();
        const error = Math.atan2(Math.sin(yawOf(state.rot) - heading), Math.cos(yawOf(state.rot) - heading));
        rig.run(TICK_DT, { steer: Math.max(-1, Math.min(1, error * 2)), throttle: rig.vehicle.forwardSpeed() < 3 ? 0.6 : 0 });
      }
      expect(until(), `at ${rig.vehicle.state().pos.x.toFixed(1)},${rig.vehicle.state().pos.z.toFixed(1)}`).toBe(true);
    };
    drive(-0.35, () => rig.vehicle.state().pos.x > 47.5);
    const up = rig.vehicle.state().pos;
    drive(0.35, () => rig.vehicle.state().pos.x < 43);
    expect(up.y - quarterFloor(up.x, up.z)).toBeGreaterThan(lodgy.rideHeight - 0.05 + 0.05);
    expect(rig.vehicle.health()).toBe(1);
    rig.world.free();
  });
});

// The car's box over the kerbs, lying along x or along z.
const carFits = (x: number, z: number, eastWest: boolean) => {
  const { x: w, y: h, z: l } = lodgy.halfExtents;
  const half = eastWest ? { x: l, z: w } : { x: w, z: l };
  return physics.intersectionWithShape({ x, y: floorAt(x, z) + 0.4 + h, z }, STILL, new RAPIER.Cuboid(half.x, h - 0.02, half.z)) === null;
};

const onFootFits = (x: number, z: number) => {
  const y = floorAt(x, z);
  const ball = new RAPIER.Ball(PLAYER_RADIUS);
  return [PLAYER_STEP_HEIGHT + PLAYER_RADIUS + 0.02, PLAYER_HEIGHT - PLAYER_RADIUS].every((up) => physics.intersectionWithShape({ x, y: y + up, z }, STILL, ball) === null);
};

// Cells joined to their four neighbours where both fit; every step can be taken back.
function flood(cell: number, from: { x: number; z: number }, fits: (x: number, z: number) => boolean): Set<string> {
  const start = [Math.round(from.x / cell), Math.round(from.z / cell)] as const;
  const seen = new Set([`${start[0]},${start[1]}`]);
  const tried = new Set(seen);
  const cells: (readonly [number, number])[] = [start];
  for (let at = 0; at < cells.length; at++) {
    const [i, j] = cells[at]!;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const key = `${i + di},${j + dj}`;
      if (tried.has(key)) continue;
      tried.add(key);
      if (!fits((i + di) * cell, (j + dj) * cell)) continue;
      seen.add(key);
      cells.push([i + di, j + dj]);
      if (seen.size > 2e6) throw new Error('the flood left the map');
    }
  }
  return seen;
}

describe('closed all round (rule 3)', () => {
  test('outside the open ground every metre is a block, and inside it none is', () => {
    let wrong = 0;
    for (let x = QUARTER_BOUNDS.x0 + 0.7; x < QUARTER_BOUNDS.x1; x += 1.9) {
      for (let z = QUARTER_BOUNDS.z0 + 0.7; z < QUARTER_BOUNDS.z1; z += 1.9) {
        if (quarterInside(QUARTER_WORKS, x, z)) continue;
        if (inOpen(x, z) === inBlock(x, z)) wrong += 1;
      }
    }
    expect(wrong).toBe(0);
  });

  test('a flood of the car from the start reaches every road and stays inside', () => {
    const cell = 1;
    const reach = flood(cell, { x: 43, z: 290 }, (x, z) => carFits(x, z, false) || carFits(x, z, true));
    const has = (x: number, z: number) => reach.has(`${Math.round(x / cell)},${Math.round(z / cell)}`);
    for (const e of QUARTER_ROADS.edges.filter((e) => !e.closed)) {
      const [a, b] = [QUARTER_ROADS.nodes[e.from]!, QUARTER_ROADS.nodes[e.to]!];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      // Both lanes, every 5 m, clear of the island in the middle of a roundabout.
      for (let s = 0; s <= length; s += 5) {
        for (const side of [-1, 1]) {
          const x = a[0] + ((b[0] - a[0]) * s - (b[1] - a[1]) * side * (e.width / 4)) / length;
          const z = a[1] + ((b[1] - a[1]) * s + (b[0] - a[0]) * side * (e.width / 4)) / length;
          if (QUARTER_ROUNDABOUTS.some((r) => Math.hypot(x - r.x, z - r.z) < r.island + 2.5)) continue;
          expect(has(x, z), `${e.id} ${x},${z}`).toBe(true);
        }
      }
    }
    expect(has((QUARTER_PARK.x0 + QUARTER_PARK.x1) / 2, (QUARTER_PARK.z0 + QUARTER_PARK.z1) / 2)).toBe(true);
    for (const key of reach) {
      const [i, j] = key.split(',').map(Number) as [number, number];
      expect(inOpen(i * cell, j * cell), key).toBe(true);
    }
  }, 120_000);

  test('a flood on foot reaches every open place, and nobody gets into a block', () => {
    const cell = 0.5;
    const reach = flood(cell, { x: 47, z: 290 }, onFootFits);
    const has = (x: number, z: number) => reach.has(`${Math.round(x / cell)},${Math.round(z / cell)}`);
    const lost: string[] = [];
    for (let x = QUARTER_BOUNDS.x0; x <= QUARTER_BOUNDS.x1; x += cell) {
      for (let z = QUARTER_BOUNDS.z0; z <= QUARTER_BOUNDS.z1; z += cell) {
        if (inOpen(x, z) && !has(x, z) && onFootFits(x, z)) lost.push(`${x},${z}`);
      }
    }
    expect(lost).toEqual([]);
    for (const key of reach) {
      const [i, j] = key.split(',').map(Number) as [number, number];
      expect(inOpen(i * cell, j * cell), key).toBe(true);
    }
    for (const l of QUARTER_LANDMARKS.filter((l) => l.kind === 'restaurant' || l.kind === 'park')) expect(has(l.x, l.z + (l.kind === 'restaurant' ? 0.5 : 0)), l.id).toBe(true);
  }, 180_000);

  test('nothing to stand on lets a jump get onto a wall or a roof', () => {
    const jump = PLAYER_JUMP_SPEED ** 2 / (2 * GRAVITY) + PLAYER_STEP_HEIGHT;
    const carRoof = lodgy.rideHeight + lodgy.halfExtents.y;
    const lowest = Math.min(...QUARTER_BLOCKS.map((b) => b.h));
    expect(carRoof + jump + QUARTER_KERB).toBeLessThan(lowest);
    for (const s of QUARTER_SOLIDS) {
      // Low enough to climb means low enough that nothing is reached from its top.
      if (s.h <= carRoof + jump) expect(s.h + jump + QUARTER_KERB, s.key).toBeLessThan(lowest);
    }
  });

  test('solids leave a friend room to pass or none at all', () => {
    const gap = 2 * PLAYER_RADIUS;
    const free = QUARTER_SOLIDS.filter((s) => s.key !== 'quarter.tower' && s.key !== 'quarter.works.fence' && s.key !== 'quarter.island');
    for (const s of free) {
      expect(inBlock(s.x, s.z), `${s.key} ${s.x},${s.z}`).toBe(false);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const edge = dx !== 0 ? s.w / 2 : s.d / 2;
        const built = (d: number) => inBlock(s.x + dx * (edge + d), s.z + dz * (edge + d));
        if (built(0.02)) continue;
        for (let d = 0.1; d <= gap; d += 0.05) expect(built(d), `${s.key} ${s.x},${s.z}`).toBe(false);
      }
    }
  });
});

describe('the park is furnished', () => {
  test('a kiosk, benches, hedges and lamps stand in it, none on a path', () => {
    const inPark = QUARTER_SOLIDS.filter((s) => quarterInside(QUARTER_PARK, s.x, s.z));
    for (const [key, least] of [['quarter.kiosk', 1], ['quarter.bench', 8], ['quarter.hedge', 6], ['quarter.lamp', 12]] as const) expect(inPark.filter((s) => s.key === key).length, key).toBeGreaterThanOrEqual(least);
    const points = QUARTER_PARK_PATHS.flatMap((path) => Array.from({ length: 800 }, (_, i) => path(i / 800)));
    for (const s of inPark.filter((o) => ['quarter.kiosk', 'quarter.bench', 'quarter.hedge', 'quarter.lamp'].includes(o.key))) {
      const clear = Math.min(...points.map(([x, z]) => Math.hypot(Math.max(0, Math.abs(x - s.x) - s.w / 2), Math.max(0, Math.abs(z - s.z) - s.d / 2))));
      // A path is 1.95 m to each side, its edging included.
      expect(clear, `${s.key} ${s.x},${s.z}`).toBeGreaterThan(1.95);
    }
  });
});

describe('the car gets everywhere and back (rule 3)', () => {
  test('a real Lodgy drives every road, into the park and out, and home again, unhurt', () => {
    // Keeping right on the way out; passing each island on its right.
    const tour: [number, number][] = [
      [43, 290], [43, 60], [34, 54], [-190, 54], [-197.75, 42], [-197.75, -105], [-191, -117], [-139, -117], [-133, -130], [-133, -238], [-145, -255], [-130, -270], [-115, -258], [-40, -252.75],
      [55, -252.75], [57.75, -240], [57.75, -188], [68, -183], [232, -183], [237.75, -170], [237.75, 45], [228, 47], [72, 47], [62, 52], [47, 50], [43, 62], [43, 80], [43, 200],
    ];
    const inner: [number, number][] = [
      [43, 200], [43, 60], [34, 54], [-190, 54], [-197.75, 42], [-197.75, -105], [-191, -117], [-139, -111], [-121, -111], [-70, -117], [-62.25, -108], [-62.25, -37], [-54, -32], [52, -32], [57.75, -40], [57.75, -112],
      // Up into the park between its trees, round and out again.
      [53, -123], [20, -123], [-11, -130], [-12, -156], [-6, -161], [3, -156], [3, -134], [-8, -123], [-50, -123], [-70, -117], [-121, -123],
    ];
    const rig = createRig(RAPIER, 'lodgy', quarter.checkpoints[0]!.spawn, quarter);
    rig.run(1);
    let ticks = 0;
    for (const path of [tour, inner]) {
      for (const [x, z] of path) {
        for (let i = 0; ; i++) {
          const s = rig.vehicle.state();
          if (Math.hypot(x - s.pos.x, z - s.pos.z) < 4) break;
          expect(i, `stuck at ${s.pos.x.toFixed(1)},${s.pos.z.toFixed(1)} on the way to ${x},${z}`).toBeLessThan(60 * 60);
          const f = rotate(s.rot, vec3(0, 0, -1));
          const error = Math.atan2(f.x * (z - s.pos.z) - f.z * (x - s.pos.x), f.x * (x - s.pos.x) + f.z * (z - s.pos.z));
          const top = Math.abs(error) > 0.3 ? 4 : 9;
          rig.run(TICK_DT, { steer: Math.max(-1, Math.min(1, error * 2)), throttle: rig.vehicle.forwardSpeed() < top ? 0.6 : 0, brake: rig.vehicle.forwardSpeed() > top + 1 });
          ticks += 1;
          expect(inOpen(s.pos.x, s.pos.z), `left the open ground at ${s.pos.x},${s.pos.z}`).toBe(true);
        }
      }
    }
    console.info(`quarter tour driven in ${(ticks / 60).toFixed(0)} s of game time`);
    expect(rig.vehicle.health()).toBe(1);
    rig.world.free();
  }, 120_000);
});

describe('checkpoints (rule 4)', () => {
  test('are at the start and the three roundabouts, each facing along the road on clear asphalt', () => {
    expect(quarter.checkpoints.map((c) => c.id)).toEqual(['cp-0', 'cp-1', 'cp-2', 'cp-3']);
    const [start, ...rounds] = quarter.checkpoints;
    expect(rotate(start!.spawn.rot, vec3(0, 0, -1)).z).toBeCloseTo(-1, 6);
    expect(start!.spawn.pos.z).toBeCloseTo(290, 6);
    rounds.forEach((checkpoint, i) => {
      const r = QUARTER_ROUNDABOUTS[i]!;
      const { pos, rot } = checkpoint.spawn;
      expect(Math.hypot(pos.x - r.x, pos.z - r.z)).toBeCloseTo(r.lane, 6);
      // Along the circle: across the radius.
      const forward = rotate(rot, vec3(0, 0, -1));
      expect(Math.abs(forward.x * (pos.x - r.x) + forward.z * (pos.z - r.z))).toBeLessThan(1e-6);
      expect(onAsphalt(pos.x, pos.z)).toBe(true);
      expect(carFits(pos.x, pos.z, true), checkpoint.id).toBe(true);
      expect(Math.abs(checkpoint.trigger.center.x - r.x)).toBeLessThan(1e-6);
      expect(checkpoint.trigger.halfExtents.x).toBeGreaterThanOrEqual(r.half);
    });
  });
});

describe('signs (rule 6)', () => {
  test('stand at every junction on two sides, off the road, naming its streets in French and Arabic', () => {
    const degree = (id: string) => QUARTER_ROADS.edges.filter((e) => e.from === id || e.to === id).length;
    expect([...QUARTER_JUNCTIONS].sort()).toEqual(Object.keys(QUARTER_ROADS.nodes).filter((id) => degree(id) >= 3).sort());
    for (const node of QUARTER_JUNCTIONS) {
      const [x, z] = QUARTER_ROADS.nodes[node]!;
      const signs = QUARTER_SIGNS.filter((s) => s.node === node);
      expect(signs, node).toHaveLength(2);
      expect((signs[0]!.x - x) * (signs[1]!.x - x) < 0 && (signs[0]!.z - z) * (signs[1]!.z - z) < 0, node).toBe(true);
      for (const sign of signs) {
        expect(onAsphalt(sign.x, sign.z), sign.id).toBe(false);
        expect(inOpen(sign.x, sign.z), sign.id).toBe(true);
        expect(QUARTER_SOLIDS.filter((s) => inSolid(s, sign.x, sign.z)).map((s) => s.key), sign.id).toEqual(['quarter.signPole']);
        expect(sign.streets.length).toBeGreaterThan(0);
        for (const street of sign.streets) {
          expect(street.fr.length).toBeGreaterThan(3);
          expect(street.ar).toMatch(/[؀-ۿ]/);
        }
      }
    }
  });
});

const TURNING = (2 * lodgy.wheelZ) / Math.tan(lodgy.maxSteer);

// One scripted parallel park: stopped alongside the car beyond the space, then reversing in on two locks.
function park(rig: Rig, west: boolean, neighbourHit: () => boolean) {
  const course = quarter.quarter!;
  const ahead = west ? -1 : 1;
  const heading = west ? Math.PI / 2 : -Math.PI / 2;
  const turn = () => {
    const d = yawOf(rig.vehicle.state().rot) - heading;
    return Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
  };
  // Kerb on the right going west, on the left going east.
  const toKerb = west ? 1 : -1;
  let knocked = false;
  const go = (steer: number, gear: 1 | -1, until: () => boolean, seconds = 30) => {
    for (let i = 0; i < seconds * 60 && !until(); i++) {
      const fast = Math.abs(rig.vehicle.forwardSpeed()) > 0.9;
      rig.run(TICK_DT, { steer, throttle: fast ? 0 : gear * 0.5, brake: false });
      if (!knocked && neighbourHit()) console.info("hit", x().toFixed(2), z().toFixed(2), turn().toFixed(2), steer, gear);
      knocked ||= neighbourHit();
    }
    for (let i = 0; i < 120 && Math.abs(rig.vehicle.forwardSpeed()) > 0.05; i++) {
      rig.run(TICK_DT, { steer, brake: true });
      if (!knocked && neighbourHit()) console.info("hit", x().toFixed(2), z().toFixed(2), turn().toFixed(2), steer, gear);
      knocked ||= neighbourHit();
    }
  };
  const x = () => rig.vehicle.state().pos.x;
  const z = () => rig.vehicle.state().pos.z;
  rig.run(1, { brake: true });
  const shift = z() - course.bay.center.z;
  // Back on lock toward the kerb, then on the other lock until straight again.
  // Two equal arcs of the Lodgy's tightest circle add up to the shift.
  const swing = Math.acos(1 - shift / (2 * TURNING));
  go(toKerb, -1, () => turn() >= swing);
  // Back no further than the car behind allows; finish straightening forward.
  go(-toKerb, -1, () => turn() < 0.04 || (x() - course.bay.center.x) * -ahead > 0.7);
  go(toKerb, 1, () => turn() < 0.04);
  go(0, ((course.bay.center.x - x()) * ahead > 0 ? 1 : -1) as 1 | -1, () => Math.abs(x() - course.bay.center.x) < 0.25);
  rig.run(2.5, { brake: true });
  return { knocked };
}

describe('the parking space (rule 5)', () => {
  test('is 6.5 x 2.4 m on the north kerb between two parked cars, both solid', () => {
    const q = quarter.quarter!;
    expect([q.bay.halfExtents.x * 2, q.bay.halfExtents.z * 2]).toEqual([6.5, 2.4]);
    expect(q.bayYaw).toBeCloseTo(Math.PI / 2, 9);
    expect(q.bay.center.z).toBeLessThan(-34.5);
    expect(q.neighbours).toHaveLength(2);
    const [west, east] = q.neighbours.map((n) => quarter.walls[n]!);
    expect(west!.center.x + west!.halfExtents.x).toBeCloseTo(q.bay.center.x - 3.25, 6);
    expect(east!.center.x - east!.halfExtents.x).toBeCloseTo(q.bay.center.x + 3.25, 6);
    for (const car of [west!, east!]) expect(physics.intersectionWithShape(car.center, STILL, new RAPIER.Ball(0.05))).not.toBeNull();
    expect(Math.hypot(q.door.x - q.bay.center.x, q.door.z - q.bay.center.z)).toBeLessThan(6);
  });

  for (const [name, west] of [['heading west', true], ['heading east', false]] as const) {
    test(`a scripted Lodgy parks in it ${name} without a knock`, () => {
      const q = quarter.quarter!;
      const ahead = west ? -1 : 1;
      const yaw = west ? Math.PI / 2 : -Math.PI / 2;
      const spawn: Pose = { pos: vec3(q.bay.center.x + ahead * 5.6, quarterFloor(20, -33), -33.1), rot: { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) } };
      const rig = createRig(RAPIER, 'lodgy', spawn, quarter);
      const chassis = new RAPIER.Cuboid(lodgy.halfExtents.x + 0.02, lodgy.halfExtents.y, lodgy.halfExtents.z + 0.02);
      const neighbours = q.neighbours.map((n) => quarter.walls[n]!);
      const hit = () => {
        const s = rig.vehicle.state();
        return neighbours.some((b) => chassis.intersectsShape(s.pos, s.rot, new RAPIER.Cuboid(b.halfExtents.x, b.halfExtents.y, b.halfExtents.z), b.center, b.rot));
      };
      const { knocked } = park(rig, west, hit);
      const state = rig.vehicle.state();
      const input = { car: { pos: state.pos, rot: state.rot }, speed: Math.hypot(state.linvel.x, state.linvel.z), bay: q.bay, bayYaw: q.bayYaw, wheels: lodgy };
      console.info(`parked ${name}: ${(state.pos.x - q.bay.center.x).toFixed(2)} m along, ${(state.pos.z - q.bay.center.z).toFixed(2)} m across, ${headingOff(input.car, q.bayYaw).toFixed(1)}° off, knocked ${knocked}`);
      expect(knocked).toBe(false);
      expect(wheelsInBay(input.car, q.bay, lodgy)).toBe(true);
      expect(inSpace(input)).toBe(true);
      expect(input.speed).toBeLessThan(0.1);
      expect(rig.vehicle.health()).toBe(1);
      rig.world.free();
    });
  }
});

describe('the tower, to find the way by', () => {
  test('its top 10 m is seen from at least 7 points in 10 along the open roads, the start road included', () => {
    expect([QUARTER_TOWER.size, QUARTER_TOWER.height >= 75]).toEqual([12, true]);
    const tower = QUARTER_SOLIDS.find((s) => s.key === 'quarter.tower')!;
    const top = tower.floor + tower.h;
    // From eye height, a straight line that meets nothing before the tower.
    const sees = (x: number, z: number) =>
      [0.5, 5, 9.5].some((below) => {
        const eye = { x, y: floorAt(x, z) + 1.6, z };
        const to = { x: QUARTER_TOWER.x - x, y: top - below - eye.y, z: QUARTER_TOWER.z - z };
        const length = Math.hypot(to.x, to.y, to.z);
        const hit = physics.castRay(new RAPIER.Ray(eye, { x: to.x / length, y: to.y / length, z: to.z / length }), length, true);
        if (!hit) return true;
        const at = { x: eye.x + (to.x / length) * hit.timeOfImpact, z: eye.z + (to.z / length) * hit.timeOfImpact };
        return inSolid(tower, at.x, at.z, 0.05);
      });
    let seen = 0;
    let all = 0;
    const start: boolean[] = [];
    for (const e of QUARTER_ROADS.edges.filter((e) => !e.closed)) {
      const [a, b] = [QUARTER_ROADS.nodes[e.from]!, QUARTER_ROADS.nodes[e.to]!];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let s = 2.5; s < length; s += 5) {
        const found = sees(a[0] + ((b[0] - a[0]) * s) / length, a[1] + ((b[1] - a[1]) * s) / length);
        all += 1;
        if (found) seen += 1;
        if (e.id === 'boulevard') start.push(found);
      }
    }
    const share = seen / all;
    console.info(`tower seen from ${(share * 100).toFixed(1)}% of ${all} road points, from ${start.filter(Boolean).length} of ${start.length} on the start road`);
    expect(share).toBeGreaterThanOrEqual(0.7);
    expect(start.filter(Boolean).length / start.length).toBeGreaterThanOrEqual(0.7);
    expect(sees(43, 290)).toBe(true);
  });

  test('the hotels are still there', () => {
    expect(QUARTER_BLOCKS.filter((b) => b.kind === 'hotel').length).toBeGreaterThan(120);
  });
});

describe('the course', () => {
  test('is registered as quarter, kept out of the lobby list, and builds into a world that stays up', () => {
    expect(getCourse('quarter')).toBe(quarter);
    expect(courseIds()).not.toContain('quarter');
    const world = createWorld(RAPIER, { courseId: 'quarter', vehicleId: 'lodgy', story: true });
    worlds.push(world);
    for (let i = 1; i <= 6; i++) world.addPlayer(`p${i}`);
    for (let i = 0; i < 180; i++) world.step(new Map());
    const snapshot = world.snapshot();
    expect(snapshot.vehicle.pos.x).toBeCloseTo(43, 1);
    expect(snapshot.vehicle.health).toBe(1);
    expect(snapshot.restarts).toBe(0);
    for (const player of snapshot.players) expect(player.pos.y).toBeGreaterThan(-0.1);
  });

  test('a real player walks from the bay up the park and back', () => {
    const world = createWorld(RAPIER, { courseId: 'quarter', vehicleId: 'lodgy', story: true });
    worlds.push(world);
    world.addPlayer('p1');
    world.teleportPlayer('p1', { x: 20, y: quarterFloor(20, -33) + 0.2, z: -33 });
    const me = () => world.snapshot().players[0]!.pos;
    const walk = (x: number, z: number) => {
      for (let t = 0; t < 4000; t++) {
        const at = me();
        if (Math.hypot(x - at.x, z - at.z) < 0.6) return;
        world.step(new Map([['p1', { ...NEUTRAL_INPUT, moveY: 1, sprint: true, yaw: Math.atan2(-(x - at.x), -(z - at.z)) }]]));
      }
      expect.fail(`stuck at ${me().x},${me().z} on the way to ${x},${z}`);
    };
    for (let i = 0; i < 30; i++) world.step(new Map());
    walk(20, -39.5);
    walk(20, -33);
    walk(55, -32);
    walk(55, -120);
    walk(20, -135);
    walk(55, -120);
    walk(55, -32);
    walk(20, -33);
  });
});
