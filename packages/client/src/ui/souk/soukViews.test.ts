import { OUTFIT_BASE_PRICE, SOUK_AREAS, SOUK_KINDS } from '@lodgy/shared';
import { describe, expect, test } from 'vitest';
import { itemPicture } from './itemPictures';
import { areaAt, checklist, createAreaEntries } from './areas';
import { createOutfitChoice } from './outfitChoice';

const inside = (i: number) => ({ x: (SOUK_AREAS[i]!.x0 + SOUK_AREAS[i]!.x1) / 2, y: 0, z: (SOUK_AREAS[i]!.z0 + SOUK_AREAS[i]!.z1) / 2 });

describe('the souk areas', () => {
  test('the area under the feet', () => {
    SOUK_AREAS.forEach((area, i) => expect(areaAt(inside(i))?.id).toBe(area.id));
    expect(areaAt({ x: 0, y: 0, z: 35 })).toBeNull();
  });

  test('an area is announced the first time only', () => {
    const entries = createAreaEntries();
    expect(entries.enter(inside(0))).toBe('Spice square');
    expect(entries.enter(inside(0))).toBeNull();
    expect(entries.enter(inside(1))).toBe('Leather alley');
    expect(entries.enter(inside(0))).toBeNull();
    expect(entries.enter(null)).toBeNull();
    entries.reset();
    expect(entries.enter(inside(0))).toBe('Spice square');
  });

  test('five boxes, ticked for those the group has stood in', () => {
    const list = checklist(['shoe', 'spice']);
    expect(list.rows.map((row) => row.done)).toEqual([true, false, false, true, false]);
    expect(list.count).toBe('2/5');
    expect(checklist(undefined).count).toBe('0/5');
  });
});

describe('the outfit choice', () => {
  test('the price and the bank follow the picks', () => {
    const choice = createOutfitChoice();
    expect(choice.view(5000)).toMatchObject({ price: OUTFIT_BASE_PRICE, left: 5000 - OUTFIT_BASE_PRICE, affordable: true });
    choice.pick('jacket', 'velvet');
    choice.pick('colour', 'emerald');
    expect(choice.view(5000).price).toBe(OUTFIT_BASE_PRICE + 1000);
    expect(choice.view(2000).affordable).toBe(false);
    expect(choice.outfit()).toEqual({ jacket: 'velvet', shirt: 'oxford', trousers: 'chinos', colour: 'emerald' });
  });

  test('a choice the tailor does not have changes nothing', () => {
    const choice = createOutfitChoice();
    choice.pick('jacket', 'cape');
    expect(choice.outfit().jacket).toBe('blazer');
  });
});

describe('the pictures of the goods', () => {
  test('each kind has its own', () => {
    expect(new Set(SOUK_KINDS.map(itemPicture)).size).toBe(SOUK_KINDS.length);
    for (const kind of SOUK_KINDS) expect(itemPicture(kind)).toMatch(/^<svg /);
  });
});
