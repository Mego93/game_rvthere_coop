import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { PALAIS_DANCES, PALAIS_SEATS } from './courses/palaisLayout';
import { getCourse } from './courses/index';
import { createPredictor, predictedFrom } from './predictor';
import { NEUTRAL_INPUT, type InputFields } from './protocol';
import { VEHICLES } from './vehicles';
import { createWorld, type WorldOptions } from './world';

beforeAll(async () => {
  await RAPIER.init();
});

const room = (courseId: string, extra: Partial<WorldOptions> = {}) => createWorld(RAPIER, { courseId, vehicleId: 'lodgy', story: true, ...extra });

describe('pin', () => {
  it('holds a friend on a chair, who can still look around and emote, and lets him go', () => {
    const world = room('palais');
    world.addPlayer('p1');
    const chair = PALAIS_SEATS[0]!.seat;
    world.pin('p1', chair);
    const step = (fields: Partial<InputFields>, ticks = 30) => {
      for (let i = 0; i < ticks; i++) world.step(new Map([['p1', { ...NEUTRAL_INPUT, ...fields }]]));
      return world.snapshot().players[0]!;
    };
    const held = step({ moveY: 1, moveX: 1, jump: true, yaw: 1.5 });
    expect(held.pos).toEqual({ x: chair.x, y: chair.y, z: chair.z });
    expect(held).toMatchObject({ pinned: true, yaw: 1.5 });
    expect(world.canEmote('p1')).toBe(true);
    const dance = PALAIS_DANCES[0]!.friend;
    world.pin('p1', dance);
    expect(step({}).pos.x).toBeCloseTo(dance.x, 6);
    world.pin('p1', null);
    const free = step({ moveY: 1, yaw: 0 }, 40);
    expect(free.pinned).toBeUndefined();
    expect(Math.hypot(free.pos.x - dance.x, free.pos.z - dance.z)).toBeGreaterThan(0.5);
    world.dispose();
  });

  it('is predicted as standing still', () => {
    const world = room('palais');
    world.addPlayer('p1');
    world.pin('p1', PALAIS_SEATS[1]!.seat);
    world.step(new Map());
    const state = predictedFrom(world.snapshot().players[0]!);
    const predictor = createPredictor(RAPIER, getCourse('palais'), VEHICLES.lodgy!);
    const next = predictor.stepPlayer(state, { ...NEUTRAL_INPUT, moveY: 1, jump: true }, { jump: false, crouch: false });
    expect(next.pos).toEqual(state.pos);
    predictor.dispose();
    world.dispose();
  });
});

describe('a harmless world', () => {
  it('has no guns and hurts nobody', () => {
    for (const courseId of ['palais', 'casino']) {
      const world = room(courseId, { harmless: true });
      world.addPlayer('p1');
      world.debugHurt('p1', 80);
      const events = world.step(new Map([['p1', { ...NEUTRAL_INPUT, fire: true }]]));
      const snap = world.snapshot().players[0]!;
      expect(snap.health).toBe(100);
      expect(snap.gun).toBeUndefined();
      expect(events.filter((e) => e.kind === 'shot' || e.kind === 'hurt')).toEqual([]);
      world.dispose();
    }
  });
});
