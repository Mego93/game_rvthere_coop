import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, test } from 'vitest';
import { createBalloonBodies, type BalloonBodies } from '../balloonBodies';
import { TICK_RATE } from '../constants';
import type { RapierWorld } from '../rapier';
import { createWorld } from '../world';
import { balloon } from './balloon';
import { FLIGHT_STOPS } from './balloonLayout';
import { courseIds, getCourse } from './index';

beforeAll(async () => {
  await RAPIER.init();
});

describe('the balloon course', () => {
  test('starts in the basket with nothing of its own there, and is a course of the story only', () => {
    expect(balloon).toMatchObject({ id: 'balloon', label: 'The balloon', killPlaneY: -60, parked: true });
    expect(balloon.playerStart!.pos).toMatchObject({ x: 0, z: 0 });
    for (const box of [...balloon.ground, ...balloon.walls]) expect(Math.abs(box.center.x) - box.halfExtents.x).toBeGreaterThan(40);
    expect(getCourse('balloon')).toBe(balloon);
    expect(courseIds()).not.toContain('balloon');
    expect(Object.isFrozen(balloon)).toBe(true);
  });

  test('13: createWorld runs it for 5 s with a player held up by the bodies', () => {
    let physics: RapierWorld | undefined;
    class Spy extends RAPIER.World {
      constructor(...args: ConstructorParameters<typeof RAPIER.World>) {
        super(...args);
        physics = this;
      }
    }
    const world = createWorld({ ...RAPIER, World: Spy } as typeof RAPIER, { courseId: balloon.id, vehicleId: 'lodgy', story: true }, balloon);
    const bodies: BalloonBodies = createBalloonBodies(RAPIER, physics!);
    bodies.setStop(FLIGHT_STOPS[0]!);
    world.addPlayer('p1');
    for (let i = 0; i < 5 * TICK_RATE; i++) world.step(new Map());
    const player = world.snapshot().players[0]!;
    expect(player.grounded).toBe(true);
    expect(Math.abs(player.pos.y)).toBeLessThan(0.05);
    expect(Math.abs(player.pos.x)).toBeLessThan(1.5);
    expect(Math.abs(player.pos.z)).toBeLessThan(2);
    world.dispose();
  });
});
