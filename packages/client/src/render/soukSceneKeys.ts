import type { ModelKey } from './modelManifest';
import { SOUK_MODEL_NAMES } from './soukModels';

// What the souk fetches: its own models, and four the game ships already.
export const SOUK_SCENE_KEYS: ModelKey[] = [...SOUK_MODEL_NAMES.map((name) => `souk.${name}` as const), 'villa.atm', 'villa.laptop', 'decor.moped', 'airport.palmTall'];
