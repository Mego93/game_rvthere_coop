import { describe, expect, test } from 'vitest';
import type { CharacterId } from '../characters';
import { TICK_DT } from '../constants';
import type { Blockage } from '../course';
import { quatFromAxisAngle, vec3, AXIS_Y, type Vec3 } from '../math';
import { jamView, newJam, stepJam, type Jam, type JamEffect, type JamFriend, type JamInput, type JamPlace } from './jam';

const still = quatFromAxisAngle(AXIS_Y, 0);
const blockage = (kind: Blockage['kind'], pos: Vec3): Blockage => ({ kind, pos, yaw: 0, props: [] });
const men: [Vec3, Vec3] = [vec3(100, 0, 0), vec3(101.6, 0, 0)];
const place: JamPlace = {
  door: vec3(0, 0, -600),
  stop: { center: vec3(-5, 0, -600), halfExtents: vec3(2, 1, 6), rot: still },
  blockages: [blockage('scooter', vec3(0, 0, -100)), blockage('cart', vec3(0, 0, -200)), { ...blockage('argument', vec3(100.8, 0, 0)), men }],
};
const friend = (id: CharacterId, pos: Vec3 = vec3(30, 0, 30), more: Partial<JamFriend> = {}): JamFriend => ({ id, pos, seat: null, downed: null, using: false, ...more });
const input = (more: Partial<JamInput> = {}): JamInput => ({ place, car: { pos: vec3(0, 0, 0), rot: still, speed: 0 }, friends: [friend('rafael')], clear: [false, false, false], moving: true, complained: false, ...more });

const run = (jam: Jam, seconds: number, of: () => JamInput): JamEffect[] => {
  const effects: JamEffect[] = [];
  for (let i = 0; i < Math.round(seconds / TICK_DT); i += 1) effects.push(...stepJam(jam, of(), TICK_DT));
  return effects;
};
const crowd = (count: number) => (['rafael', 'sounile', 'nandan', 'alexander', 'luiz', 'huu'] as const).slice(0, count).map((id) => friend(id));
// The Lodgy heads to -z and its front is 2.05 m or so ahead of its middle.
const carAt = (z: number, speed = 0) => ({ pos: vec3(0, 0, z), rot: still, speed });

describe('the appointment', () => {
  test.each([[1, 240], [2, 240], [3, 180], [6, 180]])('%i friends have %i s', (count, seconds) => {
    const jam = newJam(count);
    expect(jamView(jam).left).toBe(seconds);
    run(jam, 1, () => input({ friends: crowd(count) }));
    expect(jamView(jam).left).toBe(seconds - 1);
  });

  test('is fixed when the group can first move, and does not run before', () => {
    const jam = newJam(1);
    run(jam, 5, () => input({ friends: crowd(3), moving: false }));
    run(jam, 1, () => input({ friends: crowd(3) }));
    expect(jamView(jam).left).toBe(179);
    run(jam, 1, () => input({ friends: crowd(1) }));
    expect(jamView(jam).left).toBe(178);
  });

  test('is late after its time and stays at 0', () => {
    const jam = newJam(3);
    run(jam, 179.5, () => input({ friends: crowd(3) }));
    expect(jamView(jam)).toMatchObject({ left: 1, late: false });
    run(jam, 5, () => input({ friends: crowd(3) }));
    expect(jamView(jam)).toMatchObject({ left: 0, late: true });
  });
});

