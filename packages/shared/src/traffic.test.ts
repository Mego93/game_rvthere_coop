import RAPIER from '@dimforge/rapier3d-compat';
import { afterEach, beforeAll, describe, expect, test } from 'vitest';
import { GRAVITY, MAX_MESSAGE_BYTES, TICK_DT } from './constants';
import { quarter } from './courses/quarter';
import { GROUP_ANIMAL, GROUP_TRAFFIC, GROUP_WORLD, groups } from './groups';
import { vec3, type Vec3 } from './math';
import { buildStatics } from './statics';
import {
  TRAFFIC_HALF, createTraffic, createTrafficFeed, type Traffic, type TrafficInput, type TrafficLane, type TrafficSnapshot,
} from './traffic';

declare const console: { info(...args: unknown[]): void };

const spaces: InstanceType<typeof RAPIER.World>[] = [];
beforeAll(async () => {
  await RAPIER.init();
});
afterEach(() => {
  for (const space of spaces.splice(0)) space.free();
});

// A flat road at y = 0, long enough for every lane here.
const flat = () => {
  const space = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
  space.timestep = TICK_DT;
  space.createCollider(RAPIER.ColliderDesc.cuboid(1000, 0.5, 1000).setTranslation(0, -0.5, 0).setCollisionGroups(groups(0x0004, GROUP_WORLD)));
  space.step();
  spaces.push(space);
  return space;
};

// Northward up x = 0 for 400 m, then a wide way back.
const loop = (kind: TrafficLane['kind'] = 'car', speed = 10, id = 'a'): TrafficLane => ({ id, kind, speed, closed: true, points: [[0, 0], [0, -400], [200, -400], [200, 0]], yields: [] });

const NOBODY: TrafficInput = { vehicle: null, friends: [] };
const friend = (id: string, x: number, z: number, yaw = 0, onFoot = true) => ({ id, pos: vec3(x, 0, z), yaw, onFoot });
const lodgyAt = (x: number, z: number, vz = 0) => ({ pos: vec3(x, 1, z), rot: { x: 0, y: 0, z: 0, w: 1 }, linvel: vec3(0, 0, vz), half: vec3(0.88, 0.55, 2.25) });

function run(space: InstanceType<typeof RAPIER.World>, traffic: Traffic, seconds: number, input: TrafficInput | (() => TrafficInput) = NOBODY) {
  const honks: { t: number; pos: Vec3 }[] = [];
  const hits: ReturnType<Traffic['step']>['hits'] = [];
  for (let i = 0; i < Math.round(seconds / TICK_DT); i++) {
    const out = traffic.step(typeof input === 'function' ? input() : input);
    space.step();
    honks.push(...out.honks.map((pos) => ({ t: i * TICK_DT, pos })));
    hits.push(...out.hits);
  }
  return { honks, hits };
}
const one = (traffic: Traffic, id = 't0') => traffic.debug().find((v) => v.id === id)!;

describe('the vehicles (rule 7)', () => {
  test('there are 24: 14 cars, 7 scooters and 3 carriages at their speeds, kinematic, in the animals group', () => {
    const space = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
    spaces.push(space);
    buildStatics(RAPIER, space, quarter);
    space.step();
    const traffic = createTraffic(RAPIER, space, quarter.quarter!.lanes, 7);
    const all = traffic.snapshot();
    expect(all).toHaveLength(24);
    expect(new Set(all.map((v) => v.id)).size).toBe(24);
    const count = (kind: string) => all.filter((v) => v.kind === kind).length;
    expect([count('car'), count('scooter'), count('carriage')]).toEqual([14, 7, 3]);
    for (const lane of quarter.quarter!.lanes) {
      if (lane.kind === 'car') expect(lane.speed >= 8 && lane.speed <= 11, lane.id).toBe(true);
      else if (lane.kind === 'scooter') expect(lane.speed > 0 && lane.speed <= 8, lane.id).toBe(true);
      else expect(lane.speed, lane.id).toBe(2.8);
    }
    let bodies = 0;
    space.forEachCollider((collider) => {
      if (collider.parent() === null) return;
      bodies += 1;
      expect(collider.parent()!.isKinematic()).toBe(true);
      expect(collider.collisionGroups() >>> 16).toBe(GROUP_ANIMAL | GROUP_TRAFFIC);
    });
    expect(bodies).toBe(24);
  });

  test('they follow their lane, on the ground, facing along it, and the same seed gives the same traffic', () => {
    const make = () => {
      const space = flat();
      const traffic = createTraffic(RAPIER, space, [loop()], 3, [{ lane: 'a', s: 100 }]);
      run(space, traffic, 5);
      return traffic;
    };
    const traffic = make();
    const [v] = traffic.snapshot();
    expect(v!.x).toBeCloseTo(0, 2);
    expect(v!.z).toBeLessThan(-125);
    expect(v!.y).toBeCloseTo(TRAFFIC_HALF.car.y, 1);
    expect(v!.yaw).toBeCloseTo(0, 2);
    expect(v!.speed).toBeCloseTo(10, 1);
    expect(make().snapshot()).toEqual(traffic.snapshot());
  });
});

