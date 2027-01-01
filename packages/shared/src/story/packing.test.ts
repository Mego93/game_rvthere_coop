import { describe, expect, test } from 'vitest';
import { CHARACTER_IDS } from '../characters';
import { getCourse } from '../courses';
import { villa } from '../courses/villa';
import { VILLA_FLOOR } from '../courses/villaSolids';
import { FINISH_PAD, ROAD_WIDTH } from '../constants';
import { rotate } from '../math';
import { CASE_SPOTS, dropCase, joinCase, leaveCase, loadCase, newPacking, packingDone, packingView, takeCase } from './packing';
import { inBay, returnBay } from './returnBay';

const all = [...CHARACTER_IDS];

describe('packing', () => {
  test('a present friend\'s suitcase is beside his bed, an absent one\'s in the car', () => {
    const view = packingView(newPacking(['luiz', 'huu']));
    expect(view).toEqual({ sounile: 'car', rafael: 'car', nandan: 'car', alexander: 'car', luiz: 'bed', huu: 'bed' });
  });

  test('taken once, carried, then loaded', () => {
    const p = newPacking(all);
    expect(loadCase(p, 'luiz')).toBe(false);
    expect(takeCase(p, 'luiz')).toBe(true);
    expect(takeCase(p, 'luiz')).toBe(false);
    expect(packingView(p).luiz).toBe('hand');
    expect(loadCase(p, 'luiz')).toBe(true);
    expect(packingView(p).luiz).toBe('car');
    expect(takeCase(p, 'luiz')).toBe(false);
  });

  test('a dropped suitcase is back beside its bed', () => {
    const p = newPacking(all);
    expect(dropCase(p, 'huu')).toBe(false);
    takeCase(p, 'huu');
    expect(dropCase(p, 'huu')).toBe(true);
    expect(packingView(p).huu).toBe('bed');
  });

  test('done when every present friend has loaded his', () => {
    const p = newPacking(['luiz', 'huu']);
    expect(packingDone(p, ['luiz', 'huu'])).toBe(false);
    takeCase(p, 'luiz');
    loadCase(p, 'luiz');
    expect(packingDone(p, ['luiz', 'huu'])).toBe(false);
    takeCase(p, 'huu');
    expect(packingDone(p, ['luiz', 'huu'])).toBe(false);
    loadCase(p, 'huu');
    expect(packingDone(p, ['luiz', 'huu'])).toBe(true);
    expect(packingDone(p, [])).toBe(false);
  });

  test('a friend who leaves has his in the car; back, he finds it beside his bed unless he had loaded it', () => {
    const p = newPacking(all);
    takeCase(p, 'huu');
    leaveCase(p, 'huu');
    expect(packingView(p).huu).toBe('car');
    joinCase(p, 'huu');
    expect(packingView(p).huu).toBe('bed');
    takeCase(p, 'luiz');
    loadCase(p, 'luiz');
    leaveCase(p, 'luiz');
    joinCase(p, 'luiz');
    expect(packingView(p).luiz).toBe('car');
  });
});

test('each case spot is on the villa floor, 0.6 m from every wall and solid and from each other', () => {
  expect(Object.keys(CASE_SPOTS).sort()).toEqual([...all].sort());
  const spots = all.map((id) => CASE_SPOTS[id]);
  const beds = villa.spots!.filter((spot) => spot.kind === 'bed');
  expect(beds).toHaveLength(6);
  spots.forEach((spot, i) => {
    expect(spot.y).toBe(VILLA_FLOOR.house);
    expect(Math.hypot(spot.x - beds[i]!.pos.x, spot.z - beds[i]!.pos.z)).toBeLessThan(1.2);
    for (const other of spots.slice(i + 1)) expect(Math.hypot(spot.x - other.x, spot.z - other.z)).toBeGreaterThanOrEqual(0.6);
    for (const wall of villa.walls) {
      // Above head height or under the floor is no obstacle.
      if (wall.center.y - wall.halfExtents.y > spot.y + 1 || wall.center.y + wall.halfExtents.y < spot.y + 0.05) continue;
      const q = wall.rot;
      const local = rotate({ x: -q.x, y: -q.y, z: -q.z, w: q.w }, { x: spot.x - wall.center.x, y: 0, z: spot.z - wall.center.z });
      const gap = Math.hypot(Math.max(0, Math.abs(local.x) - wall.halfExtents.x), Math.max(0, Math.abs(local.z) - wall.halfExtents.z));
      expect(gap, `${spot.x},${spot.z} by ${wall.center.x},${wall.center.z}`).toBeGreaterThanOrEqual(0.6);
    }
  });
});

test('the return bay is the whole finish pad of the airport road', () => {
  const course = getCourse('airport-road');
  const bay = returnBay(course);
  expect(bay.center).toEqual(course.finish.center);
  expect([bay.halfExtents.x, bay.halfExtents.z]).toEqual([ROAD_WIDTH / 2, FINISH_PAD / 2]);
  const along = (m: number) => {
    const d = rotate(bay.rot, { x: 0, y: 0, z: m });
    return { x: bay.center.x + d.x, y: 0, z: bay.center.z + d.z };
  };
  expect(inBay(along(9.9), bay)).toBe(true);
  expect(inBay(along(-9.9), bay)).toBe(true);
  expect(inBay(along(10.1), bay)).toBe(false);
});
