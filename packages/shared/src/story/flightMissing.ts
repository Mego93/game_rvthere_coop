import { CHARACTER_IDS, type CharacterId } from '../characters';
import type { ThingKind } from './dressing';
import type { MissingThing } from './flight';
import type { Garment } from './flightConstants';

export const GARMENT_OF: Readonly<Record<ThingKind, Garment>> = Object.freeze({
  top: 'top', trousers: 'trousers', jacket: 'jacket', shoeLeft: 'leftShoe', shoeRight: 'rightShoe', sock: 'sock', scarf: 'scarf', glove: 'glove', sock2: 'secondSock',
});

export const flightMissing = (missing: Partial<Record<CharacterId, ThingKind[]>>): MissingThing[] =>
  CHARACTER_IDS.flatMap((owner) => (missing[owner] ?? []).map((kind) => ({ id: `${owner}-${GARMENT_OF[kind]}`, owner, garment: GARMENT_OF[kind] })));
