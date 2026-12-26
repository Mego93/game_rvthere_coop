import { describe, expect, it } from 'vitest';
import { CHARACTER_IDS, type CharacterId } from '../../characters';
import { TICK_DT } from '../../constants';
import { BAY, HURRY_SPEED, LAST_SECONDS, WALK_ACCEL, WALK_SPEED } from './constants';
import { bayX } from './street';
import { dropRider, joinStreet, leaveMetro, newWalkHome, phaseAt, stepWalkHome, walkView, type WalkHome } from './walk';

const A: CharacterId = 'sounile';
const B: CharacterId = 'rafael';
type Moves = Partial<Record<CharacterId, number>>;

const STEPS: [string, number[]][] = [
  ['the tick', [TICK_DT]],
  ['1/20', [1 / 20]],
  ['uneven steps', [0.013, 0.2, 0.05, 0.5, 0.0007, 3, TICK_DT]],
];

function alone(): WalkHome {
  const home = newWalkHome({ riding: [A], seed: 3 });
  leaveMetro(home, A);
  return home;
}

function run(home: WalkHome, seconds: number, moves: Moves = {}, dt = TICK_DT): void {
  const end = home.clock + seconds;
  while (home.clock < end - 1e-9) stepWalkHome(home, Math.min(dt, end - home.clock), moves);
}

const view = (home: WalkHome, id: CharacterId = A) => walkView(home, id)!;

// Steps to endAt and checks every step for jumps; `input` sees the home before the step.
function toEnd(home: WalkHome, dts: number[], input: (home: WalkHome) => Moves, each?: (home: WalkHome, dt: number) => void): void {
  for (let i = 0; home.endAt === null || home.clock < home.endAt; i++) {
    expect(i).toBeLessThan(100_000);
    const dt = dts[i % dts.length]!;
    const before = JSON.parse(JSON.stringify(home.walkers)) as WalkHome['walkers'];
    each?.(home, dt);
    stepWalkHome(home, dt, input(home));
    for (const id of CHARACTER_IDS) {
      const now = home.walkers[id];
      const was = before[id];
      if (!now || !was) continue;
      expect(now.x).toBeGreaterThanOrEqual(0);
      expect(Math.abs(now.speed - was.speed)).toBeLessThanOrEqual(WALK_ACCEL * dt + 1e-4);
      expect(Math.abs(now.x - was.x)).toBeLessThanOrEqual(HURRY_SPEED * dt + 1e-4);
      expect(Math.abs(now.speed)).toBeLessThanOrEqual(HURRY_SPEED + 1e-9);
    }
  }
}

function expectAtDoor(home: WalkHome, id: CharacterId): void {
  const v = view(home, id);
  expect(v.door).not.toBeNull();
  expect(v.door!).toBeGreaterThanOrEqual(1);
  expect(Math.abs(v.x - bayX(v.door!))).toBeLessThan(0.001);
  expect(v.speed).toBe(0);
}

describe('state (rule 1)', () => {
  it('is plain data that survives being saved, and waits when not stepped', () => {
    const home = alone();
    run(home, 3, { [A]: 1 });
    const saved = JSON.parse(JSON.stringify(home)) as WalkHome;
    run(home, 30, { [A]: 1 });
    run(saved, 30, { [A]: 1 });
    expect(saved).toEqual(home);
  });

  it('ignores a step that is not a length of time', () => {
    const home = alone();
    for (const dt of [0, -1, NaN, Infinity]) stepWalkHome(home, dt, { [A]: 1 });
    expect(home.clock).toBe(0);
    expect(view(home).x).toBe(0);
  });
});

