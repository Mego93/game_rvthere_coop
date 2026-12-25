import { CHARACTER_IDS, CLOTHES, defaultAppearance, type Thing } from '@lodgy/shared';
import { describe, expect, test } from 'vitest';
import { FRIDAY_CLOTHES, morningKey, morningLook, thingColour, wornBy } from './fridayClothes';
import { lookFor } from './humanRig';

const base = lookFor(defaultAppearance('rafael'));
const on = (owner: Thing['owner'], kind: Thing['kind'], worn: Thing['owner']): Thing => ({ owner, kind, at: { worn } });

describe('the clothes of Friday morning', () => {
  test('give each friend colours of his own for every kind', () => {
    for (const kind of ['top', 'trousers', 'jacket', 'shoes', 'pyjamas'] as const) expect(new Set(CHARACTER_IDS.map((id) => FRIDAY_CLOTHES[id][kind])).size).toBe(6);
  });

  test('dress a friend who has put on nothing in striped pyjamas, barefoot', () => {
    const look = morningLook(base, 'rafael', CLOTHES.map((kind) => ({ owner: 'rafael', kind, at: { place: 0 } })));
    expect(look.pyjama).toEqual({ top: true, trousers: true });
    expect(look.top).toBe(FRIDAY_CLOTHES.rafael.pyjamas);
    expect(look.trousers).toBe(FRIDAY_CLOTHES.rafael.pyjamas);
    expect(look.shoes).toBe(look.skin);
  });

  test('show what he has put on, his own or not', () => {
    const look = morningLook(base, 'rafael', [on('huu', 'trousers', 'rafael'), on('rafael', 'top', 'rafael')]);
    expect(look.trousers).toBe(thingColour('huu', 'trousers'));
    expect(look.top).toBe(thingColour('rafael', 'top'));
    expect(look.pyjama).toBeUndefined();
  });

  test('keep the pyjama legs until trousers are on, and let a jacket cover the shirt', () => {
    const look = morningLook(base, 'rafael', [on('luiz', 'jacket', 'rafael')]);
    expect(look.outfit).toBe('jacket');
    expect(look.top).toBe(thingColour('luiz', 'jacket'));
    expect(look.pyjama).toEqual({ top: false, trousers: true });
  });

  test('show somebody else\'s thing over his own of the same kind, in either order', () => {
    for (const things of [[on('rafael', 'top', 'rafael'), on('huu', 'top', 'rafael')], [on('huu', 'top', 'rafael'), on('rafael', 'top', 'rafael')]]) expect(wornBy(things, 'rafael').top).toBe('huu');
  });

  test('change a figure\'s key when what he wears does, and not for others', () => {
    const before = morningKey([], 'rafael');
    expect(morningKey([on('huu', 'top', 'rafael')], 'rafael')).not.toBe(before);
    expect(morningKey([on('huu', 'top', 'luiz')], 'rafael')).toBe(before);
  });
});
