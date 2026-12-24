import RAPIER from '@dimforge/rapier3d-compat';
import { afterEach, beforeAll, describe, expect, test } from 'vitest';
import { GRAVITY, TICK_DT } from './constants';
import type { JamQueue } from './course';
import { jam } from './courses/jam';
import { jamFloor } from './courses/jamLayout';
import {
  JAM_CREEP_ROOM, JAM_CREEP_SPEED, JAM_CREEP_STEP, JAM_MOVE_UP, JAM_SIDE_OFFSET, JAM_STAND_MAX, JAM_STAND_MIN, createJamQueue, jamPose, type JamTraffic,
} from './jamQueue';
import { GROUP_ANIMAL, GROUP_TRAFFIC, GROUP_WORLD, groups } from './groups';
import { vec3 } from './math';
import type { TrafficInput } from './traffic';

const spaces: InstanceType<typeof RAPIER.World>[] = [];
beforeAll(async () => {
  await RAPIER.init();
});
afterEach(() => {
  for (const space of spaces.splice(0)) space.free();
});

// One queue of cars northward up x = 0, its front car's centre at z = 0.
const STRAIGHT: JamQueue = { blockage: 0, points: [[0, 100], [0, -100]], vehicles: [{ along: 100, side: 1, kind: 'car' }, { along: 93, side: -1, kind: 'scooter' }] };
const NOBODY: TrafficInput = { vehicle: null, friends: [] };
const friend = (x: number, z: number, onFoot = true) => ({ id: 'p1', pos: vec3(x, 0, z), yaw: 0, onFoot });
const lodgyAt = (x: number, z: number, vz = 0) => ({ pos: vec3(x, jamFloor(x, z) + 1, z), rot: { x: 0, y: 0, z: 0, w: 1 }, linvel: vec3(0, 0, vz), half: vec3(0.88, 0.55, 2.25) });

function make(queues: readonly JamQueue[] = [STRAIGHT], seed = 7) {
  const space = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
  space.timestep = TICK_DT;
  spaces.push(space);
  return { space, queue: createJamQueue(RAPIER, space, queues, seed) };
}

function run(queue: JamTraffic, seconds: number, input: TrafficInput = NOBODY, each?: () => void) {
  const out = { honks: 0, hits: 0 };
  for (let i = 0; i < Math.round(seconds / TICK_DT); i++) {
    const step = queue.step(input);
    out.honks += step.honks.length;
    out.hits += step.hits.length;
    each?.();
  }
  return out;
}
const front = (queue: JamTraffic) => queue.snapshot()[0]!.z;

describe('the queues of the jam (rule 10)', () => {
  test('are 24 vehicles, 9, 9 and 6, one carriage each, kinematic in the traffic group', () => {
    const { space, queue } = make(jam.jam!.queues);
    const all = queue.snapshot();
    expect(all).toHaveLength(24);
    expect(new Set(all.map((v) => v.id)).size).toBe(24);
    expect(jam.jam!.queues.map((q) => q.vehicles.length)).toEqual([9, 9, 6]);
    expect(jam.jam!.queues.map((q) => q.vehicles.filter((v) => v.kind === 'carriage').length)).toEqual([1, 1, 1]);
    let bodies = 0;
    space.forEachCollider((c) => {
      bodies += 1;
      expect(c.parent()!.isKinematic()).toBe(true);
      expect(c.collisionGroups()).toBe(groups(GROUP_ANIMAL | GROUP_TRAFFIC, GROUP_WORLD));
    });
    expect(bodies).toBe(24);
  });

  test('change sides every three vehicles', () => {
    for (const q of jam.jam!.queues) {
      q.vehicles.forEach((v, i) => expect(v.side, `vehicle ${i}`).toBe(q.vehicles[i - (i % 3)]!.side));
      q.vehicles.forEach((v, i) => i >= 3 && expect(v.side).toBe(-q.vehicles[i - 3]!.side));
    }
  });

  test('stand right or left of the middle of the way, by their side', () => {
    const [right, left] = make().queue.snapshot();
    expect([right!.x, left!.x]).toEqual([0.98, -0.98].map((x) => expect.closeTo(x, 1)));
    expect(right!.yaw).toBe(0);
    expect(jamPose(STRAIGHT, 0, 5).z).toBeCloseTo(-5, 6);
    expect(jamPose(STRAIGHT, 0, 0).x).toBeCloseTo(JAM_SIDE_OFFSET, 6);
  });
});