describe('walking (rule 2)', () => {
  it('starts at the metro and eases to the pace asked for', () => {
    const home = alone();
    expect(view(home)).toMatchObject({ x: 0, speed: 0, facing: 1, alone: false, door: null, phase: 'street', seed: 3 });
    run(home, 0.25, { [A]: 1 });
    expect(view(home).speed).toBeCloseTo(0.25 * WALK_ACCEL);
    run(home, 2, { [A]: 1 });
    expect(view(home).speed).toBeCloseTo(WALK_SPEED);
    run(home, 2, { [A]: 0.5 });
    expect(view(home).speed).toBeCloseTo(WALK_SPEED / 2);
    run(home, 2, { [A]: 0 });
    expect(view(home).speed).toBe(0);
  });

  it('turns back and never goes below 0', () => {
    const home = alone();
    run(home, 4, { [A]: 1 });
    run(home, 2, { [A]: -1 });
    expect(view(home)).toMatchObject({ speed: -WALK_SPEED, facing: -1 });
    run(home, 8, { [A]: -1 });
    expect(view(home)).toMatchObject({ x: 0, speed: 0, facing: -1 });
  });

  it('holds input to -1..1 and takes anything that is not a number as 0', () => {
    const home = alone();
    run(home, 3, { [A]: 9 });
    expect(view(home).speed).toBeCloseTo(WALK_SPEED);
    for (const bad of [NaN, Infinity, '1' as unknown as number, null as unknown as number]) {
      run(home, 1, { [A]: 1 });
      run(home, 1, { [A]: bad });
      expect(view(home).speed).toBe(0);
    }
  });
});

describe('walking on alone (rule 3)', () => {
  it.each(STEPS)('starts after 20 s without input and stops at input, stepping %s', (_name, dts) => {
    const home = newWalkHome({ riding: [A, B], seed: 1 });
    leaveMetro(home, A);
    run(home, 19.9, {}, dts[0]!);
    expect(view(home)).toMatchObject({ x: 0, alone: false });
    run(home, 10.1, {}, dts[0]!);
    expect(view(home)).toMatchObject({ alone: true, facing: 1 });
    expect(view(home).speed).toBeCloseTo(WALK_SPEED);
    run(home, 1, { [A]: -1 }, dts[0]!);
    expect(view(home).alone).toBe(false);
    run(home, 19, {}, dts[0]!);
    expect(view(home)).toMatchObject({ alone: false, speed: 0 });
  });

  it('starts inside one long step', () => {
    const home = newWalkHome({ riding: [A, B], seed: 1 });
    leaveMetro(home, A);
    stepWalkHome(home, 30, {});
    expect(view(home).x).toBeCloseTo(10 * WALK_SPEED - WALK_SPEED ** 2 / (2 * WALK_ACCEL));
  });
});

describe('the last 45 s (rule 4)', () => {
  it('start when the last rider leaves or is dropped, once', () => {
    const home = newWalkHome({ riding: [A, B], seed: 1 });
    expect(walkView(home, A)).toBeNull();
    run(home, 5);
    leaveMetro(home, A);
    expect(home.endAt).toBeNull();
    expect(view(home).left).toBeNull();
    run(home, 5);
    dropRider(home, B);
    expect(home.endAt).toBeCloseTo(10 + LAST_SECONDS);
    expect(walkView(home, B)).toBeNull();
    const endAt = home.endAt;
    run(home, 5);
    joinStreet(home, B);
    joinStreet(home, 'huu');
    expect(home.endAt).toBe(endAt);
    expect(view(home, B).left).toBeCloseTo(40);
  });

  it('start with the first to join when nobody rode', () => {
    const home = newWalkHome({ riding: [], seed: 1 });
    run(home, 7);
    expect(home.endAt).toBeNull();
    joinStreet(home, A);
    expect(home.endAt).toBeCloseTo(7 + LAST_SECONDS);
  });

  it('do not put anybody back who is already out, and let nobody leave who never rode', () => {
    const home = alone();
    run(home, 3, { [A]: 1 });
    const x = view(home).x;
    leaveMetro(home, A);
    joinStreet(home, A);
    leaveMetro(home, B);
    dropRider(home, A);
    expect(view(home).x).toBe(x);
    expect(walkView(home, B)).toBeNull();
  });
});

