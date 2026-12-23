import { getCourse, routeFrame } from '@lodgy/shared';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createStoneScatter, STONE_REACH, stonesOfChunk } from './stoneScatter';
import { routeDistance, surfaceYAt } from './terrain';

const course = getCourse('agafay');

describe('the loose stones beside the track', () => {
  it('lie near the track only, small, on the ground, the same every time', () => {
    const stones = stonesOfChunk(course, 0, -8, 0.7);
    expect(stones.length).toBeGreaterThan(40);
    expect(stonesOfChunk(course, 0, -8, 0.7)).toEqual(stones);
    for (const stone of stones) {
      expect(routeDistance(course, stone.x, stone.z).distance).toBeLessThan(STONE_REACH);
      expect(stone.size).toBeGreaterThan(0.02);
      expect(stone.size).toBeLessThan(0.3);
      const ground = surfaceYAt(course, stone.x, stone.z);
      if (ground !== null) expect(Math.abs(stone.y - ground)).toBeLessThan(0.05);
    }
    expect(stonesOfChunk(course, 40, -8, 0.7)).toEqual([]);
  });

  it('is one instanced mesh that shows only the stones within its radius of the camera', () => {
    const scatter = createStoneScatter(course, { radius: 32, density: 0.4 });
    scatter.update({ x: 0, z: -100 });
    expect(scatter.mesh).toBeInstanceOf(THREE.InstancedMesh);
    expect(scatter.mesh.count).toBeGreaterThan(100);
    const matrix = new THREE.Matrix4();
    const at = new THREE.Vector3();
    for (let i = 0; i < scatter.mesh.count; i++) {
      scatter.mesh.getMatrixAt(i, matrix);
      at.setFromMatrixPosition(matrix);
      expect(Math.hypot(at.x, at.z + 100)).toBeLessThanOrEqual(32);
    }
    const far = routeFrame(course).pointAt(1500);
    scatter.update({ x: far.x, z: far.z });
    scatter.mesh.getMatrixAt(0, matrix);
    at.setFromMatrixPosition(matrix);
    expect(Math.hypot(at.x - far.x, at.z - far.z)).toBeLessThanOrEqual(32);
    scatter.dispose();
  });
});
