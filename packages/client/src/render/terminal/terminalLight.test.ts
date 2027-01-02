import { describe, expect, it } from 'vitest';
import { LAMPS, bakedLight } from './terminalLight';

const ZONES = [...new Set(LAMPS.map((l) => l.zone)), 'apron'] as const;
const NORMALS = [[0, 1, 0], [0, -1, 0], [1, 0, 0], [0, 0, -1], [-0.6, 0, 0.8]] as const;

const hash = (value: unknown): string => {
  let h = 0x811c9dc5;
  for (const c of JSON.stringify(value)) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193);
  return (h >>> 0).toString(16);
};

describe('the terminal\'s baked light', () => {
  it('gives every zone, point and normal the same numbers as before it was indexed', () => {
    const out: number[] = [];
    for (const zone of ZONES) {
      for (let x = -40; x <= 40; x += 3.7) {
        for (let y = -0.5; y <= 9; y += 1.3) {
          for (let z = -30; z <= 70; z += 5.3) {
            for (const [nx, ny, nz] of NORMALS) out.push(...bakedLight(x, y, z, nx, ny, nz, zone));
          }
        }
      }
    }
    // On the lamps themselves and on the rim of their reach.
    for (const l of LAMPS) {
      for (const at of [0, l.radius - 1e-9, l.radius, l.radius + 1e-9]) out.push(...bakedLight(l.x + at, l.y, l.z, -1, 0, 0, l.zone));
    }
    expect([ZONES.length, out.length, hash(out)]).toEqual(PINNED);
  });
});

const PINNED = [7, 351564, '8f8422c1'];
