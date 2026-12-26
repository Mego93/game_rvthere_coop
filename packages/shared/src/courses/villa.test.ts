import RAPIER from '@dimforge/rapier3d-compat';
import { afterEach, beforeAll, describe, expect, test } from 'vitest';
import { GRAVITY, PLAYER_HEIGHT, PLAYER_RADIUS, PLAYER_STEP_HEIGHT, TICK_DT } from '../constants';
import { groundHeightAt } from '../groundProbe';
import { vec3 } from '../math';
import { NEUTRAL_INPUT, type PlayerInput } from '../protocol';
import { buildStatics } from '../statics';
import { SPOT_KINDS, type SpotKind } from '../story/days';
import { createWorld, type World } from '../world';
import { courseIds, getCourse } from './index';
import { terrainHeightAt } from '../terrain';
import { inWater } from '../story/pool';
import { villa } from './villa';
import { VILLA_CAPS, VILLA_DOORS, VILLA_GYM_RECT, VILLA_SOLIDS, VILLA_WALLS, solidBox } from './villaSolids';

beforeAll(async () => {
  await RAPIER.init();
});

const worlds: World[] = [];
afterEach(() => {
  for (const world of worlds.splice(0)) world.dispose();
});

const gateSpot = () => villa.spots!.find((spot) => spot.kind === 'gate')!;
// The top of what a player stands on: a ground box or an uneven patch.
const floorAt = (x: number, z: number): number | null => {
  const box = groundHeightAt(villa.ground, x, z);
  const patch = terrainHeightAt(villa, x, z);
  return box === null && patch === null ? null : Math.max(box ?? -Infinity, patch ?? -Infinity);
};
// Every spot as it stood before the dressing of step 43d: id, kind, x, z, radius.
const SPOTS_BEFORE = [
  // The kitchen and the sofa moved with the rooms, to the size of the photos.
  'kitchen kitchen -7 -16 2.2', 'chef chef -11 -16 2.2',
  'couch-0 couch -9.5 -6.2 0.4', 'couch-1 couch -9.5 -7.3 0.4', 'couch-2 couch -9.1 -8.2 0.4', 'couch-3 couch -7.9 -8.2 0.4', 'couch-4 couch -7.5 -7.3 0.4', 'couch-5 couch -7.5 -6.4 0.4',
  'board board -12 -4 2',
  ...Array.from({ length: 6 }, (_, i) => `laptop-${i} laptop ${(-2.5 + 1.8 * i).toFixed(1)} -21.5 0.8`),
  ...Array.from({ length: 6 }, (_, i) => `bed-${i} bed ${(-2.5 + 1.8 * i).toFixed(1)} -12 0.8`),
  'gate gate 0 27 7', 'atm atm -8 34 2', 'shop shop 8 34 2.5',
  // Step 41e-1.
  'gym-0 gym 22.5 13.35 0.8', 'gym-1 gym 25.1 13.35 0.8', 'gym-2 gym 25.9 15.4 0.8', 'gym-3 gym 31.6 17.05 0.8', 'gym-4 gym 20.5 18.2 0.8', 'gym-5 gym 30.2 14 0.8', 'pool pool 17 3 3',
  // Step 41g-1.
  ...Array.from({ length: 4 }, (_, i) => `lounger-${i} lounger ${(12.4 + 2.2 * i).toFixed(1)} -0.1 0.8`),
];

