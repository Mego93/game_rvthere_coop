import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, test } from 'vitest';
import { ENEMY_EDGE_OFFSET, ROAD_WIDTH, TICK_RATE } from '../constants';
import { routeFrame } from '../corridor';
import { rotate, vec3 } from '../math';
import { NEUTRAL_INPUT } from '../protocol';
import { yawQuat } from '../segments';
import { createRig } from '../testRig';
import { getVehicleConfig } from '../vehicles';
import { createWorld } from '../world';
import { insideBox } from './driveRig';
import { getCourse } from './index';
import { mountainTownBoxes, mountainTownItems, TOWN_BUILDING_LINE, TOWN_LENGTH } from './mountainTownLayout';

const course = getCourse('mountain');
const frame = routeFrame(course);
const boxes = mountainTownBoxes(course);
const half = getVehicleConfig('lodgy').halfExtents;

const at = (along: number, lateral: number) => {
  const p = frame.pointAt(along);
  return { x: p.x - p.tz * lateral, z: p.z + p.tx * lateral, y: frame.heightAtAlong(along), p };
};

// A place from `from` on where nothing is parked within 6 m along the road on that side.
function clearAlong(from: number, side: number): number {
  const taken = mountainTownItems(course).filter((item) => item.solid).map((item) => frame.nearest(item.x, item.z)).map((n) => ({ along: n.along, side: n, d: n.d }));
  const items = mountainTownItems(course).filter((item) => item.solid);
  for (let along = from; along < from + 80; along += 1) {
    const free = items.every((item, i) => {
      const p = frame.pointAt(taken[i]!.along);
      const lateral = (item.x - p.x) * -p.tz + (item.z - p.z) * p.tx;
      return Math.sign(lateral) !== side || Math.abs(taken[i]!.along - along) > 6;
    });
    if (free) return along;
  }
  throw new Error(`no free place after ${from}`);
}

describe('the town at the foot of the mountain is solid', () => {
  beforeAll(async () => {
    await RAPIER.init();
  });

  test('is in the course, unseen, and leaves the road and a strip beside it free', () => {
    expect(course.walls.filter((w) => w.unseen)).toEqual(boxes);
    expect(boxes.length).toBeGreaterThan(30);
    expect(boxes.length).toBeLessThan(90);
    for (let along = 1; along < TOWN_LENGTH + 10; along += 1) {
      for (let lateral = -ROAD_WIDTH / 2 - 1.6; lateral <= ROAD_WIDTH / 2 + 1.6; lateral += 0.4) {
        const { x, z, y } = at(along, lateral);
        expect(boxes.filter((b) => insideBox(b, vec3(x, y + 0.5, z))), `${along}/${lateral.toFixed(1)}`).toEqual([]);
      }
    }
  });

  test('stands clear of where enemies appear and of the pickups', () => {
    const spawn = ROAD_WIDTH / 2 + ENEMY_EDGE_OFFSET;
    for (let along = 1; along < TOWN_LENGTH + 10; along += 0.5) {
      for (const side of [-1, 1]) {
        for (const lateral of [spawn - 0.5, spawn, spawn + 0.5]) {
          const { x, z, y } = at(along, side * lateral);
          expect(boxes.some((b) => insideBox(b, vec3(x, y + 0.5, z))), `${along}/${side * lateral}`).toBe(false);
        }
      }
    }
    for (const pickup of course.pickups) expect(boxes.some((b) => insideBox(b, pickup.pose.pos))).toBe(false);
  });

  test.each([
    [50, -1],
    [130, 1],
    [270, -1],
  ])('a Lodgy steered off the road at %i m, side %i, stops at the fronts and can be driven back', (from, side) => {
    const along = clearAlong(from, side);
    const start = at(along, 0);
    // Square to the road, nose to that side.
    const yaw = Math.atan2(start.p.tz * side, -start.p.tx * side);
    const rig = createRig(RAPIER, 'lodgy', { pos: vec3(start.x, start.y + 1.2, start.z), rot: yawQuat(yaw) }, course);
    let farthest = 0;
    for (let k = 0; k < 24; k++) {
      rig.run(0.25, { throttle: 1 });
      const state = rig.vehicle.state();
      const nose = [-half.x, half.x].map((x) => rotate(state.rot, vec3(x, 0, -half.z)));
      farthest = Math.max(farthest, ...nose.map((n) => frame.nearest(state.pos.x + n.x, state.pos.z + n.z).d));
    }
    expect(farthest).toBeGreaterThan(TOWN_BUILDING_LINE - 1);
    expect(farthest).toBeLessThan(TOWN_BUILDING_LINE + 0.5);
    rig.run(4, { throttle: -1 });
    const back = rig.vehicle.state().pos;
    expect(frame.nearest(back.x, back.z).d).toBeLessThan(ROAD_WIDTH / 2);
    rig.world.free();
  });

  const walk = (along: number, side: number) => {
    const world = createWorld(RAPIER, { courseId: 'mountain', vehicleId: 'lodgy' }, course);
    world.addPlayer('p1');
    const start = at(along, side * (ROAD_WIDTH / 2));
    world.teleportPlayer('p1', vec3(start.x, start.y + 0.3, start.z));
    const out = { x: -start.p.tz * side, z: start.p.tx * side };
    const yaw = Math.atan2(-out.x, -out.z);
    for (let tick = 0; tick < 5 * TICK_RATE; tick++) world.step(new Map([['p1', { ...NEUTRAL_INPUT, seq: tick, moveY: 1, yaw, jump: tick % TICK_RATE === 0 }]]));
    const pos = world.snapshot().players[0]!.pos;
    world.dispose();
    return pos;
  };

  test.each([
    [70, -1],
    [150, 1],
    [280, 1],
  ])('a player walking and jumping off the road near %i m, side %i, gets no further than the fronts', (from, side) => {
    const pos = walk(clearAlong(from, side), side);
    expect(frame.nearest(pos.x, pos.z).d).toBeGreaterThan(ROAD_WIDTH / 2 + 1);
    expect(frame.nearest(pos.x, pos.z).d).toBeLessThan(TOWN_BUILDING_LINE);
  }, 60_000);

  test('a parked vehicle stops a player', () => {
    const parked = boxes.find((b) => b.halfExtents.z > 2 && b.halfExtents.x < 1.5 && b.halfExtents.y < 1.5)!;
    const near = frame.nearest(parked.center.x, parked.center.z);
    const p = frame.pointAt(near.along);
    const side = Math.sign((parked.center.x - p.x) * -p.tz + (parked.center.z - p.z) * p.tx);
    const pos = walk(near.along, side);
    expect(insideBox({ ...parked, halfExtents: vec3(parked.halfExtents.x - 0.05, 99, parked.halfExtents.z - 0.05) }, pos)).toBe(false);
  }, 60_000);
});