describe('the blockages', () => {
  test('one is reached with the front within 12 m of it, and the drivers clear it 45 s later', () => {
    const jam = newJam(1);
    run(jam, 1, () => input({ car: carAt(-85) }));
    expect(jamView(jam).reached[0]).toBeNull();
    run(jam, TICK_DT, () => input({ car: carAt(-86.5) }));
    expect(jamView(jam).reached[0]).toBe(0);
    // Backing off changes nothing.
    expect(run(jam, 44.5, () => input())).toEqual([]);
    expect(jamView(jam).reached[0]).toBe(44);
    expect(run(jam, 1, () => input())).toEqual([{ kind: 'open', index: 0, by: 'drivers' }]);
    expect(jamView(jam).open).toEqual([true, false, false]);
    expect(run(jam, 50, () => input({ clear: [true, false, false] }))).toEqual([]);
  });

  test('props out of the way open it for good, reached or not', () => {
    const jam = newJam(1);
    expect(run(jam, 1, () => input({ clear: [false, true, false] }))).toEqual([{ kind: 'open', index: 1, by: 'friends' }]);
    run(jam, 1, () => input());
    expect(jamView(jam).open).toEqual([false, true, false]);
  });

  test('the argument does not open by having room', () => {
    const jam = newJam(1);
    expect(run(jam, 1, () => input({ clear: [false, false, true] }))).toEqual([]);
  });

  const at = (id: CharacterId, x: number, more: Partial<JamFriend> = {}) => friend(id, vec3(x, 0, 0), { using: true, ...more });

  test('one friend calms the men one after the other, 3 s each', () => {
    const jam = newJam(1);
    expect(run(jam, 2.9, () => input({ friends: [at('rafael', 99)] }))).toEqual([]);
    expect(jamView(jam).calm).toEqual([2, 0]);
    expect(run(jam, 0.1, () => input({ friends: [at('rafael', 99)] }))).toEqual([{ kind: 'calmed', who: 0 }]);
    expect(run(jam, 3, () => input({ friends: [at('rafael', 102.6)] }))).toEqual([{ kind: 'calmed', who: 1 }, { kind: 'open', index: 2, by: 'friends' }]);
    expect(jamView(jam).calm).toEqual([3, 3]);
  });

  test('one friend between the two calms one man at a time', () => {
    const jam = newJam(1);
    expect(run(jam, 3, () => input({ friends: [at('rafael', 100.7)] }))).toEqual([{ kind: 'calmed', who: 0 }]);
    expect(jamView(jam).calm).toEqual([3, 0]);
  });

  test('letting go starts it again, and another friend does not go on with it', () => {
    const jam = newJam(2);
    run(jam, 2, () => input({ friends: [at('rafael', 99)] }));
    run(jam, TICK_DT, () => input({ friends: [at('rafael', 99, { using: false })] }));
    expect(jamView(jam).calm).toEqual([0, 0]);
    run(jam, 2, () => input({ friends: [at('rafael', 99)] }));
    run(jam, 1, () => input({ friends: [at('sounile', 99)] }));
    expect(jamView(jam).calm).toEqual([1, 0]);
  });

  test('two friends calm both at once', () => {
    const jam = newJam(2);
    expect(run(jam, 3, () => input({ friends: [at('rafael', 99), at('sounile', 102.6)] }))).toEqual([{ kind: 'calmed', who: 0 }, { kind: 'calmed', who: 1 }, { kind: 'open', index: 2, by: 'friends' }]);
  });

  test('nobody calms from a seat, downed or more than 2 m away', () => {
    const jam = newJam(3);
    run(jam, 4, () => input({ friends: [at('rafael', 99, { seat: 'seat1' }), at('sounile', 99, { downed: 1 }), at('huu', 97.9)] }));
    expect(jamView(jam).calm).toEqual([0, 0]);
  });

  test("Luiz's complaint within 5 m of a man calms both", () => {
    const jam = newJam(1);
    expect(run(jam, TICK_DT, () => input({ friends: [friend('luiz', vec3(95.5, 0, 0))], complained: true }))).toEqual([{ kind: 'agree' }, { kind: 'open', index: 2, by: 'friends' }]);
    expect(jamView(jam).calm).toEqual([3, 3]);
  });

  test('his complaint further away, or a complaint with no Luiz there, does nothing', () => {
    const jam = newJam(1);
    expect(run(jam, TICK_DT, () => input({ friends: [friend('luiz', vec3(94, 0, 0))], complained: true }))).toEqual([]);
    expect(run(jam, TICK_DT, () => input({ friends: [friend('huu', vec3(99, 0, 0))], complained: true }))).toEqual([]);
  });
});

describe('the end', () => {
  const inPlace = (speed = 0) => ({ pos: vec3(-5, 0, -600), rot: still, speed });
  const atDoor = (id: CharacterId, more: Partial<JamFriend> = {}) => friend(id, vec3(0, 0, -595), more);
  const ending = (friends: JamFriend[], car = inPlace()) => {
    const jam = newJam(friends.length);
    const effects = run(jam, 2, () => input({ friends, car }));
    return { jam, effects };
  };

  test('the car stands in the marked place for 1 s', () => {
    const jam = newJam(1);
    run(jam, 0.9, () => input({ car: inPlace(0.2), friends: [friend('rafael')] }));
    expect(jamView(jam).stopped).toBe(false);
    run(jam, 0.2, () => input({ car: inPlace(0.2) }));
    expect(jamView(jam).stopped).toBe(true);
    run(jam, TICK_DT, () => input({ car: inPlace(0.4) }));
    expect(jamView(jam).stopped).toBe(false);
    run(jam, 2, () => input({ car: carAt(-600) }));
    expect(jamView(jam).stopped).toBe(false);
  });

  test.each([
    ['one friend missing', [atDoor('rafael'), friend('huu')]],
    ['one downed', [atDoor('rafael'), atDoor('huu', { downed: 2 })]],
    ['one still seated', [atDoor('rafael'), atDoor('huu', { seat: 'seat1' })]],
  ] as const)('%s at the door: not there yet', (_name, friends) => {
    const { jam, effects } = ending([...friends]);
    expect(effects).toEqual([]);
    expect(jamView(jam)).toMatchObject({ atDoor: ['rafael'], stopped: true, ending: false });
  });

  test('all there: the group has arrived, once, and the clock stops', () => {
    const { jam, effects } = ending([atDoor('rafael'), atDoor('huu')]);
    expect(effects).toEqual([{ kind: 'arrived', late: false }]);
    expect(jamView(jam)).toMatchObject({ ending: true, atDoor: ['rafael', 'huu'] });
    const left = jamView(jam).left;
    expect(run(jam, 5, () => input())).toEqual([]);
    expect(jamView(jam).left).toBe(left);
  });

  test('arriving after the time is late', () => {
    const jam = newJam(3);
    run(jam, 181, () => input({ friends: crowd(3) }));
    expect(run(jam, 2, () => input({ friends: [atDoor('rafael')], car: inPlace() }))).toEqual([{ kind: 'arrived', late: true }]);
  });
});