describe('V1: the course', () => {
  test('is registered as villa, labelled Villa, and kept out of the lobby list', () => {
    expect(getCourse('villa')).toBe(villa);
    expect(villa.id).toBe('villa');
    expect(villa.label).toBe('Villa');
    expect(courseIds()).not.toContain('villa');
  });

  test('has no race elements, corridor or ambient', () => {
    expect(villa.checkpoints.map((checkpoint) => checkpoint.id)).toEqual(['cp-0']);
    expect(villa.coins).toEqual([]);
    expect(villa.pickups).toEqual([]);
    expect(villa.props).toEqual([]);
    expect(villa.stops).toEqual([]);
    expect(villa.ravines).toEqual([]);
    expect(villa.corridor).toBeUndefined();
    expect(villa.ambient).toBeUndefined();
    expect(villa.enemyDensity).toBeUndefined();
  });

  test('spans 80 m by 60 m of grounds, with a verge outside the gate', () => {
    const xs = villa.ground.flatMap((box) => [box.center.x - box.halfExtents.x, box.center.x + box.halfExtents.x]);
    const zs = villa.ground.flatMap((box) => [box.center.z - box.halfExtents.z, box.center.z + box.halfExtents.z]);
    expect(Math.min(...xs)).toBe(-40);
    expect(Math.max(...xs)).toBe(40);
    expect(Math.min(...zs)).toBe(-30);
    expect(Math.max(...zs)).toBeGreaterThanOrEqual(30);
  });

  test('parks the Lodgy at the gate', () => {
    const gate = gateSpot();
    const spawn = villa.checkpoints[0]!.spawn;
    expect(Math.hypot(spawn.pos.x - gate.pos.x, spawn.pos.z - gate.pos.z)).toBeLessThanOrEqual(gate.radius);
  });

  test('builds into a world with a vehicle and a player that stay up', () => {
    const world = createWorld(RAPIER, { courseId: 'villa', vehicleId: 'lodgy', story: true });
    worlds.push(world);
    world.addPlayer('p1');
    for (let i = 0; i < 60; i++) world.step(new Map());
    const snapshot = world.snapshot();
    expect(snapshot.vehicle.pos.y).toBeGreaterThan(0);
    expect(snapshot.vehicle.pos.y).toBeLessThan(2);
    expect(snapshot.players).toHaveLength(1);
    expect(snapshot.players[0]!.pos.y).toBeGreaterThan(-0.1);
  });
});

describe('V2: the spots', () => {
  const spots = villa.spots!;
  const ofKind = (kind: SpotKind) => spots.filter((spot) => spot.kind === kind);

  test('counts per kind', () => {
    const counts = Object.fromEntries(SPOT_KINDS.map((kind) => [kind, ofKind(kind).length]));
    expect(counts).toEqual({ kitchen: 1, chef: 1, laptop: 6, bed: 6, couch: 6, board: 1, atm: 1, shop: 1, gate: 1, tailor: 0, gym: 6, pool: 1, lounger: 4 });
  });

  test('ids are unique and numbered per kind, the couch as couch-0 to couch-5', () => {
    expect(new Set(spots.map((spot) => spot.id)).size).toBe(spots.length);
    expect(ofKind('couch').map((spot) => spot.id)).toEqual(['couch-0', 'couch-1', 'couch-2', 'couch-3', 'couch-4', 'couch-5']);
    expect(ofKind('laptop').map((spot) => spot.id)).toEqual(Array.from({ length: 6 }, (_, i) => `laptop-${i}`));
    expect(ofKind('bed').map((spot) => spot.id)).toEqual(Array.from({ length: 6 }, (_, i) => `bed-${i}`));
  });

  test('every spot has a positive radius and stands on the ground', () => {
    for (const spot of spots) {
      expect(spot.radius).toBeGreaterThan(0);
      expect(floorAt(spot.pos.x, spot.pos.z), spot.id).toBeCloseTo(spot.pos.y, 6);
    }
  });

  test('the ATM and the shop are outside the gate, the rest inside the grounds', () => {
    for (const spot of spots) {
      if (spot.kind === 'atm' || spot.kind === 'shop') expect(spot.pos.z, spot.id).toBeGreaterThan(30);
      else expect(spot.pos.z, spot.id).toBeLessThanOrEqual(30);
    }
  });

  test('spots of the same kind do not overlap', () => {
    for (const kind of SPOT_KINDS) {
      const same = ofKind(kind);
      for (let i = 0; i < same.length; i++)
        for (let j = i + 1; j < same.length; j++) {
          const a = same[i]!;
          const b = same[j]!;
          expect(Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z), `${a.id} ${b.id}`).toBeGreaterThanOrEqual(a.radius + b.radius - 0.001);
        }
    }
  });
});

