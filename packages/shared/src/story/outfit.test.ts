import { describe, expect, it } from 'vitest';
import { CHARACTER_IDS } from '../characters';
import { OUTFIT_HAPPINESS } from './constants';
import { OUTFIT_BUYERS, OUTFIT_COLOURS, OUTFIT_JACKETS, OUTFIT_SHIRTS, OUTFIT_TROUSERS, buyOutfit, isOutfitPick, outfitPrice, type OutfitPick } from './outfit';
import { newWeek } from './week';

const pick: OutfitPick = { jacket: 'blazer', shirt: 'oxford', trousers: 'chinos', colour: 'navy' };
const all: OutfitPick[] = OUTFIT_JACKETS.flatMap((j) => OUTFIT_SHIRTS.flatMap((s) => OUTFIT_TROUSERS.flatMap((t) => OUTFIT_COLOURS.map((c) => ({ jacket: j.id, shirt: s.id, trousers: t.id, colour: c.id })))));

describe('the tailor', () => {
  it('has three jackets, three shirts, two trousers and six colours', () => {
    expect([OUTFIT_JACKETS.length, OUTFIT_SHIRTS.length, OUTFIT_TROUSERS.length, OUTFIT_COLOURS.length]).toEqual([3, 3, 2, 6]);
    expect(all).toHaveLength(108);
  });

  it('prices every outfit from 1,500 to 3,000 dh by its picks', () => {
    const prices = all.map(outfitPrice);
    expect(Math.min(...prices)).toBe(1500);
    expect(Math.max(...prices)).toBe(3000);
    expect(outfitPrice(pick)).toBe(1500);
  });

  it('refuses what is not a pick', () => {
    expect(isOutfitPick(pick)).toBe(true);
    for (const bad of [null, [], {}, { ...pick, jacket: 'cape' }, { ...pick, colour: 'constructor' }]) expect(isOutfitPick(bad)).toBe(false);
    expect(buyOutfit(newWeek(), 'nandan', { ...pick, shirt: 'x' } as unknown as OutfitPick)).toEqual({ ok: false, reason: 'bad_pick' });
  });

  it('is for nandan and alexander only', () => {
    expect(OUTFIT_BUYERS).toEqual(['nandan', 'alexander']);
    for (const id of CHARACTER_IDS) {
      const result = buyOutfit(newWeek(), id, pick);
      expect(result.ok).toBe(OUTFIT_BUYERS.includes(id));
      if (!result.ok) expect(result.reason).toBe('not_a_buyer');
    }
  });

  it('pays from the bank, adds happiness, marks the spend and leaves the given week alone', () => {
    const week = newWeek();
    week.clock = 200;
    const result = buyOutfit(week, 'alexander', pick);
    if (!result.ok) throw new Error(result.reason);
    const friend = result.week.friends.alexander;
    expect(friend.bank).toBe(500);
    expect(friend.cash).toBe(0);
    expect(friend.happiness).toBe(70 + OUTFIT_HAPPINESS);
    expect(friend.outfit).toEqual(pick);
    expect(friend.lastSpend).toBe(200);
    expect(week.friends.alexander.outfit).toBeNull();
  });

  it('is bought once a week, and refused when the bank is short', () => {
    const week = newWeek();
    week.friends.nandan.bank = 10_000;
    const first = buyOutfit(week, 'nandan', pick);
    if (!first.ok) throw new Error(first.reason);
    expect(buyOutfit(first.week, 'nandan', pick)).toEqual({ ok: false, reason: 'already_bought' });
    week.friends.nandan.bank = 1499;
    week.friends.nandan.cash = 5000;
    expect(buyOutfit(week, 'nandan', pick)).toEqual({ ok: false, reason: 'not_enough_bank' });
  });
});
