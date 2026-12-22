import { ENEMY_KNIFE_COOLDOWN, ENEMY_RUN_SPEED, ENEMY_SLIP_SECONDS } from '@lodgy/shared';
import { expect, test } from 'vitest';
import { HUMAN_SCALE, MELEE_STRIKE, STRIDE_SPEEDS, enemyMotion, motionFor, type MotionInput } from './humanMotion';

const still: MotionInput = { speed: 0, grounded: true, vy: 0, stance: 'stand', seated: 'none', carrying: false, aiming: false, downed: false, holding: 'none', golf: false };
const of = (over: Partial<MotionInput>) => motionFor({ ...still, ...over });

test('rule 2: each base branch beats every branch after it', () => {
  const chain: [Partial<MotionInput>, string][] = [
    [{ downed: true }, 'lie'],
    [{ seated: 'drive' }, 'drive'],
    [{ golf: true }, 'golfSwing'],
    [{ stance: 'slide' }, 'slide'],
    [{ grounded: false }, 'jumpLoop'],
    [{ stance: 'crouch' }, 'crouchIdle'],
    [{ carrying: true }, 'carryIdle'],
    [{ holding: 'fix' }, 'kneelFix'],
    [{}, 'idle'],
  ];
  chain.forEach(([, clip], index) => {
    // Every later condition is also set, except where two share a field.
    const input = Object.assign({}, ...chain.slice(index).reverse().map(([over]) => over)) as Partial<MotionInput>;
    expect(of(input).base).toBe(clip);
  });
  expect(of({ seated: 'sit' }).base).toBe('sit');
});

test('rule 2: moving while crouched or carrying, and the speed bands', () => {
  expect(of({ stance: 'crouch', speed: 0.3 }).base).toBe('crouchWalk');
  expect(of({ carrying: true, speed: 0.3 }).base).toBe('carry');
  expect([0, 0.29, 0.3, 1.99, 2, 5.49, 5.5, 9].map((speed) => of({ speed }).base)).toEqual(['idle', 'idle', 'walk', 'walk', 'jog', 'jog', 'sprint', 'sprint']);
});

test('rule 4: the measured strides and strike', () => {
  expect(STRIDE_SPEEDS).toEqual({ walk: 1.09, jog: 6.02, sprint: 9.18, crouchWalk: 0.74, carry: 0.69 });
  expect(MELEE_STRIKE).toBe(0.3);
});

test('rule 4: carrying above 1.3 m/s walks or runs with the arms still carrying', () => {
  expect(of({ carrying: true, speed: 1.3 })).toMatchObject({ base: 'carry', upper: null });
  expect(of({ carrying: true, speed: 1.31 })).toMatchObject({ base: 'walk', upper: 'carryIdle' });
  expect(of({ carrying: true, speed: 4.5 })).toMatchObject({ base: 'jog', upper: 'carryIdle' });
  expect(of({ carrying: true, speed: 7 })).toMatchObject({ base: 'sprint', upper: 'carryIdle' });
  expect(of({ carrying: true, speed: 7, grounded: false }).upper).toBeNull();
});

test('rule 2: golf holds the first frame', () => {
  expect(of({ golf: true })).toEqual({ base: 'golfSwing', upper: null, rate: 0 });
});

test('rule 3: aim over consume, none while downed, seated or in golf', () => {
  expect(of({}).upper).toBeNull();
  expect(of({ aiming: true }).upper).toBe('aim');
  expect(of({ holding: 'consume' })).toMatchObject({ base: 'idle', upper: 'consume' });
  expect(of({ aiming: true, holding: 'consume' }).upper).toBe('aim');
  expect(of({ holding: 'fix' }).upper).toBeNull();
  for (const over of [{ downed: true }, { seated: 'sit' as const }, { seated: 'drive' as const }, { golf: true }]) {
    expect(of({ ...over, aiming: true, holding: 'consume' }).upper).toBeNull();
  }
});

test('rule 4: a moving clip runs at speed over its stride, clamped to 0.4-2.4; still clips at 1', () => {
  const walk = STRIDE_SPEEDS.walk * HUMAN_SCALE;
  expect(of({ speed: walk }).rate).toBeCloseTo(1, 9);
  expect(of({ speed: 0.3 }).rate).toBe(0.4);
  expect(of({ speed: 100 }).rate).toBe(2.4);
  expect(of({ speed: 4 }).rate).toBeCloseTo(4 / (STRIDE_SPEEDS.jog * HUMAN_SCALE), 9);
  expect(of({ speed: 1, carrying: true }).rate).toBeCloseTo(1 / (STRIDE_SPEEDS.carry * HUMAN_SCALE), 9);
  expect(of({}).rate).toBe(1);
  expect(of({ speed: 3, stance: 'slide' }).rate).toBe(1);
});

test('rule 8: idle, run and dead', () => {
  expect(enemyMotion('idle', 3)).toEqual({ base: 'idle', once: false, rate: 1 });
  expect(enemyMotion('run', 3)).toEqual({ base: 'jog', once: false, rate: ENEMY_RUN_SPEED / (STRIDE_SPEEDS.jog * HUMAN_SCALE) });
  expect(enemyMotion('dead', 3)).toEqual({ base: 'death', once: true, rate: 1 });
});

test('rule 8: the melee strike lands on every stab time', () => {
  for (const k of [0, 1, 5]) {
    const at = enemyMotion('attack', k * ENEMY_KNIFE_COOLDOWN);
    expect(at).toMatchObject({ base: 'melee', once: false });
    expect(at.phase).toBeCloseTo(MELEE_STRIKE, 9);
  }
  expect(enemyMotion('attack', 0.25 * ENEMY_KNIFE_COOLDOWN).phase).toBeCloseTo((MELEE_STRIKE + 0.25) % 1, 9);
});

test('rule 8: slip is knockback, lie, getUp inside the slip time', () => {
  const at = (t: number) => enemyMotion('slip', t);
  const first = at(0);
  expect(first).toMatchObject({ base: 'knockback', once: true });
  const last = at(ENEMY_SLIP_SECONDS - 0.01);
  expect(last).toMatchObject({ base: 'getUp', once: true });
  expect(at(ENEMY_SLIP_SECONDS / 2)).toMatchObject({ base: 'lie', once: false });
  expect(at(first.duration! - 0.01).base).toBe('knockback');
  expect(at(first.duration! + 0.01).base).toBe('lie');
  expect(at(ENEMY_SLIP_SECONDS - last.duration! + 0.01).base).toBe('getUp');
});

test('rule 8: down is knockback then lie', () => {
  expect(enemyMotion('down', 0)).toMatchObject({ base: 'knockback', once: true });
  expect(enemyMotion('down', 5)).toMatchObject({ base: 'lie', once: false });
});

test('rule 3: a crouching carrier shows the carry arms over the crouch legs', () => {
  expect(of({ stance: 'crouch', carrying: true })).toMatchObject({ base: 'crouchIdle', upper: 'carryIdle' });
  expect(of({ stance: 'crouch', carrying: true, speed: 2.2 })).toMatchObject({ base: 'crouchWalk', upper: 'carryIdle' });
  expect(of({ stance: 'crouch' })).toMatchObject({ upper: null });
});
