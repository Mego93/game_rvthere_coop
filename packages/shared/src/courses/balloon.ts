import type { BuiltCourse } from '../course';
import { IDENTITY, deepFreeze, vec3 } from '../math';
import { buildRoom } from './palais';

// The sky: what is stood on is put in by balloonBodies.ts, so there is no floor round the origin.
export const balloon: BuiltCourse = deepFreeze({
  ...buildRoom('balloon', 'The balloon', [], [], { x: 0, y: 0.02, z: 0, yaw: 0 }, { center: vec3(0, 2, 0), halfExtents: vec3(30, 20, 30), rot: IDENTITY }),
  killPlaneY: -60,
});
