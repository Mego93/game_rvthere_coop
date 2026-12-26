import RAPIER from '@dimforge/rapier3d-compat';
import { afterEach, beforeAll, describe, expect, test } from 'vitest';
import { createBalloonBodies } from './balloonBodies';
import { GRAVITY, PLAYER_CONTROLLER_OFFSET, PLAYER_RADIUS, PLAYER_SPRINT_SPEED, TICK_DT, TICK_RATE } from './constants';
import { FLIGHT_STOPS, PILOT, gapBetween, landingSpot, levelY, placeAt, placeOf, touristSpots, type FlightPlace, type FlightStop } from './courses/balloonLayout';
import { GROUP_PLAYER, GROUP_WORLD, groups } from './groups';
import { vec3, type Vec3 } from './math';
import { BASKET } from './story/flightConstants';
import { capsuleHalfSegment, createWalkController, stepWalk, type WalkState } from './walk';

beforeAll(async () => {
  await RAPIER.init();
});

const disposers: (() => void)[] = [];
afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
});

// The server steps its world every tick; a predictor never does.
function rig(stepped = true) {
  const physics = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
  physics.timestep = TICK_DT;
  disposers.push(() => physics.free());
  const bodies = createBalloonBodies(RAPIER, physics);
  const controller = createWalkController(RAPIER, physics);
  const collider = physics.createCollider(RAPIER.ColliderDesc.capsule(capsuleHalfSegment(false), PLAYER_RADIUS).setCollisionGroups(groups(GROUP_PLAYER, 0)));
  const env = { controller, collider, groups: groups(GROUP_WORLD, GROUP_WORLD), physics, standing: new RAPIER.Capsule(capsuleHalfSegment(false), PLAYER_RADIUS) };
  const state: WalkState = { pos: vec3(0, 0, 0), walk: { x: 0, z: 0 }, carry: { x: 0, z: 0 }, vy: 0, grounded: false, crouched: false, slideTicks: 0, slideCooldown: 0, slideAir: 0, slideDir: { x: 0, z: 0 }, launch: 0 };
  const put = (pos: Vec3, walk = { x: 0, z: 0 }) => {
    Object.assign(state, { pos: { ...pos, y: pos.y + PLAYER_CONTROLLER_OFFSET }, walk: { ...walk }, carry: { x: 0, z: 0 }, vy: 0, grounded: true, launch: 0 });
  };
  // `dir` is the way the stick is held, in world axes.
  const tick = (dir: { x: number; z: number } | null = null, jump = false) => {
    if (stepped) physics.step();
    stepWalk(env, state, {
      jumpPressed: jump,
      crouchPressed: false,
      crouch: false,
      jumpHeld: jump,
      sprint: dir !== null,
      carrying: false,
      holdsProp: false,
      moveX: 0,
      moveY: dir ? 1 : 0,
      yaw: dir ? Math.atan2(-dir.x, -dir.z) : 0,
      speedScale: 1,
    });
  };
  return { physics, bodies, state, put, tick };
}

const unit = (x: number, z: number) => ({ x: x / Math.hypot(x, z), z: z / Math.hypot(x, z) });
const centre = (p: FlightPlace | '@') => (p === '@' ? { x: 0, z: 0 } : { x: p.x, z: p.z });
const heightOf = (p: FlightPlace | '@', basket: number) => (p === '@' ? basket : levelY(p.level));
const inside = (p: FlightPlace | '@', x: number, z: number) => {
  if (p === '@') return Math.abs(x) <= BASKET.halfX && Math.abs(z) <= BASKET.halfZ;
  if (p.kind === 'low') return Math.hypot(x - p.x, z - p.z) <= 2;
  const lx = (x - p.x) * Math.cos(p.yaw) - (z - p.z) * Math.sin(p.yaw);
  const lz = (x - p.x) * Math.sin(p.yaw) + (z - p.z) * Math.cos(p.yaw);
  return Math.abs(lx) <= 1.25 && Math.abs(lz) <= 1.25;
};
const edgeFrom = (p: FlightPlace | '@', dir: { x: number; z: number }) => {
  const c = centre(p);
  let d = 0;
  while (inside(p, c.x + dir.x * (d + 0.01), c.z + dir.z * (d + 0.01))) d += 0.01;
  return d;
};