describe('the door (rule 5)', () => {
  it.each(STEPS)('is given with 20 s left at the nearest bay to where his pace takes him, stepping %s', (_name, dts) => {
    const home = alone();
    run(home, 25, { [A]: 1 }, dts[0]!);
    expect(view(home).door).toBeNull();
    const x = view(home).x;
    run(home, 0.1, { [A]: 1 }, dts[0]!);
    const door = view(home).door!;
    expect(door).toBe(Math.round((x + WALK_SPEED * 20) / BAY));
    expect(bayX(door) - x).toBeGreaterThan(23);
    run(home, 10, { [A]: -1 }, dts[0]!);
    expect(view(home).door).toBe(door);
  });

  it('is at least the first', () => {
    const home = alone();
    run(home, 41);
    joinStreet(home, B);
    run(home, 0.1);
    expect(view(home, B).door).toBe(1);
  });
});

describe('together (rule 6)', () => {
  const inputs: [string, (home: WalkHome, tick: { n: number }) => number][] = [
    ['walking forward', () => 1],
    ['never any input', () => 0],
    ['standing after getting the door', (home) => (view(home).door === null ? 1 : 0)],
    ['walking backward after getting the door', (home) => (view(home).door === null ? 1 : -1)],
    ['input alternating every step', (_home, tick) => (tick.n++ % 2 ? 1 : -1)],
  ];

  describe.each(STEPS)('stepping %s', (_name, dts) => {
    it.each(inputs)('brings one %s to his door at endAt', (_what, input) => {
      const home = alone();
      const tick = { n: 0 };
      toEnd(home, dts, (h) => ({ [A]: input(h, tick) }));
      expectAtDoor(home, A);
    });

    it.each([40, 44.9, 45, 50])('brings one who joins at %s s to a door', (at) => {
      for (const move of [-1, 0, 1]) {
        const home = alone();
        run(home, at, { [A]: 1 });
        joinStreet(home, B);
        toEnd(home, dts, () => ({ [B]: move }));
        stepWalkHome(home, dts[0]!, { [B]: move });
        expectAtDoor(home, B);
      }
    });
  });

  it('gives one who joins near the end his door at once, so that no wall turns into it', () => {
    for (const at of [26, 37, 44]) {
      const home = alone();
      run(home, at, { [A]: 1 });
      joinStreet(home, B);
      const door = walkView(home, B)!.door;
      expect(door).not.toBeNull();
      stepWalkHome(home, TICK_DT, { [B]: 1 });
      expect(walkView(home, B)!.door).toBe(door);
    }
  });

  it('crosses endAt in one long step', () => {
    for (const move of [-1, 0, 1]) {
      const home = alone();
      stepWalkHome(home, 100, { [A]: move });
      expectAtDoor(home, A);
      expect(home.clock).toBe(100);
    }
  });

  it('keeps one walking forward within 12 % of his pace in the last 20 s', () => {
    for (let head = 0; head < 8; head += 0.37) {
      const home = newWalkHome({ riding: [A, B], seed: 1 });
      leaveMetro(home, A);
      run(home, 10 + head, { [A]: 1 });
      leaveMetro(home, B);
      toEnd(home, [TICK_DT], () => ({ [A]: 1 }), (h, dt) => {
        const v = view(h);
        const left = v.left!;
        if (left > 19.9 || left < 1 + dt) return;
        expect(Math.abs(v.speed / WALK_SPEED - 1)).toBeLessThan(0.12);
        expect(v.alone).toBe(false);
      });
      expectAtDoor(home, A);
    }
  });

  it('stops at the start of the street without a jump', () => {
    for (const [, dts] of STEPS.slice(0, 2)) {
      const home = newWalkHome({ riding: [A, B], seed: 1 });
      leaveMetro(home, A);
      run(home, 3, { [A]: 1 }, dts[0]);
      let speed = view(home).speed;
      for (let i = 0; i < 600; i++) {
        stepWalkHome(home, dts[0]!, { [A]: -1 });
        expect(Math.abs(view(home).speed - speed)).toBeLessThanOrEqual(WALK_ACCEL * dts[0]! + 1e-4);
        speed = view(home).speed;
      }
      expect(view(home).x).toBeLessThan(0.01);
      expect(speed).toBeCloseTo(0, 1);
    }
  });

  it('hurries one who stood still, whatever he then does', () => {
    const home = alone();
    run(home, 25, { [A]: 1 });
    run(home, 15);
    expect(view(home)).toMatchObject({ alone: true });
    run(home, 2, { [A]: -1 });
    expect(view(home)).toMatchObject({ alone: true, facing: 1 });
    expect(view(home).speed).toBeCloseTo(HURRY_SPEED);
  });

  it('brings six friends, each playing differently, to their doors at the same step', () => {
    const home = newWalkHome({ riding: CHARACTER_IDS, seed: 9 });
    const leaves = CHARACTER_IDS.map((_, i) => i * 24);
    const out: Partial<Record<CharacterId, number>> = {};
    let late = false;
    const [walks, stands, turns, away, dropped, comesLate] = CHARACTER_IDS;
    const input = (h: WalkHome): Moves => ({
      [walks]: 1,
      [stands]: Math.floor(h.clock / 30) % 2 ? 0 : 1,
      [turns]: Math.floor(h.clock / 7) % 2 ? -1 : 1,
      [comesLate]: 1,
    });
    toEnd(home, [TICK_DT], input, (h) => {
      CHARACTER_IDS.forEach((id, i) => {
        if (id === dropped || h.clock < leaves[i]! || out[id] !== undefined) return;
        leaveMetro(h, id);
        out[id] = h.clock;
      });
      if (h.clock >= 110 && h.riding.includes(dropped)) dropRider(h, dropped);
      if (!late && h.clock >= 130) {
        joinStreet(h, dropped);
        late = true;
      }
    });
    for (const id of CHARACTER_IDS) expectAtDoor(home, id);
    expect(home.endAt! - out[walks]!).toBeGreaterThan(150);
    expect(home.endAt! - out[comesLate]!).toBeCloseTo(LAST_SECONDS, 1);
    expect(view(home, away).x).toBeGreaterThan(0);
  });
});

