import RAPIER from '@dimforge/rapier3d-compat';
import { afterEach, beforeAll, describe, expect, test } from 'vitest';
import type { CharacterId } from '../../characters';
import { NEUTRAL_INPUT, parseServerMessage } from '../../protocol';
import { createLaneWorld, type LaneWorld } from './laneWorld';
import { laneInputOf, trolleyView } from './view';

beforeAll(async () => {
  await RAPIER.init();
});

const worlds: LaneWorld[] = [];
afterEach(() => {
  for (const w of worlds.splice(0)) w.dispose();
});
const make = (present: CharacterId[]) => {
  const world = createLaneWorld(RAPIER, { seed: 1, present });
  worlds.push(world);
  return world;
};
const hundredths = (value: unknown): boolean =>
  typeof value === 'number' ? Math.abs(value * 100 - Math.round(value * 100)) < 1e-6 : typeof value === 'object' && value !== null ? Object.values(value).every(hundredths) : true;

describe('the lane reads the game\'s own input', () => {
  test('left and right are moveX, held to -1..1; use is E or F', () => {
    expect(laneInputOf(NEUTRAL_INPUT)).toEqual({ move: 0, jump: false, crouch: false, sprint: false, use: false });
    expect(laneInputOf({ ...NEUTRAL_INPUT, moveX: -3, moveY: 1, jump: true, crouch: true, sprint: true, interact: true })).toEqual({ move: -1, jump: true, crouch: true, sprint: true, use: true });
    expect(laneInputOf({ ...NEUTRAL_INPUT, moveX: 0.5, use: true })).toMatchObject({ move: 0.5, use: true });
  });
});

describe('what a friend is shown of the run', () => {
  test('everyone on foot, the run, and his own walk; all to 0.01 but his own walk', () => {
    const world = make(['luiz', 'huu', 'rafael']);
    for (let i = 0; i < 20; i++) world.step({ huu: { move: 1, jump: false, crouch: false, sprint: false, use: true } });
    const view = trolleyView(world, 'huu');
    expect(view.kind).toBe('trolley');
    expect(view.present).toEqual(['luiz', 'huu', 'rafael']);
    expect(view.friends.map((f) => f.id)).toEqual(['huu', 'rafael']);
    expect(view.me).toMatchObject({ use: true, yaw: -Math.PI / 2, platform: null });
    // A replay starts from the server's very numbers.
    expect(view.me!.pos.x).toBe(world.friend('huu')!.x);
        expect(view.run.x).toBeCloseTo(world.run.trolley.x, 1);
    expect(hundredths({ ...view, me: undefined })).toBe(true);
    expect(trolleyView(world, 'rafael').me!.use).toBe(false);
  });

  test('Luiz on the trolley has no walk of his own', () => {
    expect(trolleyView(make(['luiz', 'huu']), 'luiz').me).toBeUndefined();
  });

  test('travels as a side snapshot, and a broken one is refused', () => {
    const world = make(['luiz', 'huu']);
    const message = { type: 'sideSnapshot', tick: 3, ackSeq: 2, side: trolleyView(world, 'huu'), effects: [{ kind: 'bump' }] };
    expect(parseServerMessage(JSON.stringify(message))).toEqual(message);
    for (const broken of [
      { ...message, tick: -1 },
      { ...message, side: { ...message.side, kind: 'terrace' } },
      { ...message, side: { ...message.side, run: { ...message.side.run, x: null } } },
      { ...message, side: { ...message.side, friends: [{ id: 'nobody' }] } },
      { ...message, side: { ...message.side, me: { pos: 1 } } },
      { ...message, effects: [1] },
    ]) expect(parseServerMessage(JSON.stringify(broken))).toBeNull();
  });

  test('the stage message of a side stage has no course', () => {
    const stage = { type: 'stage', side: 'trolley' };
    expect(parseServerMessage(JSON.stringify(stage))).toEqual(stage);
    expect(parseServerMessage(JSON.stringify({ type: 'stage', side: 'terrace' }))).toBeNull();
  });
});
