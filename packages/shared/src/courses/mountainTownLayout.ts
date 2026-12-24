import { routeFrame } from '../corridor';
import type { Box, BuiltCourse } from '../course';
import { vec3 } from '../math';
import { yawQuat } from '../segments';

// The town at the foot of the mountain stage, in one place: what the client draws there, and what of it is solid.

// m along the road that it runs for.
export const TOWN_LENGTH = 320;
// m from the middle of the road: what is parked, the nearest a wall may stand to any stretch of it, and the unseen wall in front of the buildings.
export const PARKED_AT = 8.4;
const WALL_CLEAR = 9.5;
export const TOWN_BUILDING_LINE = 11.25;
const WALL_THICK = 0.6;
const WALL_HEIGHT = 6;
// m, where the first house of a side stands, and how far out the wall at each end of the line runs.
const WALL_FROM = 22;
const END_REACH = 19;
// m along the road kept open either side of a fuel stop on its side, and how far back the wall steps there, to the front of the stop's building.
const STOP_CLEAR = 12;
const STOP_LINE = 13;
const SHOP_APART = 150;

export interface TownItem {
  model: string;
  x: number;
  z: number;
  yaw: number;
  scale: number;
  tint?: number;
  // The box nobody passes through: metres across the road, along it and up.
  solid?: { across: number; along: number; high: number; heading: number };
}

// The unfinished houses, drawn apart: along the road, the side, the width, the storeys, and whether of brick.
export const TOWN_SHELLS: readonly (readonly [along: number, side: number, width: number, storeys: number, brick: boolean])[] = [
  [20, -1, 8, 2, false], [40, 1, 9, 2, false], [68, 1, 8, 3, true], [96, -1, 11, 3, true], [128, 1, 10, 2, false], [160, -1, 8, 2, false],
  [184, -1, 9, 3, false], [240, 1, 8, 2, true], [268, -1, 9, 2, true], [296, 1, 9, 3, false],
];
export const TOWN_SHELL_AT = 15.5;

type Item = [model: string, halfWide: number, halfDeep: number, tint?: number];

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

// Footprints of what is solid besides the buildings: across the road, along it, and height.
const SOLID: Record<string, readonly [number, number, number]> = {
  'decor.town.trike': [1.6, 3, 1.9],
  'decor.town.van': [2.2, 4.8, 2.2],
  'decor.town.minibus': [2.2, 5.2, 2.2],
  'decor.town.pickup': [2, 4.7, 1.8],
  'decor.car.hatchback': [2, 4, 1.6],
  'decor.car.taxi': [1.9, 4.6, 1.5],
  'decor.car.minicab': [1.8, 3.6, 1.7],
  'decor.moped': [0.8, 2, 1.2],
  'decor.stall': [2.6, 2.8, 2.6],
  'decor.street.crates': [1, 3.1, 0.6],
  'decor.street.bin': [0.6, 0.6, 1.1],
};

function stopsOf(road: BuiltCourse): { along: number; side: number }[] {
  const frame = routeFrame(road);
  return road.stops.map(({ zone }) => {
    const { along } = frame.nearest(zone.center.x, zone.center.z);
    const p = frame.pointAt(along);
    return { along, side: Math.sign((zone.center.x - p.x) * -p.tz + (zone.center.z - p.z) * p.tx) };
  });
}

