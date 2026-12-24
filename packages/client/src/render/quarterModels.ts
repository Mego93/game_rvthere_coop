import type { ModelEntry } from './modelManifest';

// The quarter's own models and their longest side in metres; near/ and phone/ hold each under one name.
export const QUARTER_SIZES = {
  coupe: 4.3,
  limousine: 5.3,
  carriage: 5.6,
  tower: 62,
  'car-compact': 3.7,
  'car-sedan': 4.5,
  'car-hatch': 4.1,
  'car-suv': 4.7,
  'car-wagon': 4.6,
  'car-minivan': 4.9,
} as const;

export type QuarterModel = keyof typeof QUARTER_SIZES;

export const QUARTER_MODEL_NAMES = Object.keys(QUARTER_SIZES) as QuarterModel[];

export const QUARTER_MODELS = Object.fromEntries(
  QUARTER_MODEL_NAMES.map((name) => [`quarter.${name}`, { file: `quarter/near/${name}.glb`, phone: `quarter/phone/${name}.glb`, targetSize: QUARTER_SIZES[name], pack: 'quarter' }]),
) as Record<`quarter.${QuarterModel}`, ModelEntry>;
