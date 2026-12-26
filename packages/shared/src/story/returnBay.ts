import { FINISH_PAD, ROAD_WIDTH } from '../constants';
import type { BuiltCourse } from '../course';
import type { Box } from '../course';
import { rotate, vec3, type Vec3 } from '../math';

// The rental company's bay: the whole finish pad, which is longer than the finish box.
export function returnBay(course: BuiltCourse): Box {
  return { center: course.finish.center, halfExtents: vec3(ROAD_WIDTH / 2, course.finish.halfExtents.y, FINISH_PAD / 2), rot: course.finish.rot };
}

export function inBay(pos: Vec3, bay: Box): boolean {
  const q = bay.rot;
  const local = rotate({ x: -q.x, y: -q.y, z: -q.z, w: q.w }, vec3(pos.x - bay.center.x, 0, pos.z - bay.center.z));
  return Math.abs(local.x) <= bay.halfExtents.x && Math.abs(local.z) <= bay.halfExtents.z;
}