describe('gaps, braking and horns (rule 8)', () => {
  const settle = (input: TrafficInput) => {
    const space = flat();
    const traffic = createTraffic(RAPIER, space, [loop()], 1, [{ lane: 'a', s: 20 }]);
    let closest = Infinity;
    const out = run(space, traffic, 14, () => {
      closest = Math.min(closest, -one(traffic).z);
      return input;
    });
    return { traffic, ...out };
  };

  test('it stops 2 m short of the Lodgy, honking after 2 s and then at most every 4 s', () => {
    const { traffic, honks } = settle({ vehicle: lodgyAt(0, -60), friends: [] });
    const front = -one(traffic).z + TRAFFIC_HALF.car.z;
    const gap = 60 - 2.25 - front;
    expect(one(traffic).speed).toBeLessThan(0.05);
    expect(gap).toBeGreaterThanOrEqual(1.5);
    expect(gap).toBeLessThanOrEqual(3);
    expect(honks.length).toBeGreaterThanOrEqual(2);
    // It arrives after about 5 s; the first horn is 2 s later.
    expect(honks[0]!.t).toBeGreaterThan(6);
    for (let i = 1; i < honks.length; i++) expect(honks[i]!.t - honks[i - 1]!.t).toBeGreaterThanOrEqual(4 - 1e-6);
    expect(traffic.snapshot()[0]!.hit).toBeUndefined();
  });

  test('it stops 2 m short of a person on foot, and nobody is hit', () => {
    const { traffic, hits } = settle({ vehicle: null, friends: [friend('p1', 0, -60)] });
    const gap = 60 - 0.4 - (-one(traffic).z + TRAFFIC_HALF.car.z);
    expect(one(traffic).speed).toBeLessThan(0.05);
    expect(gap).toBeGreaterThanOrEqual(1.5);
    expect(gap).toBeLessThanOrEqual(3);
    expect(hits).toEqual([]);
  });

  test('a person beside the lane does not stop it', () => {
    const { traffic } = settle({ vehicle: null, friends: [friend('p1', 3, -60)] });
    expect(one(traffic).speed).toBeCloseTo(10, 1);
  });

  test('behind a slower one it keeps 2 m and 1.2 s', () => {
    const space = flat();
    const traffic = createTraffic(RAPIER, space, [loop('car', 10, 'a'), loop('carriage', 2.8, 'slow')], 1, [{ lane: 'a', s: 20 }, { lane: 'slow', s: 45 }]);
    run(space, traffic, 25);
    const [car, carriage] = traffic.debug();
    const gap = carriage!.s - car!.s - TRAFFIC_HALF.car.z - TRAFFIC_HALF.carriage.z;
    expect(car!.speed).toBeCloseTo(2.8, 1);
    expect(gap).toBeGreaterThan(2 + 1.2 * 2.8 - 1);
    expect(gap).toBeLessThan(2 + 1.2 * 2.8 + 1);
  });
});

const quarterY = 4.4;

