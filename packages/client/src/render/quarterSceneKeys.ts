import type { ModelKey } from './modelManifest';
import { QUARTER_MODEL_NAMES } from './quarterModels';

// What the quarter fetches: its own models, and what the game ships already.
export const QUARTER_SCENE_KEYS: ModelKey[] = [
  ...QUARTER_MODEL_NAMES.map((name) => `quarter.${name}` as const),
  'airport.palmTall', 'airport.palmSlim', 'decor.tree.olive', 'decor.tree.poplarA', 'decor.broadleaf', 'decor.bush.sage', 'decor.moped',
  'decor.works.barrier', 'decor.works.cone', 'decor.works.light', 'decor.works.gravel', 'decor.works.digger',
];
