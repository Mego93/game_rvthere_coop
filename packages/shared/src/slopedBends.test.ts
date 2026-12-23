import { describe, expect, test } from 'vitest';
import { COIN_HEIGHT, CURVE_MAX_SLOPE, MOUNTAIN_MAX_SLOPE, ROAD_JOINT_LIP, ROAD_WIDTH } from './constants';
import { routeFrame } from './corridor';
import { buildCourse } from './courses/build';
import { rotate, vec3 } from './math';
import { buildSegment, type SegmentDef } from './segments';
import { surfaceYAt } from './surfaceHeight';
import { largestStep } from './surfaceProbe';

const HALF = ROAD_WIDTH / 2;
const TURNS = [-3.9, -1.5, -0.3, 0.3, 1.5, 3.9];
const SLOPES = [-CURVE_MAX_SLOPE, -3, 0, 3, CURVE_MAX_SLOPE];
const NEIGHBOURS = [-MOUNTAIN_MAX_SLOPE, -CURVE_MAX_SLOPE, 0, CURVE_MAX_SLOPE, MOUNTAIN_MAX_SLOPE];
// m, a bend radius near the tightest the courses use.
const bend = (curve: number, slope: number): Extract<SegmentDef, { type: 'road' }> => ({ type: 'road', length: Math.max(30, Math.abs(curve) * 40), curve, slope });

// The holes and the largest step over the road's width, between `from` and `to` m along the route.
function survey(segments: SegmentDef[], from: number, to: number): { holes: number; step: number } {
  const course = buildCourse({ id: 'bend', segments, targetTime: 1 });
  const frame = routeFrame(course);
  let holes = 0;
  for (let along = Math.max(0.01, from); along < Math.min(frame.total, to); along += 0.25) {
    const c = frame.pointAt(along);
    for (let lateral = -HALF + 0.05; lateral < HALF; lateral += 0.25) {
      if (surfaceYAt(course, c.x - c.tz * lateral, c.z + c.tx * lateral) === null) holes++;
    }
  }
  const onRoad = (x: number, z: number) => {
    const hit = frame.nearest(x, z);
    return hit.along > from && hit.along < to && hit.d < HALF - 0.02;
  };
  return { holes, step: largestStep(course, course.ground.filter((b) => !b.bump), onRoad).step };
}

describe('a fine curve', () => {
  // Each case is a bend between two straights of its own slope, so only the bend's own joints are read.
  test.each(TURNS)('turning %f rad has no hole and no step over the lip at any slope', (curve) => {
    for (const slope of SLOPES) {
      const def = bend(curve, slope);
      const along = def.length * Math.cos((slope * Math.PI) / 180);
      const result = survey([{ type: 'road', length: 20, slope }, def, { type: 'road', length: 20, slope }], 20.5, 19.5 + along);
      expect(result.holes, `slope ${slope}`).toBe(0);
      expect(result.step, `slope ${slope}`).toBeLessThanOrEqual(ROAD_JOINT_LIP);
    }
  }, 60_000);

  test.each(TURNS)('turning %f rad joins straights of any slope without a hole or a step', (curve) => {
    for (const slope of [-CURVE_MAX_SLOPE, 0, CURVE_MAX_SLOPE]) {
      for (const before of NEIGHBOURS) {
        const after = -before;
        const def = bend(curve, slope);
        const start = 20 * Math.cos((before * Math.PI) / 180);
        const end = start + def.length * Math.cos((slope * Math.PI) / 180);
        const segments: SegmentDef[] = [{ type: 'road', length: 20, slope: before }, def, { type: 'road', length: 20, slope: after }];
        for (const joint of [start, end]) {
          const result = survey(segments, joint - 3, joint + 3);
          expect(result.holes, `slope ${slope}, neighbours ${before}/${after}`).toBe(0);
          expect(result.step, `slope ${slope}, neighbours ${before}/${after}`).toBeLessThanOrEqual(ROAD_JOINT_LIP);
        }
      }
    }
  }, 120_000);

  test('a sloped road may stand next to a fine curve only', () => {
    const slope: SegmentDef = { type: 'road', length: 30, slope: 5 };
    const coarse: SegmentDef = { type: 'road', length: 30, curve: 0.5 };
    const fine: SegmentDef = { type: 'road', length: 30, curve: 0.5, slope: 0 };
    const sloped: SegmentDef = { type: 'road', length: 30, curve: 0.5, slope: 5 };
    const build = (segments: SegmentDef[]) => () => buildCourse({ id: 'next', segments, targetTime: 1 });
    for (const pair of [[coarse, slope], [slope, coarse], [coarse, sloped], [sloped, coarse]]) expect(build(pair)).toThrow(/curved road next to a sloped/);
    for (const pair of [[fine, slope], [slope, fine], [sloped, slope], [coarse, fine]]) expect(build(pair)).not.toThrow();
  });

  test('climbs through the turn: the exit is higher by the length times the sine of the slope', () => {
    const def = bend(1.5, 5);
    expect(buildSegment(def).exit.pos.y).toBeCloseTo(def.length * Math.sin((5 * Math.PI) / 180), 6);
  });

  test('a tight sloped bend keeps its inner shoulder on this side of its centre', () => {
    for (const side of [-1, 1]) {
      const radius = 16;
      const def = { type: 'road', length: radius * Math.PI, curve: side * Math.PI, slope: 5 } as const;
      const seg = buildSegment(def);
      // The centre lies to the turning side of the entry: left (-X) for a positive curve.
      const centre = { x: -side * radius * Math.cos((5 * Math.PI) / 180), z: 0 };
      const shoulders = seg.ground.filter((b) => b.surface === 'gravel');
      expect(shoulders.length).toBeGreaterThan(0);
      for (const box of shoulders) {
        const out = vec3(box.center.x - centre.x, 0, box.center.z - centre.z);
        for (const sx of [-1, 1]) {
          const corner = rotate(box.rot, vec3(sx * box.halfExtents.x, 0, 0));
          const x = box.center.x + corner.x - centre.x;
          const z = box.center.z + corner.z - centre.z;
          expect(x * out.x + z * out.z).toBeGreaterThan(-1e-6);
        }
      }
    }
  });

  test('things placed on a sloped bend stand on the surface', () => {
    const def: SegmentDef = {
      type: 'road',
      length: 120,
      curve: 1.5,
      slope: CURVE_MAX_SLOPE,
      debris: 3,
      bumps: 2,
      hazards: [{ kind: 'roadblock', along: 90 }],
      pickups: [{ kind: 'jerrycan', along: 40, lateral: -3 }],
      anchors: [{ kind: 'boulder', along: 50, lateral: 3 }],
      coins: [{ along: 60, lateral: 2.5 }],
    };
    const seg = buildSegment(def);
    const course = buildCourse({ id: 'placed', segments: [def], targetTime: 1 });
    expect(seg.props.length).toBeGreaterThan(3);
    for (const placed of [...course.props, ...course.pickups, ...course.anchors, ...course.coins]) {
      const ground = surfaceYAt(course, placed.pose.pos.x, placed.pose.pos.z, true)!;
      const above = placed.kind === 'coin' ? COIN_HEIGHT : 0;
      expect(Math.abs(placed.pose.pos.y - ground - above), placed.id).toBeLessThanOrEqual(ROAD_JOINT_LIP + 0.01);
    }
    expect(() => buildSegment({ ...def, hazards: [], debris: 0, stop: { kind: 'fuel', side: 1, along: 60 } })).toThrow(/flat/);
  });
});