// A ring of radius 9 at the origin, one lane going round it for ever and one entering from the south and leaving north.
function crossroads(): TrafficLane[] {
  const ring: [number, number][] = Array.from({ length: 24 }, (_, i) => [9 * Math.cos((-i * Math.PI) / 12), 9 * Math.sin((-i * Math.PI) / 12)]);
  const step = Math.hypot(ring[1]![0] - ring[0]![0], ring[1]![1] - ring[0]![1]);
  // The south arm is at index 18; the entry crosses the ring there.
  const through: [number, number][] = [[0, 80], ring[18]!, ring[19]!, ring[20]!, ring[21]!, ring[22]!, ring[23]!, ring[0]!, ring[1]!, ring[2]!, ring[3]!, ring[4]!, ring[5]!, ring[6]!, [0, -80], [60, -80], [60, 80]];
  return [
    { id: 'ring', kind: 'car', speed: 8, closed: true, points: ring, yields: [] },
    { id: 'in', kind: 'scooter', speed: 8, closed: true, points: through, yields: [{ at: 71 - 3.5, to: ['ring'], from: 18 * step - 14, until: 18 * step + 4 }] },
  ];
}

describe('roundabouts (rule 9)', () => {
  test('the one inside goes first', () => {
    const space = flat();
    const lanes = crossroads();
    const step = 24 * 2 * 9 * Math.sin(Math.PI / 24);
    // The ring's car is 11 m short of the entry; the scooter is at its line.
    const traffic = createTraffic(RAPIER, space, lanes, 1, [{ lane: 'ring', s: (18 / 24) * step - 6 }, { lane: 'in', s: 71 - 3.5 - TRAFFIC_HALF.scooter.z - 1 }]);
    run(space, traffic, 0.5);
    expect(one(traffic, 't1').yielding).toBeGreaterThan(0);
    expect(one(traffic, 't0').speed).toBeGreaterThan(0);
    run(space, traffic, 5.5);
    expect(one(traffic, 't1').s).toBeGreaterThan(69);
  });

  test('a waiting one gets a gap within 10 s of a stream that never ends', () => {
    const space = flat();
    const lanes = crossroads();
    const around = 24 * 2 * 9 * Math.sin(Math.PI / 24);
    const stream = [0, 1, 2, 3].map((k) => ({ lane: 'ring', s: (k * around) / 4 }));
    const traffic = createTraffic(RAPIER, space, lanes, 1, [...stream, { lane: 'in', s: 71 - 12 }]);
    let longest = 0;
    let entered = 0;
    let last = 0;
    run(space, traffic, 240, () => {
      const me = one(traffic, 't4');
      longest = Math.max(longest, me.yielding);
      if (last < 72 && me.s >= 72) entered += 1;
      last = me.s;
      return NOBODY;
    });
    console.info(`longest wait at the line: ${longest.toFixed(1)} s, entered ${entered} times`);
    expect(entered).toBeGreaterThanOrEqual(3);
    expect(longest).toBeLessThanOrEqual(10);
  });

  test('ten minutes of the quarter with the Lodgy across a roundabout exit for one of them: no deadlock', () => {
    const space = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
    space.timestep = TICK_DT;
    spaces.push(space);
    buildStatics(RAPIER, space, quarter);
    space.step();
    const traffic = createTraffic(RAPIER, space, quarter.quarter!.lanes, 11);
    // Across the way out of the western roundabout toward the other one.
    const block = { pos: vec3(-183, quarterY, -117.75), rot: { x: 0, y: Math.SQRT1_2, z: 0, w: Math.SQRT1_2 }, linvel: vec3(0, 0, 0), half: vec3(0.88, 0.55, 2.25) };
    const travelled = new Map<string, number>();
    const stood = new Map<string, number>();
    let longestStand = 0;
    let longestYield = 0;
    let t = 0;
    let before = traffic.debug();
    let queued = 0;
    let overlapping = 0;
    const kinds = new Map(traffic.snapshot().map((v) => [v.id, v.kind]));
    const boxes = () => traffic.snapshot().map((v) => ({ v, shape: new RAPIER.Cuboid(TRAFFIC_HALF[v.kind].x - 0.1, TRAFFIC_HALF[v.kind].y, TRAFFIC_HALF[v.kind].z - 0.1), rot: { x: 0, y: Math.sin(v.yaw / 2), z: 0, w: Math.cos(v.yaw / 2) } }));
    let ticks = 0;
    run(space, traffic, 600, () => {
      // Once a second: how many pairs are inside one another.
      if (ticks++ % 60 === 0) {
        const all = boxes();
        for (let i = 0; i < all.length; i++) {
          for (let j = i + 1; j < all.length; j++) {
            const [a, b] = [all[i]!, all[j]!];
            if (a.shape.intersectsShape(a.v, a.rot, b.shape, b.v, b.rot)) overlapping += 1;
          }
        }
      }
      t += TICK_DT;
      const now = traffic.debug();
      for (const [i, v] of now.entries()) {
        // Not counted while the Lodgy blocks, nor in the half minute after.
        const counted = t < 200 || t > 290;
        stood.set(v.id, counted && v.speed < 0.1 ? (stood.get(v.id) ?? 0) + TICK_DT : 0);
        longestStand = Math.max(longestStand, stood.get(v.id)!);
        longestYield = Math.max(longestYield, v.yielding);
        if (t > 540) travelled.set(v.id, (travelled.get(v.id) ?? 0) + Math.min(1, Math.hypot(v.x - before[i]!.x, v.z - before[i]!.z)));
      }
      before = now;
      if (t >= 200 && t < 260) queued = Math.max(queued, ...now.map((v) => (v.speed < 0.1 && kinds.get(v.id) && Math.hypot(v.x + 183, v.z + 117.75) < 12 ? v.stopped : 0)));
      return t >= 200 && t < 260 ? { vehicle: block, friends: [friend('p1', -183, -117.75, 0, false)] } : NOBODY;
    });
    const slowest = Math.min(...travelled.values());
    console.info(`10 min of traffic: longest stand ${longestStand.toFixed(1)} s, longest wait at a line ${longestYield.toFixed(1)} s, least driven in the last minute ${slowest.toFixed(0)} m, ${overlapping} overlapping pairs seen, stood at the car for ${queued.toFixed(0)} s`);
    expect(queued).toBeGreaterThan(5);
    expect(overlapping).toBeLessThan(6);
    expect(slowest).toBeGreaterThan(40);
    expect(longestStand).toBeLessThan(30);
    expect(longestYield).toBeLessThanOrEqual(10);
  }, 120_000);
});