export function mountainTownItems(road: BuiltCourse): TownItem[] {
  const frame = routeFrame(road);
  const random = seeded(0x7011);
  const out: TownItem[] = [];
  const stops = stopsOf(road);
  const atStop = (along: number, side: number, half: number) => stops.some((s) => s.side === side && Math.abs(s.along - along) < STOP_CLEAR + half);
  const spot = (along: number, lateral: number) => {
    const p = frame.pointAt(along);
    const x = p.x - p.tz * lateral;
    const z = p.z + p.tx * lateral;
    return { x, z, p };
  };
  // `heading` is the yaw of the road there, for a solid thing.
  const put = (model: string, x: number, z: number, yaw: number, scale = 1, tint?: number, heading?: number) => {
    const size = heading === undefined ? undefined : SOLID[model];
    out.push({ model, x, z, yaw, scale, ...(tint === undefined ? {} : { tint }), ...(size ? { solid: { across: size[0] * scale, along: size[1] * scale, high: size[2] * scale, heading: heading! } } : {}) });
  };
  const facing = (p: { tx: number; tz: number }, s: number) => Math.atan2(p.tz * s, -p.tx * s);

  const taken: { x: number; z: number; r: number }[] = TOWN_SHELLS.map(([along, side, width]) => ({ ...spot(along, side * TOWN_SHELL_AT), r: width * 0.75 }));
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
      const middle = along + wide;
      along += wide * 2 + gap();
      if (middle + wide > TOWN_LENGTH || (front < 20 && atStop(middle, s, wide))) continue;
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
  const vehicles: [string, number?][] = [['decor.town.trike'], ['decor.town.van'], ['decor.town.minibus'], ['decor.car.hatchback'], ['decor.town.pickup'], ['decor.moped'], ['decor.car.taxi'], ['decor.town.van'], ['decor.car.minicab'], ['decor.town.trike']];
  let n = 0;
  for (const s of [-1, 1]) {
    for (let a = 26 + random() * 10; a < TOWN_LENGTH - 6; a += 7 + random() * 13) {
      const [model] = vehicles[n % vehicles.length]!;
      const { x, z, p } = spot(a, s * (PARKED_AT + random() * 0.6));
      if (frame.nearest(x, z).d < PARKED_AT - 0.5 || atStop(a, s, 3)) continue;
      const along = Math.atan2(p.tx, p.tz) + (random() < 0.5 ? Math.PI : 0) + (random() - 0.5) * 0.12;
      const tint = model === 'decor.town.van' || model === 'decor.town.minibus' ? VANS[n % VANS.length] : undefined;
      put(model, x, z, model === 'decor.car.minicab' ? along + Math.PI / 2 : model === 'decor.town.minibus' ? along + Math.PI : along, 1, tint, Math.atan2(-p.tx, -p.tz));
      n++;
    }
  }

  // Stalls and their crates between the vehicles and the walls, people on the pavement, palms and olives in the gaps.
  const scatter = (count: number, near: number, far: number, pick: () => [string, number?]) => {
    for (const s of [-1, 1]) {
      for (let k = 0; k < count; k++) {
        const at = 12 + ((k + random()) / count) * (TOWN_LENGTH - 20);
        const { x, z, p } = spot(at, s * (near + random() * (far - near)));
        const [model, tint] = pick();
        if (frame.nearest(x, z).d < near - 0.5 || taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.r * 0.8) || atStop(at, s, 3)) continue;
        const person = model === 'decor.town.man' || model === 'decor.town.woman';
        put(model, x, z, person ? random() * Math.PI * 2 : facing(p, s) + (random() - 0.5) * 0.4, 0.92 + random() * 0.16, tint, Math.atan2(-p.tx, -p.tz));
      }
    }
  };
  const COATS = [0xffffff, 0x8d7b6a, 0x6a6f78, 0xb59a80, 0x70584c];
  scatter(9, 10.2, 11.2, () => (random() < 0.68 ? ['decor.stall'] : random() < 0.5 ? ['decor.street.crates'] : random() < 0.5 ? ['decor.street.crates'] : ['decor.street.bin']));
  scatter(17, 7, 10.5, () => [random() < 0.75 ? 'decor.town.man' : 'decor.town.woman', COATS[Math.floor(random() * COATS.length)]]);
  scatter(30, 10.5, 34, () => [random() < 0.3 ? 'decor.palm.tall' : random() < 0.4 ? 'decor.palm.young' : 'decor.tree.olive']);
  return out;
}

// The boxes of the town: the unseen wall along each side's building line with a short one across each end, and one box per solid thing that stands before it.
export function mountainTownBoxes(road: BuiltCourse): Box[] {
  const frame = routeFrame(road);
  const stops = stopsOf(road);
  const boxes: Box[] = [];
  const spot = (along: number, lateral: number) => {
    const p = frame.pointAt(along);
    return { x: p.x - p.tz * lateral, z: p.z + p.tx * lateral, y: frame.heightAtAlong(along) };
  };
  // A wall from a to b, run a little past both so that neighbours overlap.
  const wall = (a: ReturnType<typeof spot>, b: ReturnType<typeof spot>) => {
    const low = Math.min(a.y, b.y) - 1;
    const high = Math.max(a.y, b.y) + WALL_HEIGHT;
    boxes.push({
      center: vec3((a.x + b.x) / 2, (low + high) / 2, (a.z + b.z) / 2),
      halfExtents: vec3(WALL_THICK / 2, (high - low) / 2, Math.hypot(b.x - a.x, b.z - a.z) / 2 + WALL_THICK / 2),
      rot: yawQuat(Math.atan2(a.x - b.x, a.z - b.z)),
      unseen: true,
    });
  };
  for (const s of [-1, 1]) {
    const lateral = (along: number) => s * ((stops.some((stop) => stop.side === s && Math.abs(stop.along - along) < STOP_CLEAR) ? STOP_LINE : TOWN_BUILDING_LINE) + WALL_THICK / 2);
    const points: ReturnType<typeof spot>[] = [];
    for (let along = WALL_FROM; along < TOWN_LENGTH + 2; along += 2) points.push(spot(Math.min(along, TOWN_LENGTH), lateral(Math.min(along, TOWN_LENGTH))));
    // Points on one straight line make one box.
    let first = 0;
    const heading = (k: number) => Math.atan2(points[k + 1]!.x - points[k]!.x, points[k + 1]!.z - points[k]!.z);
    for (let k = 1; k < points.length; k++) {
      if (k + 1 < points.length && Math.abs(Math.sin(heading(k) - heading(first))) < 0.01 && Math.abs(points[k + 1]!.y - points[k]!.y - (points[first + 1]!.y - points[first]!.y)) < 0.05) continue;
      wall(points[first]!, points[k]!);
      first = k;
    }
    for (const along of [WALL_FROM, TOWN_LENGTH]) wall(spot(along, lateral(along)), spot(along, s * END_REACH));
  }
  for (const item of mountainTownItems(road)) {
    if (!item.solid) continue;
    const near = frame.nearest(item.x, item.z);
    if (near.d > TOWN_BUILDING_LINE) continue;
    const { across, along, high, heading } = item.solid;
    const y = frame.heightAtAlong(near.along);
    boxes.push({ center: vec3(item.x, y + high / 2 - 0.25, item.z), halfExtents: vec3(across / 2, high / 2 + 0.25, along / 2), rot: yawQuat(heading), unseen: true });
  }
  return boxes;
}