// A walkability grid over the static scene: a cell is free when a player capsule (two balls) fits, and neighbours connect when the ground differs by at most a step.
function reachable(from: { x: number; z: number }) {
  const world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
  buildStatics(RAPIER, world, villa);
  world.step();
  const CELL = 0.5;
  const ball = new RAPIER.Ball(PLAYER_RADIUS);
  const key = (i: number, j: number) => `${i},${j}`;
  const heights = new Map<string, number | null>();
  const heightOf = (i: number, j: number): number | null => {
    const k = key(i, j);
    if (!heights.has(k)) {
      const h = floorAt(i * CELL, j * CELL);
      const blocked =
        h === null ||
        [PLAYER_STEP_HEIGHT + PLAYER_RADIUS + 0.02, PLAYER_HEIGHT - PLAYER_RADIUS].some(
          (up) => world.intersectionWithShape({ x: i * CELL, y: h + up, z: j * CELL }, { x: 0, y: 0, z: 0, w: 1 }, ball) !== null,
        );
      heights.set(k, blocked ? null : h);
    }
    return heights.get(k)!;
  };
  const start: [number, number] = [Math.round(from.x / CELL), Math.round(from.z / CELL)];
  const seen = new Set([key(...start)]);
  const queue = [start];
  for (let at = 0; at < queue.length; at++) {
    const [i, j] = queue[at]!;
    const h = heightOf(i, j)!;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const next = heightOf(i + di, j + dj);
      if (next === null || Math.abs(next - h) > PLAYER_STEP_HEIGHT || seen.has(key(i + di, j + dj))) continue;
      seen.add(key(i + di, j + dj));
      queue.push([i + di, j + dj]);
    }
  }
  world.free();
  return (x: number, z: number) => seen.has(key(Math.round(x / CELL), Math.round(z / CELL)));
}

describe('V1: walking', () => {
  test('from the gate a player can walk to every spot', () => {
    const can = reachable(gateSpot().pos);
    for (const spot of villa.spots!) expect(can(spot.pos.x, spot.pos.z), spot.id).toBe(true);
  });

  test('a player on the pool floor can reach the gate, so the pool can be climbed out of', () => {
    expect(groundHeightAt(villa.ground, 17, 3)!).toBeLessThan(-0.5);
    expect(reachable({ x: 17, z: 3 })(gateSpot().pos.x, gateSpot().pos.z)).toBe(true);
  });

  test('the grid does not reach beyond the perimeter', () => {
    const can = reachable(gateSpot().pos);
    expect(can(-45, 0)).toBe(false);
    expect(can(0, -35)).toBe(false);
  });
});

describe('V1: walking in the physics', () => {
  const input = (fields: Partial<PlayerInput>): PlayerInput => ({ ...NEUTRAL_INPUT, seq: 0, ...fields });
  const make = (): World => {
    const world = createWorld(RAPIER, { courseId: 'villa', vehicleId: 'lodgy', story: true });
    worlds.push(world);
    world.addPlayer('p1');
    return world;
  };
  const walk = (world: World, yaw: number, seconds: number) => {
    for (let i = 0; i < seconds / TICK_DT; i++) world.step(new Map([['p1', input({ moveY: 1, yaw })]]));
    return world.snapshot().players[0]!.pos;
  };

  test('a player climbs out of the pool by its steps', () => {
    const world = make();
    world.teleportPlayer('p1', vec3(19, -0.98, 3));
    world.step(new Map());
    const pos = walk(world, Math.PI / 2, 8);
    expect(pos.y).toBeGreaterThan(-0.05);
    expect(pos.x).toBeLessThan(12);
  });

  test('a player walks through a door gap of the house', () => {
    const world = make();
    world.teleportPlayer('p1', vec3(-7.5, 0.12, 3));
    world.step(new Map());
    const pos = walk(world, 0, 4);
    expect(pos.z).toBeLessThan(-3);
  });
});

const gapTo = (box: { center: { x: number; z: number }; halfExtents: { x: number; z: number } }, x: number, z: number) =>
  Math.hypot(Math.max(0, Math.abs(x - box.center.x) - box.halfExtents.x), Math.max(0, Math.abs(z - box.center.z) - box.halfExtents.z));

// The boxes a walker can meet: not the caps over the walls and roofs.
const inTheWay = villa.walls.filter((box) => box.center.y - box.halfExtents.y < 2);

