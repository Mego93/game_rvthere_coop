import { corridorOf, getCourse, routeFrame } from '@lodgy/shared';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createCorridorTerrain, OPENING_RADIUS } from './corridorMesh';
import { DESKTOP_DECOR, TOUCH_DECOR } from './decorChunks';

describe('the mountain stays light to build', () => {
  it('draws under 260 000 triangles of land round any of the five measuring points', () => {
    const course = getCourse('mountain');
    const frame = routeFrame(course);
    const terrain = createCorridorTerrain(course, DESKTOP_DECOR.radius)!;
    const counts = [0.1, 0.3, 0.5, 0.7, 0.9].map((share, i) => {
      const at = frame.pointAt(share * frame.total);
      terrain.update(at, i * 10, true);
      return terrain.group.children.reduce((sum, m) => sum + (m as unknown as { geometry: { index: { count: number } } }).geometry.index.count / 3, 0);
    });
    expect(Math.max(...counts), counts.join()).toBeLessThan(260_000);
    terrain.dispose();
  }, 60_000);

  it('and no more once the far land beyond the tiles is in', () => {
    const course = getCourse('mountain');
    const at = routeFrame(course).pointAt(routeFrame(course).total * 0.9);
    const terrain = createCorridorTerrain(course, DESKTOP_DECOR.radius)!;
    terrain.update(at, 0, true);
    for (let tick = 1; tick < 40; tick++) terrain.update(at, tick, false);
    expect(terrain.group.children.length).toBeGreaterThanOrEqual(corridorOf(course)!.tiles.length);
    const drawn = terrain.group.children.filter((m) => m.visible).reduce((sum, m) => sum + (m as THREE.Mesh).geometry.index!.count / 3, 0);
    expect(drawn).toBeLessThan(260_000);
    terrain.dispose();
  }, 60_000);

  it('builds only the near tiles as the stage opens, and the far ones in the frames after', () => {
    const course = getCourse('mountain');
    const start = routeFrame(course).pointAt(0);
    const terrain = createCorridorTerrain(course, DESKTOP_DECOR.radius)!;
    const all = createCorridorTerrain(course, DESKTOP_DECOR.radius)!;
    all.update(start, 0, true);
    terrain.update(start, 0, true, OPENING_RADIUS);
    expect(terrain.loaded).toBeGreaterThan(0);
    expect(terrain.loaded).toBeLessThan(all.loaded / 2);
    for (let frame = 1; frame < 200; frame++) terrain.update(start, frame, false);
    expect(terrain.loaded).toBe(all.loaded);
    terrain.dispose();
    all.dispose();
  }, 60_000);
});

describe('the mountain beyond its shaped tiles', () => {
  const course = getCourse('mountain');
  const frame = routeFrame(course);
  const { tiles } = corridorOf(course)!;
  // How many visible meshes cover the middle of each tile.
  const cover = (terrain: { group: THREE.Group }) => {
    const boxes = terrain.group.children.filter((mesh) => mesh.visible).map((mesh) => new THREE.Box3().setFromObject(mesh));
    return tiles.map((t) => {
      const middle = (t.cols * t.cell) / 2;
      return { x: t.x0 + middle, z: t.z0 + middle, count: boxes.filter((b) => b.min.x < t.x0 + middle - 40 && b.max.x > t.x0 + middle + 40 && b.min.z < t.z0 + middle - 40 && b.max.z > t.z0 + middle + 40).length };
    });
  };

  it('has land under the road wherever it can be seen, from the first frame near by and soon after everywhere, each tile once', () => {
    const terrain = createCorridorTerrain(course, TOUCH_DECOR.radius, { lite: true })!;
    const start = frame.pointAt(0);
    terrain.update(start, 0, true, OPENING_RADIUS);
    for (const t of cover(terrain)) if (Math.hypot(t.x - start.x, t.z - start.z) < 300) expect(t.count, `${t.x},${t.z}`).toBe(1);
    for (let tick = 1; tick < 40; tick++) terrain.update(start, tick, false);
    expect(cover(terrain).every((t) => t.count === 1)).toBe(true);
    // Driven past, a tile goes back to its plain land.
    for (const share of [0.3, 0.7, 1]) {
      terrain.update(frame.pointAt(share * frame.total), 100 + share * 10, true);
      expect(cover(terrain).every((t) => t.count === 1)).toBe(true);
    }
    terrain.dispose();
    expect(terrain.group.children.length).toBe(0);
  }, 60_000);

  it('is the mountain\'s alone: other courses draw their tiles and no more', () => {
    const valley = getCourse('valley');
    const terrain = createCorridorTerrain(valley, TOUCH_DECOR.radius)!;
    terrain.update(routeFrame(valley).pointAt(500), 0, true);
    expect(terrain.group.children.length).toBe(terrain.loaded);
    terrain.dispose();
  });
});