describe('taking a blocked one away (rule 10)', () => {
  const blocked = (friends: TrafficInput['friends']) => {
    const space = flat();
    const traffic = createTraffic(RAPIER, space, [loop()], 5, [{ lane: 'a', s: 180 }]);
    run(space, traffic, 30, { vehicle: lodgyAt(0, -200), friends });
    return traffic;
  };
  const gone = (traffic: Traffic) => Math.hypot(one(traffic).x, one(traffic).z + 194) > 20;

  test('after 20 s with nobody near or looking it comes back out of sight', () => {
    const friends = [friend('p1', 0, -130, Math.PI)];
    const traffic = blocked(friends);
    expect(gone(traffic)).toBe(true);
    const v = one(traffic);
    const distance = Math.hypot(v.x - 0, v.z + 130);
    expect(distance).toBeGreaterThan(60);
    // Facing south from z = -130: if it is ahead, it is past 120 m.
    if (v.z > -130 && Math.abs(v.x) < 1.7 * (v.z + 130)) expect(distance).toBeGreaterThan(120);
  });

  test('it stays while a friend is within 60 m', () => expect(gone(blocked([friend('p1', 0, -150, Math.PI)]))).toBe(false));
  test('it stays while a friend 100 m off faces it', () => expect(gone(blocked([friend('p1', 0, -94, 0)]))).toBe(false));
  test('it goes when that friend looks the other way', () => expect(gone(blocked([friend('p1', 0, -94, Math.PI)]))).toBe(true));
  test('it does not go before 20 s', () => {
    const space = flat();
    const traffic = createTraffic(RAPIER, space, [loop()], 5, [{ lane: 'a', s: 180 }]);
    run(space, traffic, 20, { vehicle: lodgyAt(0, -200), friends: [] });
    expect(gone(traffic)).toBe(false);
  });
});

describe('the car put somewhere else', () => {
  test('nothing is left inside it where it lands', () => {
    const space = flat();
    const traffic = createTraffic(RAPIER, space, [loop()], 1, Array.from({ length: 30 }, (_, i) => ({ lane: 'a', s: 100 + i * 9 })));
    traffic.step({ vehicle: lodgyAt(200, -100), friends: [] });
    traffic.step({ vehicle: lodgyAt(0, -200), friends: [] });
    for (const v of traffic.debug()) expect(Math.hypot(v.x, v.z + 200), v.id).toBeGreaterThan(8);
  });
});

