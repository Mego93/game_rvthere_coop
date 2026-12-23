import type { ModelEntry } from './modelManifest';

// The souk's own models and their longest side in metres; near/ and phone/ hold each under one name.
export const SOUK_SIZES = {
  babouche: 0.28,
  sneaker: 0.34,
  satchel: 0.46,
  'shoulder-bag': 0.8,
  
  sack: 0.62,
  teapot: 0.373,
  'copper-pot': 0.31,
  'coffee-pot': 0.34,
  pottery: 0.89,
  'jewel-bust': 0.42,
  watch: 0.24,
  perfume: 0.16,
  mannequin: 1.45,
  'dress-form': 1.55,
  'sewing-machine': 0.52,
  cat: 0.55,
  'cat-asleep': 0.6,
  bicycle: 1.7,
  'juice-cart': 2,
  
  'basket-tall': 0.5,
  fez: 0.22,
} as const;

export type SoukModel = keyof typeof SOUK_SIZES;

export const SOUK_MODEL_NAMES = Object.keys(SOUK_SIZES) as SoukModel[];

export const SOUK_MODELS = Object.fromEntries(
  SOUK_MODEL_NAMES.map((name) => [`souk.${name}`, { file: `souk/near/${name}.glb`, phone: `souk/phone/${name}.glb`, targetSize: SOUK_SIZES[name], pack: 'souk' }]),
) as Record<`souk.${SoukModel}`, ModelEntry>;
