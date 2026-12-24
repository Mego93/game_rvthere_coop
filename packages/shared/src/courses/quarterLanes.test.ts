import { describe, expect, test } from 'vitest';
import { TRAFFIC_HALF } from '../traffic';
import { QUARTER_LANES } from './quarterLanes';
import { QUARTER_ASPHALT, QUARTER_BLOCKS, QUARTER_ROADS, QUARTER_ROUNDABOUTS, QUARTER_SOLIDS, quarterInside } from './quarterLayout';

// Every half metre of a lane, with the unit heading there.
const samples = (points: readonly [number, number][]) =>
  points.flatMap(([ax, az], i) => {
    const [bx, bz] = points[(i + 1) % points.length]!;
    const length = Math.hypot(bx - ax, bz - az);
    return Array.from({ length: Math.ceil(length * 2) }, (_, k) => {
      const t = k / Math.ceil(length * 2);
      return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, tx: (bx - ax) / length, tz: (bz - az) / length };
    });
  });

const onSolid = (x: number, z: number) =>
  QUARTER_BLOCKS.some((r) => quarterInside(r, x, z)) ||
  QUARTER_SOLIDS.some((s) => {
    const [c, n] = [Math.cos(s.yaw ?? 0), Math.sin(s.yaw ?? 0)];
    return Math.abs((x - s.x) * c - (z - s.z) * n) <= s.w / 2 && Math.abs((x - s.x) * n + (z - s.z) * c) <= s.d / 2;
  });

describe('the lanes (rules 7 and 9)', () => {
  test('are closed loops on the asphalt, clear of everything solid by the width of what drives them', () => {
    for (const lane of QUARTER_LANES) {
      expect(lane.closed).toBe(true);
      const half = TRAFFIC_HALF[lane.kind].x;
      for (const p of samples(lane.points)) {
        expect(QUARTER_ASPHALT.some((r) => quarterInside(r, p.x, p.z)), `${lane.id} ${p.x},${p.z}`).toBe(true);
        for (const side of [-half, half]) expect(onSolid(p.x - p.tz * side, p.z + p.tx * side), `${lane.id} ${p.x},${p.z}`).toBe(false);
      }
    }
  });

  test('keep right on every straight stretch of street', () => {
    let checked = 0;
    for (const lane of QUARTER_LANES) {
      for (const p of samples(lane.points)) {
        for (const e of QUARTER_ROADS.edges) {
          const [ax, az] = QUARTER_ROADS.nodes[e.from]!;
          const [bx, bz] = QUARTER_ROADS.nodes[e.to]!;
          const length = Math.hypot(bx - ax, bz - az);
          const along = ((p.x - ax) * (bx - ax) + (p.z - az) * (bz - az)) / length;
          const off = ((p.x - ax) * -(bz - az) + (p.z - az) * (bx - ax)) / length;
          // Well clear of both ends and along the street.
          if (along < 25 || along > length - 25 || Math.abs(off) > e.width / 2 || Math.abs(p.tx * (bx - ax) + p.tz * (bz - az)) / length < 0.99) continue;
          const way = Math.sign(p.tx * (bx - ax) + p.tz * (bz - az));
          expect(off * way, `${lane.id} ${e.id} ${p.x},${p.z}`).toBeCloseTo(e.width / 4, 6);
          checked += 1;
        }
      }
    }
    expect(checked).toBeGreaterThan(1000);
  });

  test('give way before each roundabout where another lane comes round it', () => {
    for (const r of QUARTER_ROUNDABOUTS) {
      const giving = QUARTER_LANES.filter((lane) =>
        lane.yields.some((y) => {
          let s = 0;
          for (let i = 0; i < lane.points.length; i++) {
            const [ax, az] = lane.points[i]!;
            const [bx, bz] = lane.points[(i + 1) % lane.points.length]!;
            const length = Math.hypot(bx - ax, bz - az);
            if (y.at <= s + length) return Math.hypot(ax + ((bx - ax) * (y.at - s)) / length - r.x, az + ((bz - az) * (y.at - s)) / length - r.z) < r.lane + 8;
            s += length;
          }
          return false;
        }),
      );
      expect(giving.length, r.id).toBeGreaterThan(0);
    }
  });
});
