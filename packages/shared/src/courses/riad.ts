import type { BuiltCourse } from '../course';
import { IDENTITY, deepFreeze, vec3 } from '../math';
import { buildRoom } from './palais';
import { RIAD_BOUNDS, RIAD_FLOORS, RIAD_SOLIDS, RIAD_START, RIAD_TABLES, RIAD_TEA } from './riadLayout';

const { x0, x1, z0, z1 } = RIAD_BOUNDS;
const room = buildRoom('riad', 'Riad Aïe Aïe', RIAD_FLOORS, RIAD_SOLIDS, RIAD_START, { center: vec3((x0 + x1) / 2, 2, (z0 + z1) / 2), halfExtents: vec3((x1 - x0) / 2, 4, (z1 - z0) / 2), rot: IDENTITY });

export const riad: BuiltCourse = deepFreeze({ ...room, riad: { tables: [...RIAD_TABLES], tea: [...RIAD_TEA] } });
