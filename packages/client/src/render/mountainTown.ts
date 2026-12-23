import { mountainTownItems, type BuiltCourse } from '@lodgy/shared';
import type { DecorPlacement } from './decorScatter';
import type { ModelKey } from './modelManifest';
import { landHeight, surfaceYAt } from './terrain';

// The town at the foot of the climb as it is drawn; its layout and what of it is solid are in shared.
export function mountainTown(course: BuiltCourse): DecorPlacement[] {
  return mountainTownItems(course).map(({ model, x, z, yaw, scale, tint }) => ({ model: model as ModelKey, x, y: surfaceYAt(course, x, z) ?? landHeight(course, x, z), z, yaw, scale, ...(tint === undefined ? {} : { tint }) }));
}
