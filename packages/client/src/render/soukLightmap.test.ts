import { SOUK_AREAS } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { awnings, lamps, walkHeight } from './soukDressing';
import { HEIGHT_BASE, HEIGHT_SPAN, bakeLight } from './soukLightmap';

const light = bakeLight();
const at = (x: number, z: number) => {
  const i = Math.floor(((x - light.x0) / light.w) * light.width);
  const j = Math.floor(((z - light.z0) / light.d) * light.height);
  const k = (j * light.width + i) * 4;
  return { lamp: light.data[k]! / 255, sun: light.data[k + 1]! / 255, floor: (light.data[k + 2]! / 255) * HEIGHT_SPAN + HEIGHT_BASE, open: light.data[k + 3]! / 255 };
};

describe('baked light', () => {
  it('1: it is bright under every lamp', () => {
    for (const lamp of lamps()) expect(at(lamp.x, lamp.z).lamp, `${lamp.x},${lamp.z}`).toBeGreaterThan(0.5);
  });

  it('2: the open squares get the sun and the reed awnings let it through in stripes', () => {
    const shoe = SOUK_AREAS.find((a) => a.id === 'shoe')!;
    expect(at((shoe.x0 + shoe.x1) / 2, (shoe.z0 + shoe.z1) / 2).sun).toBeGreaterThan(0.9);
    // Some reed awnings lie wholly in a building's shade; the others are striped.
    const striped = awnings().filter((a) => a.kind === 'reed').filter((reed) => {
      const seen = new Set<boolean>();
      for (let s = -0.6; s < 0.6; s += 0.17) seen.add(at((reed.x0 + reed.x1) / 2 + (reed.alongX ? s : 0), (reed.z0 + reed.z1) / 2 + (reed.alongX ? 0 : s)).sun > 0.6);
      return seen.size === 2;
    });
    expect(striped.length).toBeGreaterThan(3);
  });

  it('3: it carries the height of the ground and shades the foot of a wall', () => {
    expect(at(-36, -21).floor).toBeCloseTo(walkHeight(-36, -21), 1);
    expect(at(-2, 4).open).toBeCloseTo(1, 1);
    expect(at(-3.9, 15).open).toBeLessThan(0.75);
  });
});