describe('43d: the dressed villa', () => {
  test('keeps every spot\'s id, kind, x, z and radius', () => {
    const now = villa.spots!.map((s) => `${s.id} ${s.kind} ${s.kind === 'couch' || s.kind === 'laptop' || s.kind === 'bed' || s.kind === 'lounger' ? s.pos.x.toFixed(1) : s.pos.x} ${s.pos.z} ${s.radius}`);
    expect(now.sort()).toEqual([...SPOTS_BEFORE].sort());
  });

  test('collides with the structural walls and every solid thing of the one list', () => {
    expect(villa.walls).toEqual([...VILLA_WALLS, ...VILLA_SOLIDS.map(solidBox), ...VILLA_CAPS]);
    for (const solid of VILLA_SOLIDS) expect(solid.key, JSON.stringify(solid)).toBeTruthy();
  });

  test('leaves every spot\'s standing place, 0.5 m round its centre, free', () => {
    for (const spot of villa.spots!)
      for (const box of inTheWay) expect(gapTo(box, spot.pos.x, spot.pos.z), `${spot.id} at ${box.center.x},${box.center.z}`).toBeGreaterThanOrEqual(0.5 - 1e-9);
  });

  test('keeps 1.2 m of free width through every door', () => {
    expect(VILLA_DOORS.length).toBe(12);
    for (const door of VILLA_DOORS) {
      // The clear stretches across the opening, 0.8 m either side of its wall.
      const half = door.width / 2;
      const taken = inTheWay.flatMap((box) => {
        const across = door.along === 'x' ? box.center.x : box.center.z;
        const acrossHalf = door.along === 'x' ? box.halfExtents.x : box.halfExtents.z;
        const off = door.along === 'x' ? Math.abs(box.center.z - door.at) - box.halfExtents.z : Math.abs(box.center.x - door.at) - box.halfExtents.x;
        return off < 0.8 && box.halfExtents.y * 2 > PLAYER_STEP_HEIGHT ? [[across - acrossHalf, across + acrossHalf] as const] : [];
      }).sort((a, b) => a[0] - b[0]);
      let from = door.centre - half;
      let widest = 0;
      for (const [a, b] of taken) {
        if (b <= from || a >= door.centre + half) continue;
        widest = Math.max(widest, a - from);
        from = Math.max(from, b);
      }
      widest = Math.max(widest, door.centre + half - from);
      expect(widest, `door ${door.along} ${door.at} ${door.centre}`).toBeGreaterThanOrEqual(1.2);
    }
  });

  test('has mounds up to 1.2 m, off the paths, the court, the pool and the parking', () => {
    const tops = (villa.terrain ?? []).flatMap((patch) => patch.heights);
    expect(Math.max(...tops)).toBeGreaterThanOrEqual(1);
    expect(Math.max(...tops)).toBeLessThanOrEqual(1.2 + 1e-6);
    for (let x = -2.5; x <= 2.5; x += 0.5) for (let z = -2; z <= 30; z += 0.5) expect(terrainHeightAt(villa, x, z) ?? 0).toBe(0);
    for (let x = -8; x <= 8; x += 1) for (let z = 18; z <= 30; z += 1) expect(terrainHeightAt(villa, x, z) ?? 0).toBe(0);
    for (const patch of villa.terrain ?? [])
      for (let i = 0; i <= patch.cols; i++)
        for (let j = 0; j <= patch.rows; j++)
          if (i === 0 || j === 0 || i === patch.cols || j === patch.rows) expect(patch.heights[j * (patch.cols + 1) + i]).toBeCloseTo(0, 6);
    // No flat slab under a patch, so the two are never drawn on top of each other.
    for (const patch of villa.terrain ?? []) expect(groundHeightAt(villa.ground, patch.x0 + (patch.cols * patch.cell) / 2, patch.z0 + (patch.rows * patch.cell) / 2)).toBeNull();
  });
});

describe('the pool side of the photos', () => {
  const things = (key: string) => VILLA_SOLIDS.filter((s) => s.key === key);

  test('stands a row of loungers with drum tables between, a bar table and a gazebo', () => {
    const row = things('proc.lounger').filter((s) => s.z === -1.6);
    expect(row).toHaveLength(4);
    expect(things('proc.drumTable').filter((t) => t.z === -1.6)).toHaveLength(3);
    expect(things('proc.barTable')).toHaveLength(1);
    expect(things('proc.gazeboPost')).toHaveLength(4);
  });

  test('has a garden wall with a higher blue stretch south of the pool, walkable round both ends', () => {
    const [blue] = things('proc.blueWall');
    expect(blue!.h).toBeGreaterThan(things('proc.gardenWall')[0]!.h);
    expect(blue!.z).toBeGreaterThan(8);
    const can = reachable(gateSpot().pos);
    for (const [x, z] of [[14, 7.5], [10, 9], [23, 9], [26, 16], [22.5, -0.9]] as const) expect([x, z, can(x, z)]).toEqual([x, z, true]);
  });
});

