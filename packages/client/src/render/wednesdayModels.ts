import type { ModelEntry } from './modelManifest';

// Wednesday's own models and their longest side in metres; near/ and phone/ hold each under one name.
export const WEDNESDAY_SIZES = {
  teapot: 0.35,
  'tea-tray': 0.55,
  pizza: 0.42,
  banana: 3.2,
  umbrella: 1.15,
  'delivery-scooter': 1.9,
  'fruit-cart': 2.3,
} as const;

export type WednesdayModel = keyof typeof WEDNESDAY_SIZES;

export const WEDNESDAY_MODEL_NAMES = Object.keys(WEDNESDAY_SIZES) as WednesdayModel[];

export const WEDNESDAY_MODELS = Object.fromEntries(
  WEDNESDAY_MODEL_NAMES.map((name) => [`wed.${name}`, { file: `wednesday/near/${name}.glb`, phone: `wednesday/phone/${name}.glb`, targetSize: WEDNESDAY_SIZES[name], pack: 'wednesday' }]),
) as Record<`wed.${WednesdayModel}`, ModelEntry>;

export const VILLA_MORNING_KEYS = ['wed.teapot', 'wed.tea-tray', 'wed.pizza', 'wed.umbrella'] as const;
