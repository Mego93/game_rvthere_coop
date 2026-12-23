import { describe, expect, it } from 'vitest';
import { decorKind, decorTint, fadeDistance, FADE_HALF_WIDTH, swayReach } from './decorLook';

describe('decor look (43c rules 2, 4, 5)', () => {
  it('knows plants from rocks; buildings, cars and cacti are neither swayed', () => {
    for (const key of ['decor.palm.a', 'decor.scrub', 'decor.bush.large', 'decor.grass.a', 'decor.crop.wheatA', 'decor.tree.oak', 'decor.pine', 'decor.broadleaf', 'decor.agave', 'decor.cactus.tall']) expect(decorKind(key), key).toBe('plant');
    for (const key of ['decor.rock.large.a', 'decor.stone.tall', 'decor.cliff.top', 'decor.cliffs', 'decor.mountains']) expect(decorKind(key), key).toBe('rock');
    for (const key of ['decor.building.a', 'decor.car.minicab', 'decor.pole', 'decor.tent', 'decor.camel', 'decor.kasbah']) expect(decorKind(key), key).toBeNull();
    expect(swayReach('decor.palm.a')).toBeGreaterThan(0);
    expect(swayReach('decor.cactus.tall')).toBe(0);
    expect(swayReach('decor.rock.large.a')).toBe(0);
    expect(swayReach('decor.building.a')).toBe(0);
  });

  it('tints plants and rocks towards the ground of the course, gently', () => {
    const valley = decorTint('valley');
    const mountain = decorTint('mountain');
    const open = decorTint(undefined);
    expect(valley).not.toBe(mountain);
    expect(valley).not.toBe(open);
    for (const colour of [valley, mountain, open, decorTint('desert'), decorTint('city'), decorTint('airport')]) {
      for (const shift of [16, 8, 0]) expect((colour >> shift) & 0xff).toBeGreaterThanOrEqual(0xc0);
    }
  });

  it('switches to the far version at 60 m on a desktop and 35 m on phones and software GL', () => {
    expect(fadeDistance({ touch: false, softwareGl: false })).toBe(60);
    expect(fadeDistance({ touch: true, softwareGl: false })).toBe(35);
    expect(fadeDistance({ touch: false, softwareGl: true })).toBe(35);
    expect(FADE_HALF_WIDTH).toBeGreaterThan(0);
  });
});
