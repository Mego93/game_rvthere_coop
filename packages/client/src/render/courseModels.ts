import { OUTSIDE } from './campLayout';
import type { DecorPlacement } from './decorScatter';
import type { ModelKey } from './modelManifest';
import { PALMS } from './villaLayout';

// Scenery is fetched for the course that draws it; everything else comes with the page.
export const isCourseModel = (key: ModelKey): boolean => key.startsWith('decor.');

// What the camp and the villa stand outside their walls, beside the scattered decor.
const SCENE_KEYS: Record<string, ModelKey[]> = {
  camp: [
    ...(['camel', 'camp.tent', 'camp.firePit', 'camp.firewood', 'camp.jarTall', 'camp.jarVase', 'camp.jars', 'camp.sack', 'camp.handcart', 'camp.stoneWall', 'camp.rugA', 'camp.rugB', 'camp.cushionRed', 'camp.cushionTeal', 'camp.lantern', 'street.well'] as const).map((name): ModelKey => `decor.${name}`),
    ...OUTSIDE.map((item) => item.key as ModelKey),
  ],
  villa: ['decor.broadleaf', ...PALMS.map((palm) => palm.key)],
};

export function courseModelKeys(courseId: string, placements: readonly DecorPlacement[]): ModelKey[] {
  return [...new Set([...placements.map((placement) => placement.model), ...(SCENE_KEYS[courseId] ?? [])])];
}

// Phones and software GL draw one kind where the full game has two or three alike: fewer draw calls and fewer files.
const LIGHT_STAND_INS: Partial<Record<ModelKey, ModelKey>> = {
  'decor.bush.thorn': 'decor.bush.sage', 'decor.bush.dry': 'decor.bush.sage', 'decor.grass.green': 'decor.grass.dry', 'decor.grass.poppy': 'decor.grass.dry', 'decor.grass.tall': 'decor.grass.dry',
  'decor.stone.b': 'decor.stone.a', 'decor.rock.boulderB': 'decor.rock.boulderA', 'decor.rock.boulderC': 'decor.rock.boulderA', 'decor.rock.groupB': 'decor.rock.groupA',
  'decor.tree.poplarB': 'decor.tree.poplarA', 'decor.tree.acaciaB': 'decor.tree.acaciaA', 'decor.cliff.b': 'decor.cliff.a', 'decor.cliff.c': 'decor.cliff.a',
  'decor.house.ochreC': 'decor.house.ochreA', 'decor.house.ochreD': 'decor.house.ochreB', 'decor.house.ochreE': 'decor.house.ochreB', 'decor.house.mountainC': 'decor.house.mountainA',
  'decor.building.shopC': 'decor.building.shopA', 'decor.crop.alfalfa': 'decor.crop.wheat', 'decor.crop.maize': 'decor.crop.wheat', 'decor.street.well': 'decor.street.crates', 'decor.car.minicab': 'decor.car.hatchback',
};

export function forDevice(placements: readonly DecorPlacement[], light: boolean): readonly DecorPlacement[] {
  if (!light) return placements;
  return placements.map((p) => {
    const model = LIGHT_STAND_INS[p.model];
    return model ? { ...p, model } : p;
  });
}
