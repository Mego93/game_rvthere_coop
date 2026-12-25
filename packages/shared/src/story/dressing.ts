import type { CharacterId } from '../characters';
import type { Vec3 } from '../math';

export const CLOTHES = Object.freeze(['top', 'trousers', 'jacket', 'shoeLeft', 'shoeRight'] as const);
export type ClothingKind = (typeof CLOTHES)[number];
export const SMALL_THINGS = Object.freeze(['sock', 'scarf', 'glove', 'sock2'] as const);
export type SmallKind = (typeof SMALL_THINGS)[number];
export type ThingKind = ClothingKind | SmallKind;

// `place` is an index of DRESSING_PLACES.
export type ThingAt = { place: number } | { floor: Vec3 } | { held: CharacterId } | { worn: CharacterId };
export interface Thing {
  owner: CharacterId;
  kind: ClothingKind;
  at: ThingAt;
}

export interface DressingView {
  left: number;
  // The minute has not begun: somebody is still loading.
  waiting: boolean;
  things: Thing[];
}
