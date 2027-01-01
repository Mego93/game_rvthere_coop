import { LANES_VEHICLES, LANES_WALLS, getCourse, lanesOutside, terrainHeightAt } from '@lodgy/shared';
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { REACH, buildLanesDress, dressPoints, wallSlots } from './lanesDress';
import { STRETCHES, stretchAt } from './lanesStretches';

const lanes = getCourse('lanes');
const fromWall = (x: number, z: number) =>
  LANES_WALLS.reduce((best, w) => {
    const [dx, dz] = [Math.sin(w.yaw), Math.cos(w.yaw)];
    const t = Math.max(-w.length / 2, Math.min(w.length / 2, (x - w.x) * dx + (z - w.z) * dz));
    return Math.min(best, Math.hypot(x - w.x - dx * t, z - w.z - dz * t));
  }, Infinity);

describe('the stretches', () => {
  test('run down open ground and each is found on its own middle', () => {
    expect(STRETCHES.length).toBeGreaterThanOrEqual(8);
    STRETCHES.forEach((stretch, index) => {
      for (const [x, z] of stretch.points) expect(lanesOutside(x, z), stretch.name).toBeLessThan(-1);
      const [[ax, az], [bx, bz]] = [stretch.points[0]!, stretch.points[1]!];
      expect(stretchAt((ax + bx) / 2, (az + bz) / 2)).toBe(index);
    });
  });
});

describe('what dresses the walls', () => {
  test('is set only where a wall faces open ground, clear of the vehicles', () => {
    const slots = wallSlots();
    expect(slots.length).toBeGreaterThan(150);
    for (const slot of slots) {
      expect(lanesOutside(slot.x + slot.nx * 1.1, slot.z + slot.nz * 1.1)).toBeLessThan(0);
      for (const v of LANES_VEHICLES) expect(Math.hypot(v.x - slot.x, v.z - slot.z)).toBeGreaterThan(4.5);
    }
  });

  for (const lite of [false, true])
    test(`gives every long stretch a look of its own (${lite ? 'phone' : 'desktop'})`, () => {
      const dress = buildLanesDress(lanes, lite);
      for (const stretch of STRETCHES.slice(0, 8)) expect(Object.keys(dress.counts[stretch.name]!).length, stretch.name).toBeGreaterThanOrEqual(4);
      dress.dispose();
    });

  test('leaves the lanes walkable: nothing between ankle and head stands out from a wall', () => {
    const dress = buildLanesDress(lanes, false);
    const at = dressPoints(dress.group).getAttribute('position');
    let worst = 0;
    let where = '';
    for (let i = 0; i < at.count; i++) {
      const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
      const up = y - (terrainHeightAt(lanes, x, z) ?? 0);
      expect(Number.isFinite(up)).toBe(true);
      if (up > 0.2 && up < 2 && fromWall(x, z) > worst) {
        worst = fromWall(x, z);
        where = `${x.toFixed(1)} ${up.toFixed(2)} ${z.toFixed(1)}`;
      }
    }
    expect(worst, where).toBeLessThanOrEqual(REACH);
    dress.dispose();
  });
});