// The line from one place to another, moved aside where a tourist would stand in the way of the start.
function takeoff(a: FlightPlace | '@', b: FlightPlace | '@', back: number) {
  const ca = centre(a);
  const cb = centre(b);
  const straight = unit(cb.x - ca.x, cb.z - ca.z);
  for (const aside of [0, 0.9, -0.9]) {
    const shift = { x: -straight.z * aside, z: straight.x * aside };
    const d = edgeFrom(a, straight) - back;
    const from = { x: ca.x + shift.x + straight.x * d, z: ca.z + shift.z + straight.z * d };
    const blocked = a !== '@' && touristSpots(a).some((t) => Math.hypot(t.x - from.x, t.z - from.z) < 0.22 + PLAYER_RADIUS + 0.02);
    if (!blocked && inside(a, from.x, from.z)) return { from, dir: unit(cb.x + shift.x - from.x, cb.z + shift.z - from.z) };
  }
  throw new Error('no room to take off');
}

type Rig = ReturnType<typeof rig>;
// Runs and jumps, holding the stick until past the near edge; returns where he stands.
function leap(r: Rig, stop: FlightStop, basket: number, a: FlightPlace | '@', b: FlightPlace | '@', back: number, each?: (held: boolean) => void) {
  const { from, dir } = takeoff(a, b, back);
  r.put(vec3(from.x, heightOf(a, basket), from.z), { x: dir.x * PLAYER_SPRINT_SPEED, z: dir.z * PLAYER_SPRINT_SPEED });
  let held = true;
  r.tick(dir, true);
  for (let i = 0; i < 4 * TICK_RATE && !r.state.grounded && r.state.pos.y > -20; i++) {
    held &&= !inside(b, r.state.pos.x, r.state.pos.z);
    each?.(held);
    r.tick(held ? dir : null);
  }
  for (let i = 0; i < TICK_RATE; i++) r.tick();
  return placeAt(stop, basket, r.state.pos);
}

describe('jumping between balloons', () => {
  test.each([0, 1, 2, 3])('8: stop %i: every jump is made, both ways where level, early and from the edge', (s) => {
    const stop = FLIGHT_STOPS[s]!;
    const r = rig();
    r.bodies.setStop(stop);
    r.bodies.setGates(false);
    const failed: string[] = [];
    for (const [fromId, toId] of stop.jumps) {
      const a = fromId === '@' ? '@' : placeOf(stop, fromId);
      const b = toId === '@' ? '@' : placeOf(stop, toId);
      const levels = a === '@' || b === '@' ? Array.from({ length: stop.levels }, (_, l) => l).filter((l) => (a === '@' ? l >= (b as FlightPlace).level : l <= (a as FlightPlace).level)) : [0];
      for (const level of levels) {
        const basket = levelY(level);
        r.bodies.setBasket(basket);
        r.bodies.setGates(false);
        const ways: [FlightPlace | '@', FlightPlace | '@'][] = [[a, b]];
        if (heightOf(a, basket) === heightOf(b, basket)) ways.push([b, a]);
        for (const [x, y] of ways) {
          for (const back of [1, 0.05]) {
            const want = y === '@' ? '@' : y.id;
            const got = leap(r, stop, basket, x, y, back);
            if (got !== want) failed.push(`${x === '@' ? '@' : x.id}>${want} basket ${level} back ${back}: ${got} (${r.state.pos.x.toFixed(2)}, ${r.state.pos.y.toFixed(2)}, ${r.state.pos.z.toFixed(2)}) gap ${gapBetween(x, y).toFixed(2)}`);
          }
        }
      }
    }
    expect(failed).toEqual([]);
  });

  test('11: landingSpot agrees with a held jump within 0.4 m, follows a braked one and is null for a miss', () => {
    const stop = FLIGHT_STOPS[0]!;
    const r = rig();
    r.bodies.setStop(stop);
    r.bodies.setGates(false);
    const ask = () => landingSpot(stop, 0, r.state.pos, vec3(r.state.walk.x, r.state.vy, r.state.walk.z));
    const air = (dir: { x: number; z: number } | null, brakeAfter = Infinity) => {
      r.tick(dir, true);
      const asked: ReturnType<typeof ask>[] = [];
      let n = 0;
      while (!r.state.grounded && r.state.pos.y > -20) {
        asked.push(ask());
        r.tick(n++ < brakeAfter ? dir : null);
      }
      return asked;
    };

    r.put(vec3(0.5, 0, 0), { x: PLAYER_SPRINT_SPEED, z: 0 });
    const out = { x: 1, z: 0 };
    r.tick(out, true);
    const first = ask()!;
    while (!r.state.grounded && r.state.pos.y > -20) r.tick(out);
    expect(first.place).toBe('a');
    expect(Math.hypot(first.pos.x - r.state.pos.x, first.pos.z - r.state.pos.z)).toBeLessThan(0.4);

    r.put(vec3(1, 0, 0), { x: PLAYER_SPRINT_SPEED, z: 0 });
    const braked = air(out, 35);
    const last = braked[braked.length - 1]!;
    expect(last.place).toBe('a');
    expect(Math.hypot(last.pos.x - r.state.pos.x, last.pos.z - r.state.pos.z)).toBeLessThan(0.4);

    r.put(vec3(0, 0, 1), { x: 0, z: PLAYER_SPRINT_SPEED });
    // Off to the side there is nothing to land on at stop 1.
    expect(air({ x: 0, z: 1 }).every((spot) => spot === null)).toBe(true);
  });
});

