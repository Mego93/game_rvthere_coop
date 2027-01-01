import { NEUTRAL_INPUT, laneInputOf } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { createArrowKeys, sideFields } from './input';

const NONE = { jump: false, crouch: false, use: false };
const read = (over: Partial<typeof NEUTRAL_INPUT>) => ({ ...NEUTRAL_INPUT, ...over });

describe('the input of a side stage', () => {
  it('keeps the joystick sideways and drops everything that looks around', () => {
    const fields = sideFields(read({ moveX: 0.4, moveY: 1, yaw: 2, pitch: 1, fire: true }), 0, NONE, false);
    expect(fields).toMatchObject({ moveX: 0.4, moveY: 0, yaw: 0, pitch: 0 });
    expect(fields.fire).toBeUndefined();
  });

  it('adds the arrows to A and D, never past full', () => {
    expect(sideFields(read({}), 1, NONE, false).moveX).toBe(1);
    expect(sideFields(read({ moveX: 1 }), 1, NONE, false).moveX).toBe(1);
    expect(sideFields(read({ moveX: 1 }), -1, NONE, false).moveX).toBe(0);
  });

  it('takes jump, crouch and use from the keys or the large buttons; E and F are both use', () => {
    for (const fields of [sideFields(read({ jump: true, crouch: true, use: true, sprint: true }), 0, NONE, false), sideFields(read({}), 0, { jump: true, crouch: true, use: true }, false)]) {
      expect(laneInputOf(fields)).toMatchObject({ jump: true, crouch: true, use: true });
    }
    expect(laneInputOf(sideFields(read({ interact: true }), 0, NONE, false)).use).toBe(true);
    expect(sideFields(read({ sprint: true }), 0, NONE, false).sprint).toBe(true);
  });

  it('is neutral while a menu is open', () => {
    expect(sideFields(read({ moveX: 1, jump: true }), 1, { jump: true, crouch: true, use: true }, true)).toEqual(NEUTRAL_INPUT);
  });
});

describe('a phone has no sprint button', () => {
  it('sprints when the stick is pushed sideways to its edge, and not before', () => {
    expect(sideFields(read({ moveX: 1 }), 0, NONE, false, true).sprint).toBe(true);
    expect(sideFields(read({ moveX: -0.97 }), 0, NONE, false, true).sprint).toBe(true);
    expect(sideFields(read({ moveX: 0.8 }), 0, NONE, false, true).sprint).toBeUndefined();
    expect(sideFields(read({ moveX: 0, moveY: 1 }), 0, NONE, false, true).sprint).toBeUndefined();
  });

  it('leaves a keyboard to Shift', () => {
    expect(sideFields(read({ moveX: 1 }), 0, NONE, false).sprint).toBeUndefined();
  });
});

describe('the arrow keys', () => {
  const key = (target: EventTarget, type: string, code: string, over: object = {}) => {
    const event = Object.assign(new Event(type, { cancelable: true }), { code, ...over });
    target.dispatchEvent(event);
    return event;
  };

  it('reads left and right, forgets them on blur and on release, and claims them', () => {
    const target = new EventTarget();
    const arrows = createArrowKeys(target);
    expect(key(target, 'keydown', 'ArrowRight').defaultPrevented).toBe(true);
    expect(arrows.axis()).toBe(1);
    key(target, 'keydown', 'ArrowLeft');
    expect(arrows.axis()).toBe(0);
    key(target, 'keyup', 'ArrowRight');
    expect(arrows.axis()).toBe(-1);
    target.dispatchEvent(new Event('blur'));
    expect(arrows.axis()).toBe(0);
    arrows.dispose();
    key(target, 'keydown', 'ArrowRight');
    expect(arrows.axis()).toBe(0);
  });

  it('leaves the browser shortcuts alone', () => {
    const target = new EventTarget();
    const arrows = createArrowKeys(target);
    expect(key(target, 'keydown', 'ArrowLeft', { metaKey: true }).defaultPrevented).toBe(false);
    expect(arrows.axis()).toBe(0);
  });
});