describe('phases (rule 7)', () => {
  it('go by the time since the end', () => {
    const at = (s: number) => phaseAt(s);
    expect(at(-1)).toEqual({ phase: 'street', seconds: 0 });
    expect(at(0)).toEqual({ phase: 'buzz', seconds: 0 });
    expect(at(2.5)).toEqual({ phase: 'group', seconds: 0 });
    expect(at(10.5)).toEqual({ phase: 'enter', seconds: 0 });
    expect(at(13.5)).toEqual({ phase: 'light', seconds: 0 });
    expect(at(16.5)).toEqual({ phase: 'dark', seconds: 0 });
    expect(at(19.5)).toEqual({ phase: 'words', seconds: 1 });
    expect(at(23.5)).toEqual({ phase: 'done', seconds: 0 });
    expect(at(25)).toEqual({ phase: 'done', seconds: 1.5 });
  });

  it('are the same for all, take no input, and take in a late one at a door', () => {
    const home = alone();
    run(home, 45);
    expect(view(home)).toMatchObject({ phase: 'buzz', left: 0, alone: false });
    const x = view(home).x;
    run(home, 4, { [A]: -1 });
    expect(view(home)).toMatchObject({ phase: 'group', x, speed: 0, left: 0 });
    expect(view(home).phaseSeconds).toBeCloseTo(1.5);
    joinStreet(home, B);
    expect(view(home, B)).toMatchObject({ phase: 'group', door: 1, x: bayX(1), speed: 0 });
  });
});
