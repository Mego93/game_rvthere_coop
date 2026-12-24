import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DETAIL_MEANS, GROUND_PALETTES, roadDistanceAt, roadField } from './groundBlend';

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

describe('the stored brightness of the detail textures', () => {
  // A changed file needs its mean taken again: (the average of (green / 255) ** 2.2 over the image drawn to a 16 x 16 canvas in Chromium), then its hash here.
  it.each([
    ['sand', 0.2985, '995fa08befb23cd1'],
    ['gravel', 0.2222, 'cfed8df0092010a9'],
  ] as const)('is that of the %s file as shipped', (set, mean, hash) => {
    const file = readFileSync(new URL(`../../public/textures/${set}/diffuse.jpg`, import.meta.url));
    expect(createHash('sha256').update(file).digest('hex').slice(0, 16)).toBe(hash);
    expect(DETAIL_MEANS[set]).toBe(mean);
  });
});
