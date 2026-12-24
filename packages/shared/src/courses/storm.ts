import { ROAD_WIDTH } from '../constants';
import { routeFrame } from '../corridor';
import type { Box, BuiltCourse } from '../course';
import { AXIS_Y, quatFromAxisAngle, vec3 } from '../math';
import { segmentAlongLength, type SegmentDef } from '../segments';
import type { CourseDef } from './build';
import { airportHomeDef } from './reverse';

// Sunday's road home with nothing that makes anyone get out: mud, bends and bumps stay.
export function stormHomeDef(): CourseDef {
  const segments = airportHomeDef().segments.map((s): SegmentDef => {
    if (s.type === 'pit' || s.type === 'roadworks') return { type: 'road', length: segmentAlongLength(s) };
    if (s.type !== 'road') return s;
    const { hazards, stop: _stop, pickups: _pickups, coins: _coins, anchors: _anchors, debris: _debris, ...road } = s;
    const mud = hazards?.filter((h) => h.kind === 'mud') ?? [];
    return { ...road, ...(mud.length > 0 ? { hazards: mud } : {}) };
  });
  return { id: 'storm-home', label: 'Home through the storm', theme: 'airport', segments, targetTime: 180, corridor: true };
}

export const PUDDLE_LENGTH = 6;
// m along the road to each puddle's middle.
export const PUDDLE_ALONGS: readonly number[] = Object.freeze([299, 832, 1060, 1500, 1900, 2300, 2700, 3100]);

export function withPuddles(course: BuiltCourse): BuiltCourse {
  const frame = routeFrame(course);
  const puddles = PUDDLE_ALONGS.map((along): Box => {
    const at = frame.pointAt(along);
    return {
      center: vec3(at.x, frame.heightAtAlong(along) + 1, at.z),
      halfExtents: vec3(ROAD_WIDTH / 2, 3, PUDDLE_LENGTH / 2),
      rot: quatFromAxisAngle(AXIS_Y, Math.atan2(-at.tx, -at.tz)),
    };
  });
  return { ...course, puddles };
}
