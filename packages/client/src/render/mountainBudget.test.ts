import { getCourse, routeFrame } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { createCorridorTerrain } from './corridorMesh';
import { DESKTOP_DECOR } from './decorChunks';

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
});
