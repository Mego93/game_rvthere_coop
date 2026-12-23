import { describe, expect, it } from 'vitest';
import { GROUND_PALETTES, roadDistanceAt, roadField } from './groundBlend';

describe('the distance-to-road field of the ground blend', () => {
  const route: [number, number][] = [[0, 0], [100, 0], [100, 60]];
  const field = roadField(route);

  it('holds the distance to the route, to within half a metre', () => {
    for (const [x, z, d] of [[50, 0, 0], [50, 10, 10], [50, -23, 23], [120, 40, 20], [-12, 0, 12]] as const) {
      expect(Math.abs(roadDistanceAt(field, x, z) - d), `${x},${z}`).toBeLessThan(0.5);
    }
  });

  it('clamps far from the road, inside the grid and outside it', () => {
    expect(roadDistanceAt(field, 0, 80)).toBeGreaterThanOrEqual(58);
    expect(roadDistanceAt(field, 5000, 5000)).toBeGreaterThanOrEqual(58);
  });

  it('has a palette for every theme a race course uses', () => {
    for (const theme of ['desert', 'valley', 'mountain', 'city', 'airport'] as const) expect(GROUND_PALETTES[theme]).toBeDefined();
  });
});
