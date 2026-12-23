import { routeFrame, type BuiltCourse } from '@lodgy/shared';
import { SHOP_APART, type DecorPlacement } from './decorScatter';
import type { ModelKey } from './modelManifest';
import { landHeight, surfaceYAt } from './terrain';

// The town at the foot of the climb, as the road through it is: houses and shops close to the pavement in uneven rows, vehicles drawn up along it, stalls, people, palms and olives. Drawing only.

// m along the road that it runs for.
export const TOWN_LENGTH = 320;
// m from the middle of the road: what is parked, and the nearest a wall may stand to any stretch of it.
export const PARKED_AT = 8.4;
const WALL_CLEAR = 9.5;

type Item = [model: ModelKey, halfWide: number, halfDeep: number, tint?: number];

// Width along the road and depth away from it, of a model turned to the road.
const FRONT: Item[] = [
  ['decor.house.mountainA', 5.3, 3.9], ['decor.building.shopA', 3.4, 2.9], ['decor.house.mountainB', 4.3, 3.4, 0xc9b8b0],
  ['decor.building.shopB', 3, 2.6, 0xd8b4a4], ['decor.building.modernA', 7.3, 5, 0xc79080], ['decor.building.shopC', 3.8, 2.9, 0xbfbdb8],
  ['decor.town.brick', 12.1, 3.7], ['decor.house.mountainC', 4.7, 3.7, 0xbcb6ae], ['decor.building.shopA', 3.4, 2.9, 0xe0a090], ['decor.house.mountainA', 5.3, 3.9, 0xe8c8a8],
];
const BACK: Item[] = [
  ['decor.building.modernA', 7.3, 5, 0xc79888], ['decor.town.brick', 12.1, 3.7, 0xc9bdb5], ['decor.building.modernA', 7.3, 5, 0xbab7b0], ['decor.house.mountainA', 5.3, 3.9], ['decor.house.mountainB', 4.3, 3.4, 0xd8c0b0],
];
const VANS = [0xf2f0e8, 0x4f9a6c, 0xf2f0e8, 0xb8382c];

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Where the unfinished houses stand, drawn apart: along the road, the side, the width, the storeys, and whether of brick.
export const SHELLS: readonly (readonly [along: number, side: number, width: number, storeys: number, brick: boolean])[] = [
  [20, -1, 8, 2, false], [40, 1, 9, 2, false], [68, 1, 8, 3, true], [96, -1, 11, 3, true], [128, 1, 10, 2, false], [160, -1, 8, 2, false],
  [184, -1, 9, 3, false], [210, 1, 10, 3, false], [240, 1, 8, 2, true], [268, -1, 9, 2, true], [296, 1, 9, 3, false],
];
const SHELL_AT = 15.5;

