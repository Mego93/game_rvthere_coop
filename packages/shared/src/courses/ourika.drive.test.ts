import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, test } from 'vitest';
import { CURVE_MAX_SLOPE, MOUNTAIN_ANCHOR_SLOPE, TICK_DT } from '../constants';
import { rotate, vec3 } from '../math';
import type { SegmentDef } from '../segments';
import { createRig } from '../testRig';
import { buildCourse } from './build';
import { driveRun, driveSegment, LOOKAHEAD, lookaheadPoint, project, segmentStarts, STEER_GAIN, STEER_MAX } from './driveRig';
import { getCourseDef } from './index';

declare const console: { info(...args: unknown[]): void };
beforeAll(async () => {
  await RAPIER.init();
});

type RoadDef = Extract<SegmentDef, { type: 'road' }>;
const def = getCourseDef('mountain')!;
// Gates, crate walls and roadblocks need a driver on foot to open them; the road under them is what is tried here.
const open = (s: SegmentDef): SegmentDef => ({ ...(s as RoadDef), hazards: (s as RoadDef).hazards?.filter((h) => h.kind === 'mud' || h.kind === 'rocks') });
const course = buildCourse({ ...def, segments: def.segments.map(open) });
const roads = def.segments as RoadDef[];
const driven = roads.flatMap((s, i) => (s.curve || Math.abs(s.slope ?? 0) < MOUNTAIN_ANCHOR_SLOPE ? [i] : []));

describe('mountain stage: the Lodgy drives every bend and every straight under 10 degrees without help (test 7)', () => {
  test('there are climbing bends to drive', () => {
    expect(driven.filter((i) => roads[i]!.curve && roads[i]!.slope! > 0).length).toBeGreaterThan(10);
  });

  test.each(driven)('segment %i', (i) => {
    const result = driveSegment(RAPIER, 'lodgy', course, i);
    console.info(`mountain segment ${i}: slope ${roads[i]!.slope ?? 0}, curve ${roads[i]!.curve ?? 0}, reached ${result.reached} in ${result.seconds.toFixed(1)} s`);
    expect(result.reached).toBe(true);
  }, 60_000);
});

describe('the whole stage', () => {
  // The target keeps the margin it had before the road climbed: 280 s over a scripted lap of 143.8 s.
  test('has a target time 1.95 times the scripted lap, within 5 %', () => {
    const clear = buildCourse({ ...def, segments: roads.map((s) => ({ ...s, hazards: undefined })) });
    const lap = driveRun(RAPIER, 'lodgy', clear, 0, 'finish', { cruise: 30 });
    console.info(`mountain lap ${lap.seconds.toFixed(1)} s, target ${def.targetTime} s`);
    expect(lap.reached).toBe(true);
    expect(Math.abs(def.targetTime / lap.seconds / (280 / 143.8) - 1)).toBeLessThan(0.05);
  }, 120_000);
});

describe('the RV on the steepest bends', () => {
  test('climbs every climbing bend of 9 degrees from a standing start', () => {
    const steep = roads.flatMap((s, i) => (s.curve && s.slope! >= CURVE_MAX_SLOPE ? [i] : []));
    expect(steep.length).toBeGreaterThan(0);
    // It crawls up at under 4 m/s, so it gets far longer than the driver's usual allowance.
    for (const i of steep) expect(driveRun(RAPIER, 'rv', course, i, i + 1, { maxSeconds: 150 }).reached, `segment ${i}`).toBe(true);
  }, 120_000);
});

// The largest change in the vertical speed of any wheel's centre between two ticks, at a steady crawl of `cruise` m/s over one segment.
function jolt(segments: SegmentDef[], index: number, cruise: number): number {
  const built = buildCourse({ id: 'jolt', segments, targetTime: 1 });
  const spawn = built.checkpoints[index]!.spawn;
  const rig = createRig(RAPIER, 'lodgy', spawn, built);
  const end = built.checkpoints[index + 1]!.trigger.center;
  let progress = { leg: segmentStarts(built)[index]!, t: 0 };
  let worst = 0;
  let previous: number[] | null = null;
  let speeds: number[] | null = null;
  for (let tick = 0; tick < 60 * 60; tick++) {
    const state = rig.vehicle.state();
    if (Math.hypot(state.pos.x - end.x, state.pos.z - end.z) < 6) return worst;
    progress = project(built.route, progress, state.pos.x, state.pos.z);
    const [tx, tz] = lookaheadPoint(built.route, progress, LOOKAHEAD);
    const f = rotate(state.rot, vec3(0, 0, -1));
    const error = Math.atan2(f.x * (tz - state.pos.z) - f.z * (tx - state.pos.x), f.x * (tx - state.pos.x) + f.z * (tz - state.pos.z));
    const heights = [-1, 1].flatMap((x) => [-1, 1].map((z) => state.pos.y + rotate(state.rot, vec3(x * 0.8, 0, z * 1.3)).y));
    // The first two seconds are the car settling and pulling away.
    if (tick > 120 && previous) {
      const now = heights.map((h, i) => (h - previous![i]!) / TICK_DT);
      if (speeds) worst = Math.max(worst, ...now.map((v, i) => Math.abs(v - speeds![i]!)));
      speeds = now;
    }
    previous = heights;
    rig.run(TICK_DT, { throttle: rig.vehicle.forwardSpeed() > cruise ? 0 : 1, steer: Math.max(-STEER_MAX, Math.min(STEER_MAX, STEER_GAIN * error)) });
  }
  throw new Error('The segment was not finished');
}

describe('a sloped bend is as smooth as a road (test 7)', () => {
  const flat: SegmentDef[] = [{ type: 'road', length: 60, bumps: 1 }, { type: 'road', length: 30 }];

  test.each([
    [CURVE_MAX_SLOPE, 1.5],
    [-CURVE_MAX_SLOPE, -1.5],
    [5, 3.1],
  ])('slope %f, turning %f rad, jolts no more than a flat road with one bump', (slope, curve) => {
    const bend: SegmentDef = { type: 'road', length: 100, curve, slope };
    const lead: SegmentDef = { type: 'road', length: 30, slope };
    const bumpy = jolt(flat, 0, 10);
    const smooth = jolt([lead, bend, lead], 1, 10);
    console.info(`jolt: bend ${smooth.toFixed(3)} m/s, one bump ${bumpy.toFixed(3)} m/s`);
    expect(smooth).toBeLessThanOrEqual(bumpy);
  }, 60_000);
});