describe('the open gym', () => {
  test('is open toward the pool east of the hanging cloth: a player walks in from the lawn', () => {
    const world = createWorld(RAPIER, { courseId: 'villa', vehicleId: 'lodgy', story: true });
    worlds.push(world);
    world.addPlayer('p1');
    world.teleportPlayer('p1', vec3(26.4, 0.02, 7));
    world.step(new Map());
    for (let i = 0; i < 2.5 / TICK_DT; i++) world.step(new Map([['p1', { ...NEUTRAL_INPUT, seq: 0, moveY: 1, yaw: Math.PI }]]));
    expect(world.snapshot().players[0]!.pos.z).toBeGreaterThan(13);
  });

  test('can be walked to every corner that holds no machine', () => {
    const can = reachable(gateSpot().pos);
    for (const [x, z] of [[20, 11], [30, 11], [32.5, 11], [32.5, 20], [26, 16], [20, 18]] as const) expect([x, z, can(x, z)]).toEqual([x, z, true]);
  });

  test('has its ice bath in the blue corner, with the mosaic return wall', () => {
    const things = (key: string) => VILLA_SOLIDS.filter((s) => s.key === key);
    expect(things('proc.plunge')[0]!.z).toBeLessThan(VILLA_GYM_RECT.z0);
    expect(things('proc.blueReturn')).toHaveLength(1);
    expect(things('proc.gazeboTable')).toHaveLength(1);
    expect(things('proc.wickerChair')).toHaveLength(4);
  });
});

describe('the inside of the photos', () => {
  const things = (key: string) => VILLA_SOLIDS.filter((s) => s.key === key);

  const cuts = (along: 'x' | 'z', at: number, from: number, to: number) =>
    VILLA_WALLS.some((b) => (along === 'x' ? Math.abs(b.center.z - at) < 0.01 && b.center.x + b.halfExtents.x > from && b.center.x - b.halfExtents.x < to : Math.abs(b.center.x - at) < 0.01 && b.center.z + b.halfExtents.z > from && b.center.z - b.halfExtents.z < to));

  test('makes the living room and open kitchen one room 9 m wide, the size of the photos', () => {
    expect(cuts('z', -13, -17, -3)).toBe(true);
    expect(cuts('x', -18, -12, -5)).toBe(true);
    for (const z of [-11, -13, -15]) expect(cuts('x', z, -12, -5), `${z}`).toBe(false);
  });

  test('has a sofa about 5 by 4 m, a low table inside its U and a couch spot in front of each of six seats', () => {
    const sofa = things('proc.sofa');
    expect(sofa).toHaveLength(4);
    const span = (lo: (s: (typeof sofa)[number]) => number, hi: (s: (typeof sofa)[number]) => number) => Math.max(...sofa.map(hi)) - Math.min(...sofa.map(lo));
    expect(span((s) => s.x - s.w / 2, (s) => s.x + s.w / 2)).toBeCloseTo(5, 1);
    expect(span((s) => s.z - s.d / 2, (s) => s.z + s.d / 2)).toBeGreaterThan(4);
    expect(span((s) => s.z - s.d / 2, (s) => s.z + s.d / 2)).toBeLessThan(5);
    expect(things('proc.coffeeTable')).toHaveLength(1);
    const [table] = things('proc.coffeeTable');
    for (const spot of villa.spots!.filter((s) => s.kind === 'couch')) {
      expect(Math.min(...sofa.map((s) => gapTo(solidBox(s), spot.pos.x, spot.pos.z))), spot.id).toBeLessThanOrEqual(0.6);
      expect(Math.hypot(spot.pos.x - table!.x, spot.pos.z - table!.z), spot.id).toBeLessThan(2);
    }
  });

  test('stands the dining table right behind the sofa and the island just behind that', () => {
    const back = Math.min(...things('proc.sofa').map((s) => s.z - s.d / 2));
    const [dining] = things('proc.diningTable');
    const [island] = things('proc.island');
    expect(back - (dining!.z + dining!.d / 2)).toBeLessThan(1.5);
    expect(dining!.z - island!.z).toBeLessThan(3.5);
    expect(island!.z).toBeLessThan(dining!.z);
  });

  test('can be walked through: the games room, the library, the breakfast room, the pantry and the store', () => {
    const can = reachable(gateSpot().pos);
    for (const [x, z] of [[-15, -8], [-18, -16], [-27, -5], [-29, -18], [-9, -21], [-11, -13], [-5, -12]] as const) expect([x, z, can(x, z)]).toEqual([x, z, true]);
    expect(things('proc.foosball')).toHaveLength(1);
    expect(things('villa.tvUnit')).toHaveLength(1);
    expect(things('proc.pouf').filter((s) => s.x < -13).length).toBeGreaterThanOrEqual(3);
  });

  test('has a long black dining table with eight chairs in the kitchen, and none of the old furniture', () => {
    expect(things('proc.diningTable')).toHaveLength(1);
    expect(things('proc.wingChair')).toHaveLength(8);
    for (const key of ['villa.couch', 'villa.cornerSofa', 'villa.longTable', 'villa.velvetChair', 'villa.tvUnit', 'villa.barStool', 'villa.dresser', 'proc.foosball', 'proc.bookcase']) expect(things(key).filter((s) => s.x > -13 && s.x < -4), key).toHaveLength(0);
  });

  test('stands two glass panels open at the sides of the terrace door, with at least 2.4 m between them', () => {
    const [left, right] = things('proc.slidingPanel').sort((a, b) => a.x - b.x);
    expect([left!.z, right!.z]).toEqual([-2, -2]);
    expect(left!.x - left!.w / 2).toBeCloseTo(-9.5, 2);
    expect(right!.x + right!.w / 2).toBeCloseTo(-5.5, 2);
    expect(right!.x - right!.w / 2 - (left!.x + left!.w / 2)).toBeGreaterThanOrEqual(2.4);
  });

  test('has a squat rack and an adjustable bench in the gym', () => {
    expect(things('proc.squatRack')).toHaveLength(1);
    expect(things('proc.flatBench')).toHaveLength(1);
  });
});