export function mountainTown(course: BuiltCourse): DecorPlacement[] {
  const frame = routeFrame(course);
  const random = seeded(0x7011);
  const out: DecorPlacement[] = [];
  const spot = (along: number, lateral: number) => {
    const p = frame.pointAt(along);
    const x = p.x - p.tz * lateral;
    const z = p.z + p.tx * lateral;
    return { x, z, p };
  };
  // `turn` is the yaw beyond facing the road (a building) or running along it (a vehicle).
  const put = (model: ModelKey, x: number, z: number, yaw: number, scale = 1, tint?: number) => {
    out.push({ model, x, y: surfaceYAt(course, x, z) ?? landHeight(course, x, z), z, yaw, scale, ...(tint === undefined ? {} : { tint }) });
  };
  const facing = (p: { tx: number; tz: number }, s: number) => Math.atan2(p.tz * s, -p.tx * s);

  const taken: { x: number; z: number; r: number }[] = SHELLS.map(([along, side, width]) => ({ ...spot(along, side * SHELL_AT), r: width * 0.75 }));
  const row = (s: number, from: number, items: Item[], front: number, gap: () => number) => {
    let along = from;
    for (let k = Math.floor(random() * items.length); along < TOWN_LENGTH; k++) {
      let [model, wide, deep, tint] = items[k % items.length]!;
      let { x, z, p } = spot(along + wide, s * (front + deep + random() * 1.2));
      // A shop sign is never seen twice close by: a house stands there instead.
      if (model.startsWith('decor.building.shop') && out.some((o) => o.model === model && Math.hypot(o.x - x, o.z - z) < SHOP_APART)) {
        [model, wide, deep, tint] = ['decor.house.mountainB', 4.3, 3.4, tint ?? 0xd9a68c];
        ({ x, z, p } = spot(along + wide, s * (front + deep + random() * 1.2)));
      }
      along += wide * 2 + gap();
      const r = Math.hypot(wide, deep) * 0.8;
      // The road winds: a wall keeps off every stretch of it, and off its neighbours.
      if (frame.nearest(x, z).d < WALL_CLEAR + Math.min(wide, deep) || taken.some((t) => Math.hypot(t.x - x, t.z - z) < (t.r + r) * 0.75)) continue;
      taken.push({ x, z, r });
      put(model, x, z, facing(p, s), 0.95 + random() * 0.1, tint);
    }
  };
  for (const s of [-1, 1]) {
    row(s, 22, FRONT, 11.5, () => random() * 2.5);
    row(s, 30, BACK, 24, () => 2 + random() * 7);
  }

  // Parked along the pavement, noses either way; the minicab's length runs along its own x.
  const vehicles: [ModelKey, number?][] = [['decor.town.trike'], ['decor.town.van'], ['decor.town.minibus'], ['decor.car.hatchback'], ['decor.town.pickup'], ['decor.moped'], ['decor.car.taxi'], ['decor.town.van'], ['decor.car.minicab'], ['decor.town.trike']];
  let n = 0;
  for (const s of [-1, 1]) {
    for (let a = 26 + random() * 10; a < TOWN_LENGTH - 6; a += 7 + random() * 13) {
      const [model] = vehicles[n % vehicles.length]!;
      const { x, z, p } = spot(a, s * (PARKED_AT + random() * 0.6));
      if (frame.nearest(x, z).d < PARKED_AT - 0.5) continue;
      const along = Math.atan2(p.tx, p.tz) + (random() < 0.5 ? Math.PI : 0) + (random() - 0.5) * 0.12;
      const tint = model === 'decor.town.van' || model === 'decor.town.minibus' ? VANS[n % VANS.length] : undefined;
      put(model, x, z, model === 'decor.car.minicab' ? along + Math.PI / 2 : model === 'decor.town.minibus' ? along + Math.PI : along, 1, tint);
      n++;
    }
  }

  // Stalls and their crates between the vehicles and the walls, people on the pavement, palms and olives in the gaps.
  const scatter = (count: number, near: number, far: number, pick: () => [ModelKey, number?]) => {
    for (const s of [-1, 1]) {
      for (let k = 0; k < count; k++) {
        const { x, z, p } = spot(12 + ((k + random()) / count) * (TOWN_LENGTH - 20), s * (near + random() * (far - near)));
        const [model, tint] = pick();
        if (frame.nearest(x, z).d < near - 0.5 || taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.r * 0.8)) continue;
        const person = model === 'decor.town.man' || model === 'decor.town.woman';
        put(model, x, z, person ? random() * Math.PI * 2 : facing(p, s) + (random() - 0.5) * 0.4, 0.92 + random() * 0.16, tint);
      }
    }
  };
  const COATS = [0xffffff, 0x8d7b6a, 0x6a6f78, 0xb59a80, 0x70584c];
  scatter(9, 10.2, 11.2, () => (random() < 0.55 ? ['decor.stall'] : random() < 0.5 ? ['decor.street.crates'] : random() < 0.5 ? ['decor.street.crates'] : ['decor.street.bin']));
  scatter(17, 7, 10.5, () => [random() < 0.75 ? 'decor.town.man' : 'decor.town.woman', COATS[Math.floor(random() * COATS.length)]]);
  scatter(30, 10.5, 34, () => [random() < 0.3 ? 'decor.palm.tall' : random() < 0.4 ? 'decor.palm.young' : 'decor.tree.olive']);
  return out;
}
