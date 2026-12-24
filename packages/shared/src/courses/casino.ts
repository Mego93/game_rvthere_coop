import type { BuiltCourse } from '../course';
import { IDENTITY, vec3 } from '../math';
import { CASINO_BOUNDS, CASINO_FLOORS, CASINO_SOLIDS, CASINO_START } from './casinoLayout';
import { buildRoom } from './palais';

const { x0, x1, z0, z1 } = CASINO_BOUNDS;
export const casino: BuiltCourse = buildRoom('casino', 'Casino Thé à la Menthe', CASINO_FLOORS, CASINO_SOLIDS, CASINO_START, { center: vec3((x0 + x1) / 2, 2, (z0 + z1) / 2), halfExtents: vec3((x1 - x0) / 2, 4, (z1 - z0) / 2), rot: IDENTITY });
