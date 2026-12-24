import { describe, expect, it } from 'vitest';
import { CURVE_MAX_SLOPE, MOUNTAIN_ANCHOR_SLOPE, MOUNTAIN_MAX_SLOPE, MOUNTAIN_SLOPE_CHANGE, MOUNTAIN_SOFT_SLOPE, STAGE_MAX_LENGTH, STAGE_MIN_LENGTH } from '../constants';
import { buildSegment, type SegmentDef } from '../segments';
import { buildCourse } from './build';
import { getCourse, getCourseDef } from './index';
import { FUEL_MAX_GAP } from './marrakech.extras';
import { OURIKA_SEGMENTS } from './ourika.generated';
import { planOurika } from './ourika.plan';
import { OURIKA_ROUTE } from './ourika.route';

type RoadDef = Extract<SegmentDef, { type: 'road' }>;
const roads = OURIKA_SEGMENTS.filter((s): s is RoadDef => s.type === 'road');
const advance = (s: SegmentDef): number => -buildSegment(s).exit.pos.z;
const length = OURIKA_SEGMENTS.reduce((sum, s) => sum + advance(s), 0);

describe('OURIKA_ROUTE', () => {
  it('starts at the origin with the first 60 m along -Z', () => {
    expect([...OURIKA_ROUTE[0]!]).toEqual([0, 0, 0]);
    expect(Math.abs(OURIKA_ROUTE[3]![0])).toBeLessThanOrEqual(0.2);
    expect(OURIKA_ROUTE[3]![1]).toBeCloseTo(-60, 0);
  });

  it('is 3500 m long within 5 %, a point every 20 m of road (a chord at a hairpin is shorter)', () => {
    let total = 0;
    for (let i = 1; i < OURIKA_ROUTE.length; i++) {
      const step = Math.hypot(OURIKA_ROUTE[i]![0] - OURIKA_ROUTE[i - 1]![0], OURIKA_ROUTE[i]![1] - OURIKA_ROUTE[i - 1]![1]);
      expect(step).toBeLessThanOrEqual(20.5);
      expect(step).toBeGreaterThanOrEqual(10);
      total += step;
    }
    expect(Math.abs(total - 3500) / 3500).toBeLessThan(0.05);
  });

  it('holds only local metres and heights, no coordinates', () => {
    for (const [x, z, y] of OURIKA_ROUTE) {
      expect(Math.abs(x)).toBeLessThan(5000);
      expect(Math.abs(z)).toBeLessThan(5000);
      expect(Math.abs(y)).toBeLessThan(200);
    }
  });
});

describe('mountain course (C4)', () => {
  it('is generated from the route by planOurika', () => {
    expect(planOurika().segments).toEqual(OURIKA_SEGMENTS);
  });

  it('builds with the registered fields, and the length fits a stage', () => {
    const def = getCourseDef('mountain')!;
    expect(def).toMatchObject({ id: 'mountain', label: '3 Mountains', theme: 'mountain', targetTime: 250, ambient: true, corridor: true });
    expect(() => buildCourse(def)).not.toThrow();
    expect(getCourse('mountain').id).toBe('mountain');
    expect(length).toBeGreaterThanOrEqual(STAGE_MIN_LENGTH);
    expect(length).toBeLessThanOrEqual(STAGE_MAX_LENGTH);
  });

  it('gives every bend a slope of at most the curve maximum, so that all are fine curves', () => {
    const bends = roads.filter((s) => s.curve);
    expect(bends.length).toBeGreaterThan(20);
    for (const s of bends) {
      expect(s.slope).toBeDefined();
      expect(Math.abs(s.slope!)).toBeLessThanOrEqual(CURVE_MAX_SLOPE);
    }
    expect(bends.filter((s) => s.slope !== 0).length).toBeGreaterThan(20);
  });

  it('changes slope by at most 14 degrees between neighbours', () => {
    for (let i = 1; i < roads.length; i++) expect(Math.abs((roads[i]!.slope ?? 0) - (roads[i - 1]!.slope ?? 0)), `segment ${i}`).toBeLessThanOrEqual(MOUNTAIN_SLOPE_CHANGE + 1e-9);
  });

  it('lays no mud, rocks or dirt on a steep road, so the RV is never stopped by grip', () => {
    for (const s of roads) {
      const soft = s.surface === 'dirt' || (s.hazards ?? []).some((h) => h.kind === 'mud' || h.kind === 'rocks');
      if (soft) expect(Math.abs(s.slope ?? 0)).toBeLessThan(MOUNTAIN_SOFT_SLOPE);
    }
    expect(roads.some((s) => s.surface === 'dirt')).toBe(true);
  });

  it('keeps the start road and the fuel sites flat', () => {
    expect(roads[0]!.slope ?? 0).toBe(0);
    for (const s of roads) {
      if (!s.stop) continue;
      expect(s.slope ?? 0).toBe(0);
      expect(s.curve).toBeUndefined();
    }
  });

  it('keeps every slope within 14 degrees, in tenths', () => {
    for (const s of roads) {
      expect(Math.abs(s.slope ?? 0)).toBeLessThanOrEqual(MOUNTAIN_MAX_SLOPE);
      expect(Math.abs((s.slope ?? 0) * 10 - Math.round((s.slope ?? 0) * 10))).toBeLessThan(1e-6);
    }
  });

  it('gives straights of 10 degrees or more two boulders, and one past the top for the cable to bring the RV over', () => {
    const steep = roads.filter((s) => Math.abs(s.slope ?? 0) >= MOUNTAIN_ANCHOR_SLOPE);
    expect(steep.length).toBeGreaterThan(0);
    for (const s of steep) expect((s.anchors ?? []).filter((a) => a.kind === 'boulder')).toHaveLength(2);
    roads.forEach((s, i) => {
      if (Math.abs(s.slope ?? 0) >= MOUNTAIN_ANCHOR_SLOPE) return;
      const past = Math.abs(roads[i - 1]?.slope ?? 0) >= MOUNTAIN_ANCHOR_SLOPE;
      expect(s.anchors ?? [], `segment ${i}`).toHaveLength(past ? 1 : 0);
    });
  });

  it('climbs 150 to 230 m in total, bends included', () => {
    const { report } = planOurika();
    expect(report.climb).toBeGreaterThanOrEqual(150);
    expect(report.climb).toBeLessThanOrEqual(230);
  });

  it('ends on a flat 80 m road before the finish pad', () => {
    const last = OURIKA_SEGMENTS[OURIKA_SEGMENTS.length - 1] as RoadDef;
    expect(last).toMatchObject({ type: 'road', length: 80 });
    expect(last.slope ?? 0).toBe(0);
    expect(last.curve ?? 0).toBe(0);
  });

  it('has fuel stops with gaps of at most the fuel maximum, ends included', () => {
    const { report } = planOurika();
    expect(report.fuel.length).toBeGreaterThanOrEqual(1);
    const at = [0, ...report.fuel.map((f) => f.at), report.total];
    for (let i = 1; i < at.length; i++) expect(at[i]! - at[i - 1]!).toBeLessThanOrEqual(FUEL_MAX_GAP);
  });

  it('keeps the fuel stops, coins and pickups it had before it climbed, on the shorter road', () => {
    const { report } = planOurika();
    expect(report.fuel).toHaveLength(3);
    expect(report.extras.coins).toBe(14);
    expect(report.extras.pickups).toHaveLength(9);
  });

  it('starts with the three start pickups', () => {
    expect((OURIKA_SEGMENTS[0] as RoadDef).pickups).toHaveLength(3);
  });
});
