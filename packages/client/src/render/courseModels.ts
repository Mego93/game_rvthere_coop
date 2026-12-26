import type { DecorPlacement } from './decorScatter';
import type { ModelKey } from './modelManifest';
import { QUARTER_SCENE_KEYS } from './quarterSceneKeys';
import { SOUK_SCENE_KEYS } from './soukSceneKeys';
import { VILLA_MORNING_KEYS } from './wednesdayModels';
import { NEIGHBOURS, OLIVES, OUTSIDE_PALMS, PALMS, PHONE_SKIPS, PLACEMENTS, SHADE_TREES, SHRUBS } from './villaLayout';

// Scenery is fetched for the course that draws it; everything else comes with the page.
export const isCourseModel = (key: ModelKey): boolean => key.startsWith('decor.') || key.startsWith('villa.') || key.startsWith('souk.') || key.startsWith('quarter.') || key.startsWith('wed.');

// What the mountain's far land is planted and built with.
export const SCENERY_MODELS: readonly ModelKey[] = ['decor.tree.olive', 'decor.tree.poplarA', 'decor.pine', 'decor.house.mountainA', 'decor.house.mountainC', 'decor.house.mountainB'];
// What the camp and the villa stand outside their walls, beside the scattered decor.
const SCENE_KEYS: Record<string, ModelKey[]> = {
  mountain: [...SCENERY_MODELS],
  camp: (['camel', 'camp.tent', 'camp.firePit', 'camp.firewood', 'camp.jarTall', 'camp.jarVase', 'camp.sack', 'camp.handcart', 'camp.rugA', 'camp.rugB', 'camp.cushionRed', 'camp.cushionTeal', 'camp.lantern', 'street.well'] as const).map((name): ModelKey => `decor.${name}`),
  villa: [...PLACEMENTS, { key: 'villa.gardenLight' as const }, ...PALMS, ...OUTSIDE_PALMS, ...SHRUBS, ...NEIGHBOURS].map((item) => item.key).concat(OLIVES.length > 0 ? ['decor.tree.olive'] : [], SHADE_TREES.length > 0 ? ['decor.broadleaf'] : [], VILLA_MORNING_KEYS),
  souk: SOUK_SCENE_KEYS,
  quarter: QUARTER_SCENE_KEYS,
  // Wednesday's way: the quarter without its roadworks, and what the rain and the blockages bring.
  jam: [...QUARTER_SCENE_KEYS.filter((key) => !key.startsWith('decor.works.')), 'decor.stall', 'wed.banana', 'wed.umbrella', 'wed.delivery-scooter', 'wed.fruit-cart'],
  riad: ['wed.banana', 'decor.tree.olive'],
  // Friday's lanes: the six that wait and the olives.
  lanes: [
    'airport.minibus', 'airport.taxi', 'decor.town.van', 'decor.town.pickup', 'decor.tree.olive',
    'decor.cactus.pear', 'decor.camp.jarTall', 'decor.camp.jarVase', 'decor.camp.sack', 'decor.camp.handcart', 'decor.moped', 'souk.bicycle', 'souk.pottery', 'souk.cat-asleep',
  ],
  'storm-home': ['decor.palm.tall', 'decor.palm.slim', 'decor.palm.pair'],
  primegolf: ['decor.golf.sofa', 'decor.golf.bar', 'decor.golf.stool', 'decor.golf.highTable', 'decor.golf.lamp', 'decor.house.ochreA', 'decor.house.ochreC', 'decor.house.mountainB', 'decor.tree.olive', 'decor.tree.poplarA'],
};

export function courseModelKeys(courseId: string, placements: readonly DecorPlacement[], light = false): ModelKey[] {
  const scene = (SCENE_KEYS[courseId] ?? []).filter((key) => !light || !PHONE_SKIPS.has(key));
  return [...new Set([...placements.map((placement) => placement.model), ...scene])];
}

// Phones and software GL draw one kind where the full game has two or three alike: fewer draw calls and fewer files.
const LIGHT_STAND_INS: Partial<Record<ModelKey, ModelKey>> = {
  'decor.bush.thorn': 'decor.bush.sage', 'decor.bush.dry': 'decor.bush.sage', 'decor.grass.green': 'decor.grass.dry', 'decor.grass.poppy': 'decor.grass.dry', 'decor.grass.tall': 'decor.grass.dry',
  'decor.stone.b': 'decor.stone.a', 'decor.rock.boulderB': 'decor.rock.boulderA', 'decor.rock.boulderC': 'decor.rock.boulderA', 'decor.rock.groupB': 'decor.rock.groupA',
  'decor.tree.poplarB': 'decor.tree.poplarA', 'decor.tree.acaciaB': 'decor.tree.acaciaA', 'decor.cliff.b': 'decor.cliff.a', 'decor.cliff.c': 'decor.cliff.a',
  'decor.house.ochreC': 'decor.house.ochreA', 'decor.house.ochreD': 'decor.house.ochreB', 'decor.house.ochreE': 'decor.house.ochreB', 'decor.house.mountainC': 'decor.house.mountainA',
  'decor.building.shopC': 'decor.building.shopA', 'decor.crop.alfalfa': 'decor.crop.wheat', 'decor.crop.maize': 'decor.crop.wheat', 'decor.street.well': 'decor.street.crates', 'decor.car.minicab': 'decor.car.hatchback',
  // The mountain town makes do with files the page already has.
  'decor.town.man': 'decor.town.woman', 'decor.town.brick': 'decor.building.modernA', 'decor.town.pickup': 'decor.car.hatchback', 'decor.town.van': 'decor.town.minibus',
};

export function forDevice(placements: readonly DecorPlacement[], light: boolean): readonly DecorPlacement[] {
  if (!light) return placements;
  return placements.map((p) => {
    const model = LIGHT_STAND_INS[p.model];
    return model ? { ...p, model } : p;
  });
}
