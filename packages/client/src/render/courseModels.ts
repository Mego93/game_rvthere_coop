import { OUTSIDE } from './campLayout';
import type { DecorPlacement } from './decorScatter';
import type { ModelKey } from './modelManifest';
import { PALMS } from './villaLayout';

// Scenery is fetched for the course that draws it; everything else comes with the page.
export const isCourseModel = (key: ModelKey): boolean => key.startsWith('decor.');

// What the camp and the villa stand outside their walls, beside the scattered decor.
const SCENE_KEYS: Record<string, ModelKey[]> = {
  camp: ['decor.tent', 'decor.camel', ...OUTSIDE.map((item) => item.key as ModelKey)],
  villa: ['decor.broadleaf', ...PALMS.map((palm) => palm.key)],
};

export function courseModelKeys(courseId: string, placements: readonly DecorPlacement[]): ModelKey[] {
  return [...new Set([...placements.map((placement) => placement.model), ...(SCENE_KEYS[courseId] ?? [])])];
}
