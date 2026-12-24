import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, test } from 'vitest';
import { hashSeed, planAmbient, type AmbientEvent } from './ambient';
import { ANIMAL_HALF_GOAT, ANIMAL_HALF_SCOOTER, ENEMY_HALF, ROAD_WIDTH, TICK_RATE } from './constants';
import { buildCourse } from './courses/build';
import { getCourse } from './courses/index';
import { planEnemies } from './enemies';
import { planItemDrops } from './itemDrops';
import { createRouteIndex } from './routeAlong';
import { surfaceYAt } from './surfaceHeight';
import { createWorld, type WorldOptions } from './world';

beforeAll(async () => {
  await RAPIER.init();
});

describe('a climbing road keeps its life (step 40b)', () => {
  test('the mountain has goats, scooters and item drops, as many as before it climbed or a few more', () => {
    const course = getCourse('mountain');
    const length = createRouteIndex(course.route).length;
    const plan = planAmbient(hashSeed('mountain'), length, course.ambient!.blocked);
    const count = (kind: string) => planAmbient(1, length, course.ambient!.blocked).filter((e) => e.kind === kind).length;
    expect(plan.length).toBeGreaterThan(10);
    expect(count('goat')).toBeGreaterThanOrEqual(12);
    expect(count('goat')).toBeLessThanOrEqual(17);
    expect(count('scooter')).toBeGreaterThanOrEqual(3);
    expect(planItemDrops(1, length, course.ambient!.blocked, []).length).toBeGreaterThanOrEqual(2);
  });

  // The road climbs 27 m by 118 m from the start, further above the vehicle than a short ray from it reaches.
  const hill = buildCourse({ id: 'hill', targetTime: 1, ambient: true, corridor: true, segments: [{ type: 'road', length: 30 }, { type: 'road', length: 100, slope: 14 }, { type: 'road', length: 80, slope: 14 }] });
  const route = createRouteIndex(hill.route);
  // How far the foot of a body stands from the ground under it.
  const gap = (body: { x: number; y: number; z: number }, half: number) => body.y - half - surfaceYAt(hill, body.x, body.z, true)!;
  const world = (options: Partial<WorldOptions>) => createWorld(RAPIER, { courseId: 'hill', vehicleId: 'lodgy', ...options } as WorldOptions, hill);

  test('an enemy far up the climb appears on the road, not inside it', () => {
    const event = { ...planEnemies(1, 1000, null)[0]!, along: 118 };
    const sim = world({ enemies: true, enemyPlan: [event] });
    sim.step(new Map());
    const enemies = sim.snapshot().enemies!;
    expect(enemies.length).toBeGreaterThan(0);
    for (const enemy of enemies) expect(Math.abs(gap(enemy, ENEMY_HALF.y))).toBeLessThan(0.2);
    sim.dispose();
  });

  test.each(['goat', 'scooter'] as const)('a %s far up the climb stands on the road, and crossing on the slope leaves it clear', (kind) => {
    const half = kind === 'goat' ? ANIMAL_HALF_GOAT.y : ANIMAL_HALF_SCOOTER.y;
    // One far up, seen standing; one near, which crosses.
    const plan: AmbientEvent[] = [{ id: 0, along: 45, side: 1, kind }, { id: 1, along: 118, side: -1, kind }];
    const sim = world({ ambient: true, ambientPlan: plan });
    let seen = 0;
    for (let tick = 0; tick < 12 * TICK_RATE; tick++) {
      sim.step(new Map());
      for (const animal of sim.snapshot().animals ?? []) {
        expect(Math.abs(gap(animal, half)), `tick ${tick}, ${animal.x.toFixed(1)},${animal.z.toFixed(1)}`).toBeLessThan(0.2);
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(0);
    const near = (sim.snapshot().animals ?? []).filter((a) => route.project(a.x, a.z).along < 60);
    for (const animal of near) expect(Math.abs(route.project(animal.x, animal.z).lateral)).toBeGreaterThan(ROAD_WIDTH / 2);
    sim.dispose();
  });
});
