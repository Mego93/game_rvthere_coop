import { CASINO_SOLIDS, PALAIS_SOLIDS, casino, casinoFloorAt, palais, palaisFloorAt } from '@lodgy/shared';
import { expect, test } from 'vitest';
import { CASINO_MODELS } from './casinoModels';
import { createCasinoScene } from './casinoScene';
import { PALAIS_MODELS } from './palaisModels';
import { createPalaisScene } from './palaisScene';
import { bare, readRoomModels, strays } from './palaisTestHelper';

// A file of its own, because the models that were read first stay for the whole page.
test('T1: with the phone files too, both places are drawn to their boxes', async () => {
  await readRoomModels({ ...PALAIS_MODELS, ...CASINO_MODELS }, true);
  const restaurant = createPalaisScene(palais, { lite: true });
  expect(strays(restaurant.group, PALAIS_SOLIDS, palaisFloorAt, 0.1).slice(0, 12)).toEqual([]);
  expect(bare(restaurant.group, PALAIS_SOLIDS, palaisFloorAt, 0.85)).toEqual([]);
  restaurant.dispose();
  const room = createCasinoScene(casino, { lite: true });
  expect(strays(room.group, CASINO_SOLIDS, casinoFloorAt, 0.1).slice(0, 12)).toEqual([]);
  expect(bare(room.group, CASINO_SOLIDS, casinoFloorAt, 0.85)).toEqual([]);
  room.dispose();
}, 60_000);
