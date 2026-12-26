import type { PictureId } from '../../../../shared/src/story/homeward/types';
import type { ModelKey } from '../modelManifest';
import type { WeekSet } from './weekCommon';
import { INDOOR } from './weekIndoor';
import { OUTDOOR } from './weekOutdoor';

export const WEEK_SET_MODELS: readonly ModelKey[] = [
  'vehicle.lodgy.real', 'vehicle.buggy', 'vehicle.buggy.phone', 'airport.palmTall', 'airport.palmSlim', 'airport.palmPair', 'airport.cafeSet', 'airport.suitcaseRolling', 'airport.suitcaseStack', 'airport.luggageTrolley',
  'airport.planterUrn', 'backdrop.peaks', 'backdrop.massif', 'backdrop.minaret', 'golf.driver', 'golf.ball', 'item.tajine',
  // not in the page's preload: fetched with loadModels
  'decor.camel', 'decor.tree.olive', 'decor.camp.lantern', 'villa.lounger', 'villa.monstera', 'villa.cornerSofa', 'souk.pottery', 'souk.dress-form', 'souk.basket-tall', 'souk.satchel',
];

export const SETS: Readonly<Record<PictureId, WeekSet>> = { ...INDOOR, ...OUTDOOR };
