import RAPIER from '@dimforge/rapier3d-compat';
import { BACK_DISTANCE, NEUTRAL_INPUT, TICK_DT, type TrolleyView } from '@lodgy/shared';
import { beforeAll, describe, expect, test } from 'vitest';
import { createTrolleyStage } from './trolleyStage';

const shown = (stage: ReturnType<typeof createTrolleyStage>, playerId: string) => stage.viewFor(playerId) as TrolleyView;

beforeAll(async () => {
  await RAPIER.init();
});

const friends = [
  { playerId: 'p1', characterId: 'luiz' },
  { playerId: 'p2', characterId: 'huu' },
] as const;
const make = () => createTrolleyStage(RAPIER, 1, friends);
const go = (stage: ReturnType<typeof make>, seconds: number, moveX = 0) => {
  for (let t = 0; t < seconds; t += TICK_DT) stage.step(TICK_DT, new Map([['p2', { ...NEUTRAL_INPUT, moveX }]]));
};
const huu = (stage: ReturnType<typeof make>) => stage.debugLane().friend('huu')!;

describe('the trolley run as a side stage', () => {
  test('left and right walk him; each player has his own view', () => {
    const stage = make();
    const from = huu(stage).x;
    go(stage, 1, -1);
    expect(huu(stage).x).toBeLessThan(from - 1);
    expect(shown(stage, 'p2').me!.pos.x).toBeCloseTo(huu(stage).x, 1);
    expect(shown(stage, 'p1').me).toBeUndefined();
    expect(stage.viewFor('p9')).toBeNull();
    stage.dispose();
  });

  test('the flight has the time of those who started it', () => {
    const six = createTrolleyStage(RAPIER, 1, (['luiz', 'huu', 'nandan', 'sounile', 'rafael', 'alexander'] as const).map((characterId, i) => ({ playerId: `p${i}`, characterId })));
    expect(six.debugLane().run.limit).toBe(240);
    const two = make();
    expect(two.debugLane().run.limit).toBe(300);
    six.dispose();
    two.dispose();
  });

  test('a friend who leaves is gone from the lane; back, he is where he was', () => {
    const stage = make();
    go(stage, 2, -1);
    const at = huu(stage).x;
    stage.leave('p2');
    expect(stage.debugLane().friend('huu')).toBeUndefined();
    expect(stage.viewFor('p2')).toBeNull();
    stage.join('p3', 'huu');
    expect(huu(stage).x).toBeCloseTo(at, 1);
    stage.dispose();
  });

  test('back far behind the trolley, he is no more than 60 m from it', () => {
    const stage = make();
    const lane = stage.debugLane();
    stage.leave('p2');
    stage.join('p2', 'huu');
    lane.place('huu', 5);
    stage.leave('p2');
    lane.run.trolley.x = 200;
    stage.join('p2', 'huu');
    expect(huu(stage).x).toBeCloseTo(200 - BACK_DISTANCE, 1);
    stage.dispose();
  });

  test('somebody new is beside the trolley, and who takes Luiz is on it', () => {
    const stage = make();
    const { run } = stage.debugLane();
    stage.join('p3', 'nandan');
    expect(Math.abs(stage.debugLane().friend('nandan')!.x - run.trolley.x)).toBeLessThan(2.5);
    stage.leave('p1');
    expect(shown(stage, 'p2').present).toEqual(['huu', 'nandan']);
    stage.join('p4', 'luiz');
    expect(shown(stage, 'p4').present).toContain('luiz');
    expect(stage.debugLane().friend('luiz')).toBeUndefined();
    stage.dispose();
  });

  test('emotes are for friends on foot with their hands free', () => {
    const stage = make();
    expect(stage.canEmote('p2')).toBe(true);
    expect(stage.canEmote('p1')).toBe(false);
    stage.debugLane().run.pushers.push('huu');
    expect(stage.canEmote('p2')).toBe(false);
    stage.dispose();
  });
});
