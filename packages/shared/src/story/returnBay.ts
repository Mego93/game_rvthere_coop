import { FINISH_PAD, ROAD_WIDTH } from '../constants';
import type { BuiltCourse } from '../course';
import type { Box } from '../course';
import { add, rotate, vec3, type Vec3 } from '../math';

// The rental company's bay: the whole finish pad, which is longer than the finish box.
export function returnBay(course: BuiltCourse): Box {
  return { center: course.finish.center, halfExtents: vec3(ROAD_WIDTH / 2, course.finish.halfExtents.y, FINISH_PAD / 2), rot: course.finish.rot };
}

export function inBay(pos: Vec3, bay: Box): boolean {
  const q = bay.rot;
  const local = rotate({ x: -q.x, y: -q.y, z: -q.z, w: q.w }, vec3(pos.x - bay.center.x, 0, pos.z - bay.center.z));
  return Math.abs(local.x) <= bay.halfExtents.x && Math.abs(local.z) <= bay.halfExtents.z;
}

// m beyond the finish, where the glass of the terminal's front stands.
export const BAY_FRONT = 19;

// Saturday's road, shut behind the bay by the terminal's front. It is drawn by the client's own dressing.
export function withBayFront(course: BuiltCourse): BuiltCourse {
  const { center, halfExtents, rot } = course.finish;
  const at = add(center, rotate(rot, vec3(0, 0, -(BAY_FRONT + 0.25))));
  return { ...course, walls: [...course.walls, { center: at, halfExtents: vec3(15.2, halfExtents.y, 0.4), rot, unseen: true }] };
}
