import { FACE_LEFT, FACE_RIGHT, type TrolleyView } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { blendTrolley, trolleyControls, trolleyHint, withPredicted } from './trolleyModel';

const view = (over: Partial<TrolleyView['run']> = {}, me: boolean = true): TrolleyView => ({
  kind: 'trolley',
  present: ['huu', 'luiz'],
  run: { left: 200, x: 10, speed: 0, tilt: 0, tipped: false, nausea: 30, pushers: [], open: [], held: {}, cases: { one: 280 }, bottles: [], carrying: {}, toilet: null, inside: false, staff: 'none', done: false, ...over },
  friends: [{ id: 'huu', x: 5, y: 2, yaw: FACE_RIGHT, vy: 0, grounded: true, stance: 'stand', deep: false }],
  ...(me ? { me: { x: 5, y: 2, vy: 0, grounded: true, crouched: false, slideTicks: 0, yaw: FACE_RIGHT, platform: null, use: false } as unknown as TrolleyView['me'] } : {}),
});

describe('what may be pressed on the trolley run', () => {
  it('gives a friend on foot jump, crouch and use', () => {
    expect(trolleyControls(view(), 'huu')).toEqual({ jump: true, crouch: true, use: 'Use' });
    expect(trolleyControls(view({ pushers: ['huu'] }), 'huu')).toEqual({ jump: true, crouch: true, use: 'Let go' });
  });

  it('gives Luiz only the hand that takes a bottle, and nothing in the toilet', () => {
    expect(trolleyControls(view({}, false), 'luiz')).toEqual({ jump: false, crouch: false, use: 'Take', moan: true });
    expect(trolleyControls(view({ inside: true }, false), 'luiz')).toEqual({ jump: false, crouch: false, use: null, moan: true });
  });

  it('has nothing left to press once the plane is reached', () => {
    expect(trolleyControls(view({ done: true }), 'huu')).toEqual({ jump: false, crouch: false, use: null });
  });

  it('tells the keys on a computer, and says nothing on a phone', () => {
    expect(trolleyHint('huu', false)).toContain('E');
    expect(trolleyHint('luiz', false)).toContain('lean');
    expect(trolleyHint('huu', true)).toBe('');
  });
});

describe('between two views of the run', () => {
  it('slides the trolley, the friends and the cases, and takes the rest from the newer', () => {
    const a = view();
    const b = view({ x: 12, tilt: 1, nausea: 60, cases: { one: 276 } });
    b.friends[0]!.x = 7;
    const mid = blendTrolley(a, b, 0.5);
    expect(mid.run).toMatchObject({ x: 11, tilt: 0.5, nausea: 60, cases: { one: 278 } });
    expect(mid.friends[0]!.x).toBe(6);
  });

  it('does not slide a friend who was carried back to the trolley', () => {
    const a = view();
    const b = view();
    b.friends[0]!.x = 60;
    expect(blendTrolley(a, b, 0.5).friends[0]!.x).toBe(60);
  });
});

describe('the own friend drawn ahead of the server', () => {
  it('stands where the prediction says and faces the way he is going', () => {
    const shown = withPredicted(view(), 'huu', { pos: { x: 5.5, y: 2.5, z: 0 }, trolleyX: null }, -1);
    expect(shown.friends[0]).toMatchObject({ x: 5.5, y: 2.5, yaw: FACE_LEFT });
    expect(shown.run.x).toBe(10);
  });

  it('takes the trolley with him when he pushes it alone, and keeps him facing it', () => {
    const shown = withPredicted(view({ pushers: ['huu'] }), 'huu', { pos: { x: 9, y: 2, z: 0 }, trolleyX: 10.2 }, -1);
    expect(shown.run.x).toBe(10.2);
    expect(shown.friends[0]).toMatchObject({ x: 9, yaw: FACE_RIGHT });
  });
});
