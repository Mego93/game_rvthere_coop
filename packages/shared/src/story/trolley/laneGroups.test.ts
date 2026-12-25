import RAPIER from '@dimforge/rapier3d-compat';
import { afterEach, beforeAll, describe, expect, test } from 'vitest';
import type { CharacterId } from '../../characters';
import { TICK_DT } from '../../constants';
import { floorAt } from './lane';
import { createScriptedGroup } from './laneTestHelper';
import { createLaneWorld, type LaneWorld } from './laneWorld';
import type { RunEffect } from './run';

beforeAll(async () => {
  await RAPIER.init();
});

const worlds: LaneWorld[] = [];
afterEach(() => {
  for (const w of worlds.splice(0)) w.dispose();
});
const make = (present: CharacterId[], seed = 1) => {
  const world = createLaneWorld(RAPIER, { seed, present });
  worlds.push(world);
  return world;
};

describe('scripted groups', () => {
  const run = (present: CharacterId[], seed: number) => {
    const world = make(present, seed);
    const group = createScriptedGroup(world);
    const effects: RunEffect[] = [];
    for (let t = 0; t < 560 && !world.run.done; t += TICK_DT) effects.push(...world.step(group.inputs()));
    return { world, effects };
  };

  test.each([
    ['six', ['huu', 'nandan', 'rafael', 'alexander', 'sounile', 'luiz']],
    ['three, nobody playing Luiz', ['huu', 'nandan', 'rafael']],
    ['two', ['huu', 'luiz']],
    ['one who is not Luiz', ['huu']],
    ['Luiz alone', ['luiz']],
  ] as [string, CharacterId[]][])('%s reach the plane in time', (_name, present) => {
    for (const seed of [1, 2, 3]) {
      const { world, effects } = run(present, seed);
      expect(world.run.done, `at ${world.run.trolley.x} after ${world.run.time}`).toBe(true);
      expect(effects.at(-1)).toEqual({ kind: 'done', onTime: true, happiness: 5 });
      expect(effects.filter((e) => e.kind === 'return')).toEqual([]);
    }
  }, 60_000);

  test('a group that does nothing still gets to the plane', () => {
    const world = make(['huu', 'nandan', 'luiz']);
    let last: RunEffect | undefined;
    for (let t = 0; t < 600 && !world.run.done; t += TICK_DT) last = world.step({}).at(-1) ?? last;
    expect(last).toEqual({ kind: 'done', onTime: false, happiness: 0 });
  }, 60_000);

  test('nobody is ever stuck in something solid, below the lane or at the wrong depth', () => {
    const world = make(['huu', 'nandan', 'rafael', 'luiz'], 4);
    const group = createScriptedGroup(world);
    for (let t = 0; t < 400 && !world.run.done; t += TICK_DT) {
      world.step(group.inputs());
      for (const f of world.friends()) {
        expect(f.z).toBe(0);
        expect(f.y).toBeGreaterThan(floorAt(f.x) - 1.1);
        expect(Number.isFinite(f.x)).toBe(true);
      }
    }
  }, 60_000);
});
