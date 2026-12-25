import RAPIER from '@dimforge/rapier3d-compat';
import { afterEach, beforeAll, describe, expect, test } from 'vitest';
import type { CharacterId } from '../../characters';
import { PLAYER_CROUCH_SPEED, PLAYER_WALK_SPEED, TICK_DT } from '../../constants';
import { BELT_SPEED, PUSHER_BACK } from './constants';
import { LANE_BOTTLES, LANE_OBSTACLES, LANE_PLATFORMS, PIT_DEPTH, floorAt } from './lane';
import { createLaneWorld, type LaneInput, type LaneWorld } from './laneWorld';
import type { RunEffect } from './run';

beforeAll(async () => {
  await RAPIER.init();
});

const worlds: LaneWorld[] = [];
afterEach(() => {
  for (const w of worlds.splice(0)) w.dispose();
});
const make = (present: CharacterId[] = ['huu', 'luiz'], seed = 1) => {
  const world = createLaneWorld(RAPIER, { seed, present });
  worlds.push(world);
  return world;
};
const go = (world: LaneWorld, seconds: number, input: Partial<LaneInput> | ((t: number) => Partial<LaneInput>) = {}, id: CharacterId = 'huu') => {
  const out: RunEffect[] = [];
  for (let t = 0; t < seconds; t += TICK_DT) out.push(...world.step({ [id]: { move: 0, jump: false, crouch: false, sprint: false, use: false, ...(typeof input === 'function' ? input(t) : input) } }));
  return out;
};
const huu = (world: LaneWorld) => world.friend('huu')!;
const openAll = (world: LaneWorld) => LANE_OBSTACLES.forEach((o) => (world.run.obstacles[o.id]!.open = true));

describe('walking the lane', () => {
  test("friends move at today's speeds and never leave the lane", () => {
    const world = make();
    world.place('huu', 52);
    go(world, 0.5, { move: 1 });
    const from = huu(world).x;
    go(world, 1, { move: 1 });
    expect(huu(world).x - from).toBeCloseTo(PLAYER_WALK_SPEED, 1);
    expect(world.run.lost.huu).toBeLessThan(2);
    go(world, 1, { move: -1 });
    expect(huu(world).z).toBe(0);
    expect(huu(world).y).toBeCloseTo(0, 1);
  });

  test('the stairs lead down beside the folded ramp, and the ramp covers them once it is open', () => {
    const world = make();
    world.place('huu', 35);
    go(world, 2.5, { move: 1 });
    expect(huu(world).x).toBeGreaterThan(43);
    expect(huu(world).y).toBeCloseTo(0, 1);
    world.place('huu', 38);
    go(world, 0.6);
    expect(huu(world).y).toBeLessThan(1.2);
    world.run.obstacles.ramp!.open = true;
    go(world, 0.2);
    expect(huu(world).y).toBeCloseTo(floorAt(38), 1);
  });

  test('nobody can walk through the trolley, but anyone can jump over it', () => {
    const world = make();
    world.place('huu', 5);
    go(world, 2, { move: 1 });
    expect(huu(world).x).toBeLessThan(world.run.trolley.x - 0.9);
    go(world, 2.5, (t) => ({ move: 1, jump: t < 0.1 }));
    expect(huu(world).x).toBeGreaterThan(world.run.trolley.x + 1);
  });

  test('friends pass through each other', () => {
    const world = make(['huu', 'nandan', 'rafael']);
    world.place('nandan', 20);
    world.place('huu', 18);
    go(world, 1.5, { move: 1 });
    expect(huu(world).x).toBeGreaterThan(22);
  });

  test('a counter is passed in front of, and landed on from above', () => {
    const world = make();
    world.place('huu', 53);
    go(world, 1, { move: 1 });
    expect(huu(world).y).toBeCloseTo(0, 1);
    expect(huu(world).x).toBeGreaterThan(56);
    world.place('huu', 53);
    go(world, 0.75, (t) => ({ move: t < 0.7 ? 1 : 0, jump: t < 0.1 }));
    go(world, 0.5);
    expect(huu(world).y).toBeCloseTo(1, 1);
    expect(huu(world).platform).toBe(LANE_PLATFORMS.find((p) => p.x0 === 54));
    go(world, 1.2, { move: 1 });
    expect(huu(world).platform).toBeNull();
  });

  test('each highest bottle can really be fetched, with walking jumps', () => {
    for (const bottle of LANE_BOTTLES.filter((b) => b.y - floorAt(b.x) > 1.5)) {
      const world = make();
      openAll(world);
      // One bottle is carried at a time, and lower ones hang on the way up.
      world.run.bottles.splice(0, Infinity, ...world.run.bottles.filter((id) => id === bottle.id));
      world.run.trolley.x = bottle.x - 20;
      const first = LANE_PLATFORMS.filter((p) => p.level === 0 && p.x0 < bottle.x).at(-1)!;
      world.place('huu', first.x0 - 1.2);
      let before = false;
      // Jumps whenever he stands at an edge, holds back over a landing.
      for (let t = 0; t < 20 && world.run.carrying.huu !== bottle.id; t += TICK_DT) {
        const me = huu(world);
        const on = me.platform;
        const edge = on ? me.x > on.x1 - 0.25 : me.x > first.x0 - 0.9;
        const jump: boolean = me.grounded && edge && !before;
        before = jump;
        world.step({ huu: { move: 1, jump, crouch: false, sprint: false, use: false } });
        if (me.x > bottle.x + 3) break;
      }
      expect(world.run.carrying.huu, bottle.id).toBe(bottle.id);
    }
  });
});