describe('hits (rule 11)', () => {
  test('one the Lodgy hits stops 3 s with its horn, then goes on', () => {
    const space = flat();
    const traffic = createTraffic(RAPIER, space, [loop()], 1, [{ lane: 'a', s: 100 }]);
    run(space, traffic, 2);
    const z = one(traffic).z;
    // Rammed from behind.
    expect(traffic.struck(lodgyAt(0, z + 4.3, -18))).toHaveLength(1);
    run(space, traffic, 0.1, { vehicle: lodgyAt(0, z + 4.3), friends: [] });
    expect(traffic.snapshot()[0]!.hit).toBe(true);
    expect(traffic.snapshot()[0]!.honk).toBe(true);
    const at = one(traffic).z;
    run(space, traffic, 2.7);
    expect(one(traffic).z).toBeCloseTo(at, 3);
    expect(traffic.snapshot()[0]!.hit).toBe(true);
    run(space, traffic, 2);
    expect(one(traffic).z).toBeLessThan(at - 2);
    expect(traffic.snapshot()[0]!.hit).toBeUndefined();
  });

  test('a friend who steps in front at speed is reported hit, once; one brushing a standing car is not', () => {
    const space = flat();
    const traffic = createTraffic(RAPIER, space, [loop()], 1, [{ lane: 'a', s: 100 }]);
    run(space, traffic, 2);
    const z = one(traffic).z;
    const { hits } = run(space, traffic, 0.5, { vehicle: null, friends: [friend('p1', 0, z - 3)] });
    expect(hits.map((h) => h.playerId)).toEqual(['p1']);
    expect(hits[0]!.speed).toBeGreaterThan(2);
    expect(hits[0]!.vz).toBeLessThan(0);
    run(space, traffic, 6, { vehicle: lodgyAt(0, one(traffic).z - 12), friends: [] });
    const side = one(traffic);
    expect(run(space, traffic, 0.5, { vehicle: null, friends: [friend('p2', 1.1, side.z)] }).hits).toEqual([]);
  });
});

describe('what each player is told (rule 13)', () => {
  const car = (id: string, x: number, z: number, more: Partial<TrafficSnapshot> = {}): TrafficSnapshot => ({ id, kind: 'car', x, y: 1, z, yaw: 0, speed: 10, ...more });

  test('within 150 m every time, farther off twice a second, and all of them in a full snapshot', () => {
    const feed = createTrafficFeed();
    const friends = [{ x: 0, z: 0 }];
    let t = 0;
    const next = (full = false) => {
      t += 1;
      return feed.next([car('near', 0, -149 + t * 0.01), car('far', 0, -151 - t)], friends, full).map((v) => v.id);
    };
    expect(next(true)).toEqual(['near', 'far']);
    const told = Array.from({ length: 40 }, () => next());
    expect(told.every((ids) => ids.includes('near'))).toBe(true);
    // Snapshots are sent 20 times a second.
    expect(told.filter((ids) => ids.includes('far'))).toHaveLength(4);
    expect(next(true)).toContain('far');
  });

  test('a horn or a hit is told at once, however far', () => {
    const feed = createTrafficFeed();
    feed.next([car('far', 0, -400)], [{ x: 0, z: 0 }], true);
    expect(feed.next([car('far', 0, -400, { honk: true })], [{ x: 0, z: 0 }], false)).toHaveLength(1);
    expect(feed.next([car('far', 0, -400)], [{ x: 0, z: 0 }], false)).toHaveLength(1);
    expect(feed.next([car('far', 0, -400)], [{ x: 0, z: 0 }], false).length).toBeLessThanOrEqual(1);
  });

  test('24 vehicles take no more than the message limit', () => {
    const space = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
    space.timestep = TICK_DT;
    spaces.push(space);
    buildStatics(RAPIER, space, quarter);
    space.step();
    const traffic = createTraffic(RAPIER, space, quarter.quarter!.lanes, 7);
    run(space, traffic, 20);
    const size = JSON.stringify(traffic.snapshot()).length;
    console.info(`traffic: ${size} bytes for all 24`);
    expect(size).toBeLessThan(MAX_MESSAGE_BYTES);
  });
});