describe('the villa: nobody climbs out', () => {
  // From the top of something low, runs and jumps in every direction; returns the places above a man's height where the player comes to rest.
  const perchesFrom = (x: number, y: number, z: number) => {
    const world = createWorld(RAPIER, { courseId: 'villa', vehicleId: 'lodgy', story: true });
    worlds.push(world);
    world.addPlayer('p1');
    const perches: string[] = [];
    for (let d = 0; d < 24; d++) for (const [delay, run] of [[0, 20], [0, 45], [4, 30], [8, 45]] as const) {
      world.teleportPlayer('p1', vec3(x, y + 0.02, z));
      for (let i = 0; i < 4; i++) world.step(new Map());
      for (let i = 0; i < run; i++) world.step(new Map([['p1', { ...NEUTRAL_INPUT, moveY: 1, yaw: (d * Math.PI) / 12, jump: i >= delay && i < delay + 3 }]]));
      for (let i = 0; i < 50; i++) world.step(new Map());
      const p = world.snapshot().players[0]!.pos;
      if (p.y > 2.1) perches.push(`${d} ${delay} ${run}: ${p.x.toFixed(1)} ${p.y.toFixed(1)} ${p.z.toFixed(1)}`);
    }
    return perches;
  };

  test('not from the ice bath onto the garden wall and on over the roofs', () => {
    expect(perchesFrom(17.2, 0.95, 7.9)).toEqual([]);
  });
});

describe('Tuesday: the gym places and the pool', () => {
  const places = villa.spots!.filter((spot) => spot.kind === 'gym');

  test('has six places in the pavilion, each 0.8 across its radius and clear of every solid', () => {
    expect(places.map((spot) => spot.id)).toEqual(['gym-0', 'gym-1', 'gym-2', 'gym-3', 'gym-4', 'gym-5']);
    for (const place of places) {
      expect(place.radius).toBe(0.8);
      expect(place.pos.x - 0.8).toBeGreaterThan(VILLA_GYM_RECT.x0);
      expect(place.pos.x + 0.8).toBeLessThan(VILLA_GYM_RECT.x1);
      expect(place.pos.z - 0.8).toBeGreaterThan(VILLA_GYM_RECT.z0);
      expect(place.pos.z + 0.8).toBeLessThan(VILLA_GYM_RECT.z1);
      for (const solid of VILLA_SOLIDS) {
        const gap = Math.hypot(Math.max(0, Math.abs(place.pos.x - solid.x) - solid.w / 2), Math.max(0, Math.abs(place.pos.z - solid.z) - solid.d / 2));
        expect(gap, `${place.id} ${solid.key} at ${solid.x} ${solid.z}`).toBeGreaterThanOrEqual(0.8);
      }
      for (const other of places) if (other !== place) expect(Math.hypot(other.pos.x - place.pos.x, other.pos.z - place.pos.z)).toBeGreaterThan(1.6);
    }
  });

  test('has a pool spot in the water', () => {
    const pool = villa.spots!.find((spot) => spot.kind === 'pool')!;
    expect(pool.pos.y).toBe(-1);
    expect(inWater(pool.pos)).toBe(true);
  });
});