describe('the obstacles', () => {
  test('a tower is climbed over', () => {
    const world = make();
    world.run.obstacles.ramp!.open = true;
    world.run.trolley.x = 58;
    world.place('huu', 63);
    go(world, 2, { move: 1 });
    expect(huu(world).x).toBeLessThan(65);
    go(world, 5, (t) => ({ move: 1, jump: t % 0.9 < 0.1 }));
    expect(huu(world).x).toBeGreaterThan(70);
  });

  test('a shutter stops who stands and lets who crouches or slides through', () => {
    const world = make();
    world.run.trolley.x = 170;
    world.place('huu', 194);
    go(world, 2, { move: 1 });
    expect(huu(world).x).toBeLessThan(196);
    go(world, 2, { move: 1, crouch: true });
    expect(huu(world).x).toBeGreaterThan(197);
    world.place('huu', 188);
    go(world, 1.5, (t) => ({ move: 1, sprint: true, crouch: t > 0.8 && t < 1.2 }));
    expect(huu(world).x).toBeGreaterThan(196.5);
  });

  test('the belts carry toward the group until the switch turns them', () => {
    const world = make();
    world.run.trolley.x = 110;
    world.place('huu', 132);
    go(world, 1);
    expect(huu(world).x).toBeCloseTo(132 - BELT_SPEED, 0);
    world.run.obstacles.belts!.open = true;
    world.place('huu', 132);
    go(world, 1);
    expect(huu(world).x).toBeCloseTo(132 + BELT_SPEED, 0);
  });

  test('the pits between the belts can be jumped, and jumped out of, and close with the switch', () => {
    const world = make();
    world.run.trolley.x = 110;
    world.place('huu', 138.8);
    go(world, 0.6);
    expect(huu(world).y).toBeCloseTo(-PIT_DEPTH, 1);
    go(world, 1.5, (t) => ({ move: 1, jump: t > 0.3 && t < 0.4 }));
    expect(huu(world).y).toBeCloseTo(0, 1);
    expect(huu(world).x).toBeGreaterThan(139.6);
    world.run.obstacles.belts!.open = true;
    go(world, 0.1);
    world.place('huu', 138.8);
    go(world, 0.1);
    expect(huu(world).y).toBeCloseTo(0, 1);
  });

  test('a rolling suitcase shoves a friend and does not hold him', () => {
    const world = make();
    openAll(world);
    world.run.obstacles['case-1']!.open = false;
    world.run.trolley.x = 240;
    world.place('huu', 270);
    go(world, 14);
    expect(Math.abs(huu(world).x - world.run.cases['case-1']!.x)).toBeGreaterThan(0.4);
    const at = huu(world).x;
    go(world, 0.5, { move: -1 });
    go(world, 0.5, { move: 1 });
    expect(Math.abs(huu(world).x - at)).toBeLessThan(3);
  });
});

describe('pushing', () => {
  test('a pusher stands at the handle and walks with it', () => {
    const world = make();
    world.place('huu', 6.8);
    go(world, 0.05, (t) => ({ use: t === 0 }));
    expect(world.run.pushers).toEqual(['huu']);
    go(world, 3, { move: 1 });
    expect(huu(world).x).toBeCloseTo(world.run.trolley.x - PUSHER_BACK);
    expect(world.run.trolley.x).toBeGreaterThan(14);
    expect(huu(world).y).toBeCloseTo(floorAt(huu(world).x));
  });

  test('a friend before a moving trolley is pushed along, not run over', () => {
    const world = make(['huu', 'nandan', 'luiz']);
    world.place('huu', 6.8);
    world.place('nandan', 12);
    go(world, 0.05, (t) => ({ use: t === 0 }));
    go(world, 4, { move: 1 });
    expect(world.friend('nandan')!.x).toBeGreaterThan(world.run.trolley.x + 0.9);
    expect(world.friend('nandan')!.y).toBeCloseTo(2, 1);
  });
});

describe('coming and going', () => {
  test('a friend who joins is beside the trolley, one who leaves is gone', () => {
    const world = make();
    openAll(world);
    world.run.trolley.x = 100;
    world.setPresent(['huu', 'nandan', 'luiz']);
    expect(Math.abs(world.friend('nandan')!.x - 100)).toBeLessThan(3);
    world.setPresent(['nandan', 'luiz']);
    expect(world.friend('huu')).toBeUndefined();
    expect(world.friend('luiz')).toBeUndefined();
  });

  test('an unknown or missing input is standing still', () => {
    const world = make();
    const x = huu(world).x;
    for (let i = 0; i < 60; i++) world.step({});
    expect(huu(world).x).toBeCloseTo(x);
  });
});
