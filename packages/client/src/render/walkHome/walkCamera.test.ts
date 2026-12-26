import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createWalkCamera } from './walkCamera';

const ASPECT = 16 / 9;
const world = (c: ReturnType<typeof createWalkCamera>) => c.camera.getWorldPosition(new THREE.Vector3());
const to = (x: number, extra: Partial<{ facing: 1 | -1; door: number | null; near: number }> = {}) => ({ x, facing: 1 as const, door: null, near: 0, ...extra });

describe('the walk camera', () => {
  it('goes on past the ends of the trolley lane, a metre ahead of him', () => {
    const c = createWalkCamera();
    for (const x of [0, 12, 299, 450, 2000]) {
      c.snap(to(x), ASPECT);
      expect(world(c).x).toBeCloseTo(x + 1, 6);
      expect(c.x).toBeCloseTo(x + 1, 6);
    }
  });

  it('eases after him and leads the way he faces', () => {
    const c = createWalkCamera();
    c.snap(to(40), ASPECT);
    c.update(to(42), 0.05, ASPECT);
    expect(c.x).toBeGreaterThan(41);
    expect(c.x).toBeLessThan(43);
    for (let i = 0; i < 100; i++) c.update(to(42, { facing: -1 }), 0.05, ASPECT);
    expect(c.x).toBeCloseTo(41, 2);
  });

  it('moves in on the door', () => {
    const c = createWalkCamera();
    c.snap(to(52, { door: 52 }), ASPECT);
    const far = world(c);
    c.snap(to(52, { door: 52, near: 1 }), ASPECT);
    expect(world(c).x).toBeCloseTo(52, 6);
    expect(world(c).z).toBeLessThan(far.z - 2);
  });
});
