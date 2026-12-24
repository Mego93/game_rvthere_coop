import { routeFrame, TOWN_LENGTH, type BuiltCourse } from '@lodgy/shared';
import type { DecorPlacement } from './decorScatter';
import { SOLID_FROM } from './dressing';
import type { ModelKey } from './modelManifest';
import { mountainLand } from './mountainLand';
import { noise2 } from './mountainRelief';
import { landHeight, surfaceYAt } from './terrain';

// The growth beside the mountain road, with the race kit's own trees: olive groves on the valley side, pines and junipers in the folds and on the crests of the red earth, and a rosemary hedge at the kasbah end.

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function mountainPlants(course: BuiltCourse): DecorPlacement[] {
  const frame = routeFrame(course);
  const land = mountainLand(course);
  const random = seeded(0x0a71a5);
  const out: DecorPlacement[] = [];
  const drawn = (x: number, z: number) => land.drawn(x, z, landHeight(course, x, z));
  // On or beside a face.
  const sheer = (x: number, z: number, ground: number): boolean =>
    Math.abs(landHeight(course, x + 5, z) - ground) > 4 || Math.abs(landHeight(course, x - 5, z) - ground) > 4 || Math.abs(landHeight(course, x, z + 5) - ground) > 4 || Math.abs(landHeight(course, x, z - 5) - ground) > 4;
  const put = (model: ModelKey, x: number, y: number, z: number, scale: number, tint?: number) => {
    out.push({ model, x, y, z, yaw: random() * Math.PI * 2, scale, ...(tint === undefined ? {} : { tint }) });
  };
  for (let a = 20; a < frame.total; a += 7) {
    const p = frame.pointAt(a);
    for (const s of [-1, 1]) {
      const lateral = 33 + random() * 75;
      const x = p.x - p.tz * lateral * s;
      const z = p.z + p.tx * lateral * s;
      const valley = land.side(x, z) > 0.15;
      if (a < TOWN_LENGTH && lateral < 40) continue;
      // In clumps, with bare red earth between.
      if (noise2(x / 34, z / 34) < (valley ? 0.12 : 0.42)) continue;
      for (let k = 0; k < (valley ? 6 : 4); k++) {
        const cx = x + (random() - 0.5) * 16;
        const cz = z + (random() - 0.5) * 16;
        if (frame.nearest(cx, cz).d < 33) continue;
        const y = drawn(cx, cz);
        // Not on a face, which is shaped sideways and would leave it in the air.
        const ground = landHeight(course, cx, cz);
        if (Math.abs(y - ground) > 0.6 || sheer(cx, cz, ground)) continue;
        if (valley) put('decor.tree.olive', cx, y - 0.2, cz, 0.9 + random() * 0.5);
        else if (random() < 0.6) put('decor.pine', cx, y - 0.3, cz, 0.35 + random() * 0.4);
        else put('decor.tree.olive', cx, y - 0.2, cz, 0.7 + random() * 0.4, 0xc4ccc0);
      }
    }
  }
  // Tufts of scrub over the flats, so that the earth between is never bare for long.
  for (let a = TOWN_LENGTH; a < frame.total; a += 9) {
    const p = frame.pointAt(a);
    for (const s of [-1, 1]) {
      const lateral = 15 + random() * 30;
      const x = p.x - p.tz * lateral * s;
      const z = p.z + p.tx * lateral * s;
      for (let k = 0; k < 4; k++) {
        const cx = x + (random() - 0.5) * 8;
        const cz = z + (random() - 0.5) * 8;
        const ground = landHeight(course, cx, cz);
        if (frame.nearest(cx, cz).d < 13 || Math.abs(drawn(cx, cz) - ground) > 0.3 || sheer(cx, cz, ground)) continue;
        put(random() < 0.55 ? 'decor.bush.sage' : 'decor.grass.dry', cx, ground - 0.05, cz, 0.8 + random() * 0.6);
      }
    }
  }
  // The crests: trees and scrub just back from the edge of a face, so that its top is not a ruled line.
  for (let a = TOWN_LENGTH; a < frame.total; a += 2.5) {
    const p = frame.pointAt(a);
    for (const s of [-1, 1]) {
      for (let lateral = 22; lateral < 80; lateral += 3) {
        const x = p.x - p.tz * lateral * s;
        const z = p.z + p.tx * lateral * s;
        const y = drawn(x, z);
        if (y - drawn(p.x - p.tz * (lateral - 8) * s, p.z + p.tx * (lateral - 8) * s) < 6) continue;
        const back = lateral + 3 + random() * 4;
        const cx = p.x - p.tz * back * s + (random() - 0.5) * 3;
        const cz = p.z + p.tx * back * s + (random() - 0.5) * 3;
        const ground = landHeight(course, cx, cz);
        const top = drawn(cx, cz);
        if (frame.nearest(cx, cz).d < 22 || Math.abs(top - ground) > 0.6 || sheer(cx, cz, ground) || noise2(cx / 17, cz / 17) < 0.3) break;
        // Trees keep the same distance from the road as everywhere else.
        const roll = frame.nearest(cx, cz).d < SOLID_FROM ? 1 : random();
        if (roll < 0.2) put('decor.pine', cx, top - 0.3, cz, 0.25 + random() * 0.4);
        else if (roll < 0.45) put('decor.tree.olive', cx, top - 0.2, cz, 0.5 + random() * 0.4);
        else put('decor.bush.sage', cx, top - 0.1, cz, 1 + random() * 0.6);
        break;
      }
    }
  }
  // The hedge: three staggered rows of soft grey-green tufts along the valley side of the last straight.
  const end = frame.pointAt(frame.total - 70);
  const side = land.side(end.x - end.tz * 60, end.z + end.tx * 60) >= land.side(end.x + end.tz * 60, end.z - end.tx * 60) ? 1 : -1;
  for (let a = frame.total - 110; a < frame.total - 25; a += 1.05) {
    for (let row = 0; row < 3; row++) {
      // Each tuft its own size and a little out of line, so that it is a hedge and not a wall.
      const p = frame.pointAt(a + (random() - 0.5) * 0.9);
      const lateral = 9.05 + row * 0.6 + random() * 0.7;
      const x = p.x - p.tz * lateral * side;
      const z = p.z + p.tx * lateral * side;
      const y = surfaceYAt(course, x, z) ?? landHeight(course, x, z);
      const size = 0.45 + random() ** 1.5 * 0.9;
      if (random() < 0.28) put('decor.grass.tall', x, y, z, Math.min(1.5, size * 1.3), 0xc8d4c0);
      else put('decor.bush.sage', x, y - 0.1, z, size, random() < 0.5 ? 0xffffff : 0xd6e2d8);
    }
  }
  return out;
}