describe('the basket', () => {
  test.each([true, false])('9: a friend stays on its floor through a move up and down (stepped %s)', (stepped) => {
    const r = rig(stepped);
    r.bodies.setStop(FLIGHT_STOPS[2]!);
    r.put(vec3(0, 0, 0));
    let y = 0;
    let most = 0;
    let riding = 0;
    for (const to of [5, 2.5]) {
      const from = y;
      for (let i = 1; i <= 3 * TICK_RATE; i++) {
        y = from + ((to - from) * i) / (3 * TICK_RATE);
        const moved = r.bodies.setBasket(y);
        r.state.pos.y += moved;
        riding += moved;
        r.tick();
        // A predictor does not predict while the basket moves; only the end has to be right.
        if (stepped) most = Math.max(most, Math.abs(r.state.pos.y - y));
      }
      // The call that finds the basket at rest makes a world that is never stepped see it.
      expect(r.bodies.setBasket(y)).toBe(0);
      if (!stepped) r.put(vec3(0, y, 0));
      for (let i = 0; i < TICK_RATE; i++) r.tick();
      expect(Math.abs(r.state.pos.y - y)).toBeLessThan(0.05);
      expect(r.state.grounded).toBe(true);
    }
    expect(riding).toBeCloseTo(2.5);
    expect(most).toBeLessThan(0.05);
  });

  test('10: with the gates shut he cannot leave, walking or jumping', () => {
    const r = rig();
    r.bodies.setStop(FLIGHT_STOPS[0]!);
    r.bodies.setBasket(0);
    for (const dir of [{ x: 0, z: 1 }, { x: 0, z: -1 }, { x: 1, z: 0 }, { x: -1, z: 0 }, unit(1, -1), unit(-1, -1), unit(-1, 1)]) {
      r.put(vec3(0, 0, 0));
      for (let i = 0; i < 4 * TICK_RATE; i++) r.tick(dir, i % 50 === 20);
      expect(Math.abs(r.state.pos.x)).toBeLessThan(BASKET.halfX);
      expect(Math.abs(r.state.pos.z)).toBeLessThan(BASKET.halfZ);
      expect(r.state.pos.y).toBeGreaterThan(-0.1);
    }
  });

  test('gates open, the walls still hold a walker, and he leaves by an opening', () => {
    const r = rig();
    r.bodies.setStop(null);
    r.bodies.setGates(false);
    r.put(vec3(-1.1, 0, -1.4));
    for (let i = 0; i < TICK_RATE; i++) r.tick({ x: -1, z: 0 });
    expect(r.state.pos.x).toBeGreaterThan(-1.2);
    r.put(vec3(0, 0, 0));
    for (let i = 0; i < TICK_RATE; i++) r.tick({ x: -1, z: 0 });
    expect(r.state.pos.y).toBeLessThan(-1);
  });

  test('10: he slides off the shoulder of a top, and cannot stay', () => {
    const r = rig();
    const stop = FLIGHT_STOPS[0]!;
    r.bodies.setStop(stop);
    const a = placeOf(stop, 'a');
    r.put(vec3(a.x, -0.5, a.z + 2.5));
    r.state.grounded = false;
    let last = r.state.pos.y;
    for (let second = 0; second < 30 && r.state.pos.y > -3; second++) {
      for (let i = 0; i < TICK_RATE; i++) r.tick();
      expect(r.state.pos.y).toBeLessThan(last - 0.05);
      last = r.state.pos.y;
    }
    expect(r.state.pos.y).toBeLessThan(-3);
  });

  test('the pilot and the tourists are solid, too tall to get on top of', () => {
    const r = rig();
    const stop = FLIGHT_STOPS[0]!;
    r.bodies.setStop(stop);
    const d = placeOf(stop, 'd');
    for (const [who, radius, from, dir] of [
      [PILOT, 0.25, vec3(1.05, 0, 0), { x: 0, z: 1 }],
      [d, 0.22, vec3(d.x + 1.1, 0, d.z), { x: -1, z: 0 }],
    ] as const) {
      r.put(from);
      let nearest = Infinity;
      for (let i = 0; i < 2 * TICK_RATE; i++) {
        r.tick(i < TICK_RATE ? dir : null, i === 2);
        nearest = Math.min(nearest, Math.hypot(r.state.pos.x - who.x, r.state.pos.z - who.z));
      }
      expect(nearest).toBeGreaterThan(radius + PLAYER_RADIUS - 0.03);
      expect(nearest).toBeLessThan(radius + PLAYER_RADIUS + 0.15);
      expect(r.state.pos.y).toBeLessThan(0.05);
    }
  });

  test('an absent place is not solid, and changing stops leaves nothing behind', () => {
    const r = rig();
    const stop = FLIGHT_STOPS[0]!;
    const floor = () => r.physics.castRay(new RAPIER.Ray({ x: 6.5, y: 3, z: 0 }, { x: 0, y: -1, z: 0 }), 10, true);
    r.bodies.setStop(stop, ['a']);
    expect(floor()).toBeNull();
    r.bodies.setStop(stop);
    expect(floor()!.timeOfImpact).toBeCloseTo(3, 1);
    expect(r.bodies.handles().size).toBe(r.physics.colliders.len() - 1);
    r.bodies.setStop(null);
    expect(floor()).toBeNull();
    expect(r.bodies.handles().size).toBe(r.physics.colliders.len() - 1);
  });

  test('setLanded lays sand round the basket and opens the gates', () => {
    const r = rig();
    r.bodies.setStop(null);
    r.bodies.setBasket(0);
    r.bodies.setLanded(true);
    r.put(vec3(0, 0, 0));
    for (let i = 0; i < 3 * TICK_RATE; i++) r.tick({ x: -1, z: 0 });
    expect(r.state.pos.x).toBeLessThan(-10);
    expect(r.state.pos.y).toBeGreaterThan(-0.3);
    r.bodies.setLanded(false);
    for (let i = 0; i < TICK_RATE; i++) r.tick();
    expect(r.state.pos.y).toBeLessThan(-1);
  });

  test('dispose removes everything', () => {
    const r = rig();
    r.bodies.setStop(FLIGHT_STOPS[3]!);
    r.bodies.setLanded(true);
    r.bodies.dispose();
    expect(r.physics.colliders.len()).toBe(1);
    expect(r.physics.bodies.len()).toBe(0);
    expect(r.bodies.handles().size).toBe(0);
  });

  test('12: a stepped world and one never stepped give the same walk', () => {
    const run = (stepped: boolean) => {
      const r = rig(stepped);
      const stop = FLIGHT_STOPS[1]!;
      r.bodies.setStop(stop);
      r.bodies.setBasket(levelY(1));
      r.bodies.setGates(false);
      const path: Vec3[] = [];
      r.put(vec3(0, levelY(1), 0));
      for (let i = 0; i < 4 * TICK_RATE; i++) {
        r.tick(i < 100 ? { x: 1, z: 0 } : unit(1, -0.2), i === 25 || i === 120);
        path.push({ ...r.state.pos });
      }
      return path;
    };
    expect(run(false)).toEqual(run(true));
  });
});