describe('creeping (rule 12)', () => {
  test('goes forward up to 3 m at 1.2 m/s, then stands 4 to 8 s, and no further than its room', () => {
    const { queue } = make();
    const moves: number[] = [];
    const stands: number[] = [];
    let last = front(queue);
    let [moved, stood] = [0, 0];
    let fastest = 0;
    run(queue, 90, NOBODY, () => {
      const speed = queue.snapshot()[0]!.speed;
      fastest = Math.max(fastest, speed);
      const step = last - front(queue);
      last = front(queue);
      if (speed > 0) {
        if (stood > 0) stands.push(stood);
        stood = 0;
        moved += step;
      } else {
        if (moved > 0) moves.push(moved);
        moved = 0;
        stood += TICK_DT;
      }
    });
    expect(fastest).toBeCloseTo(JAM_CREEP_SPEED, 2);
    for (const m of moves) expect(m).toBeLessThanOrEqual(JAM_CREEP_STEP + 0.05);
    for (const s of stands) {
      expect(s).toBeGreaterThanOrEqual(JAM_STAND_MIN - 0.1);
      expect(s).toBeLessThanOrEqual(JAM_STAND_MAX + 0.1);
    }
    expect(queue.debug()[0]!.advance).toBeCloseTo(JAM_CREEP_ROOM, 6);
    expect(front(queue)).toBeCloseTo(-JAM_CREEP_ROOM, 1);
  });

  test('the same seed gives the same queue, another seed another', () => {
    const trace = (seed: number) => {
      const { queue } = make(jam.jam!.queues, seed);
      const out: string[] = [];
      for (let i = 0; i < 20; i++) {
        run(queue, 1);
        out.push(JSON.stringify(queue.snapshot()));
      }
      return out;
    };
    expect(trace(3)).toEqual(trace(3));
    expect(trace(4)).not.toEqual(trace(3));
  });

  for (const [name, input] of [
    ['a friend on foot ahead of its front', { vehicle: null, friends: [friend(1, -3.5)] }],
    ['a friend beside it', { vehicle: null, friends: [friend(-0.9, 0)] }],
    ['the Lodgy beside it', { vehicle: lodgyAt(-2.2, 0), friends: [] }],
  ] as [string, TrafficInput][]) {
    test(`stops for ${name}, and honks`, () => {
      const { queue } = make();
      const { honks, hits } = run(queue, 30, input);
      expect(front(queue)).toBeCloseTo(0, 6);
      expect(honks).toBeGreaterThan(0);
      expect(hits).toBe(0);
    });
  }

  test('does not stop for a friend in the car, far off or behind it', () => {
    const { queue } = make();
    run(queue, 30, { vehicle: lodgyAt(1, 14), friends: [friend(-0.9, 0, false), friend(6, 0)] });
    expect(front(queue)).toBeLessThan(-1);
  });

  test('moves up 12 m when its blockage opens, once, and stands again', () => {
    const { queue } = make();
    queue.open(1);
    run(queue, 1);
    expect(queue.debug()[0]!.advance).toBe(0);
    queue.open(0);
    queue.open(0);
    run(queue, JAM_MOVE_UP / JAM_CREEP_SPEED + 0.5);
    expect(front(queue)).toBeCloseTo(-JAM_MOVE_UP, 1);
    run(queue, 60);
    expect(front(queue)).toBeCloseTo(-JAM_MOVE_UP, 1);
    expect(queue.snapshot()[0]!.speed).toBe(0);
  });
});

describe('a scratch (rule 13)', () => {
  test('a car run into sounds its horn once and stands, and nobody is hurt', () => {
    const { queue } = make();
    queue.step(NOBODY);
    const car = lodgyAt(1, 4, -5);
    expect(queue.struck(car)).toHaveLength(1);
    expect(queue.snapshot()[0]).toMatchObject({ honk: true, hit: true });
    expect(queue.struck(car)).toHaveLength(0);
    run(queue, 2.5);
    expect(queue.debug()[0]!.speed).toBe(0);
  });
});
