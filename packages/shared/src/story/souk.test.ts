import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../ambient';
import { CHARACTER_IDS } from '../characters';
import { BUY_HAPPINESS, BUY_LIKED_HAPPINESS, BUY_SNEAKERS_HAPPINESS, FAKE_CHANCE, FAKE_HAPPINESS, HAGGLE_ROUNDS } from './constants';
import { SOUK_ITEMS, SOUK_LIKES, counterOffer, offerFor, settle, soukItem, startHaggle, type Haggle } from './souk';
import { newWeek } from './week';

const never = () => 0.999999;
const always = () => 0;
const haggle = (itemId: string, price: number, round = 0): Haggle => ({ itemId, price, round });
const bag = SOUK_ITEMS.find((item) => item.kind === 'bags')!;

describe('the souk items', () => {
  it('has at least 20 items of the eight kinds, each priced 100 to 1,500 dh', () => {
    expect(SOUK_ITEMS.length).toBeGreaterThanOrEqual(20);
    expect(new Set(SOUK_ITEMS.map((item) => item.id)).size).toBe(SOUK_ITEMS.length);
    expect(new Set(SOUK_ITEMS.map((item) => item.kind))).toEqual(new Set(['sneakers', 'bags', 'watches', 'clothes', 'perfume', 'lanterns', 'spices', 'slippers']));
    for (const item of SOUK_ITEMS) {
      expect(item.price).toBeGreaterThanOrEqual(100);
      expect(item.price).toBeLessThanOrEqual(1500);
      expect(item.price % 5).toBe(0);
    }
  });

  it('carries the design names and no real brand', () => {
    const names = SOUK_ITEMS.map((item) => item.name);
    expect(names).toContain('New Balanz 9060');
    expect(names).toContain('Air Farce 1');
    const text = SOUK_ITEMS.map((item) => `${item.name} ${item.fake}`).join(' ');
    expect(text).not.toMatch(/\b(nike|adidas|puma|gucci|vuitton|rolex|omega|lacoste|chanel|dior|supreme|balance|jordan)\b/i);
  });

  it('offers Huu sneakers only, and the others anything but sneakers', () => {
    const rand = mulberry32(1);
    const seen: Record<string, Set<string>> = {};
    for (const id of CHARACTER_IDS) for (let i = 0; i < 300; i++) (seen[id] ??= new Set()).add(offerFor(id, 'spices', rand).kind);
    expect(seen.huu).toEqual(new Set(['sneakers']));
    for (const id of CHARACTER_IDS.filter((entry) => entry !== 'huu')) expect(seen[id]).toEqual(new Set(['bags', 'watches', 'clothes', 'perfume', 'spices']));
  });

  it('the same seed gives the same offers', () => {
    const run = () => {
      const rand = mulberry32(7);
      return Array.from({ length: 20 }, () => {
        const item = offerFor('luiz', 'lanterns', rand);
        return `${item.id}:${startHaggle(item.id, rand).price}`;
      });
    };
    expect(run()).toEqual(run());
  });
});

describe('haggling', () => {
  it('opens at twice the fair price, give or take 10 %', () => {
    expect(startHaggle(bag.id, () => 0).price).toBe(Math.round((bag.price * 1.8) / 5) * 5);
    expect(startHaggle(bag.id, () => 0.5).price).toBe(bag.price * 2);
    expect(startHaggle(bag.id, never).price).toBe(Math.round((bag.price * 2.2) / 5) * 5);
  });

  it('rule 1: the price never goes up and never goes below the fair price', () => {
    for (let seed = 1; seed < 300; seed++) {
      const rand = mulberry32(seed);
      let h = startHaggle(SOUK_ITEMS[seed % SOUK_ITEMS.length]!.id, rand);
      const fair = soukItem(h.itemId)!.price;
      for (let i = 0; i < 6; i++) {
        const result = counterOffer(h, Math.round(h.price * (0.3 + rand() * 0.6)), rand);
        expect(result.haggle.price).toBeLessThanOrEqual(h.price);
        expect(result.haggle.price).toBeGreaterThanOrEqual(fair);
        if (result.outcome !== 'counter') break;
        h = result.haggle;
      }
    }
  });

  it('rule 2: at or above his price is accepted at his price', () => {
    const h = haggle(bag.id, bag.price * 2);
    for (const amount of [h.price, h.price + 500]) expect(counterOffer(h, amount, never)).toMatchObject({ outcome: 'accepted', price: h.price });
  });

  it('rule 2: between fair and his price the chance grows with the offer, else he comes down', () => {
    const h = haggle(bag.id, bag.price * 2);
    const chance = (amount: number) => {
      const rand = mulberry32(amount);
      let taken = 0;
      for (let i = 0; i < 4000; i++) if (counterOffer(h, amount, rand).outcome === 'accepted') taken++;
      return taken / 4000;
    };
    const low = chance(bag.price);
    const high = chance(Math.round(bag.price * 1.8));
    expect(low).toBeGreaterThan(0.1);
    expect(high).toBeGreaterThan(low + 0.4);
    expect(high).toBeLessThan(1);
    expect(counterOffer(h, bag.price + 100, always)).toMatchObject({ outcome: 'accepted', price: bag.price + 100 });
    const no = counterOffer(h, bag.price + 100, never);
    expect(no.outcome).toBe('counter');
    expect(no.haggle.price).toBeLessThan(h.price);
    expect(no.haggle.round).toBe(1);
  });

  it('rule 2: under fair but not insulting is never accepted, and he comes down', () => {
    const h = haggle(bag.id, bag.price * 2);
    const result = counterOffer(h, bag.price - 5, always);
    expect(result.outcome).toBe('counter');
    expect(result.haggle.price).toBeLessThan(h.price);
  });

  it('rule 2: under 30 % of his price offends him', () => {
    const h = haggle(bag.id, 1000);
    expect(counterOffer(h, 299, always).outcome).toBe('insulted');
    expect(counterOffer(h, 300, never).outcome).toBe('counter');
  });

  it('rule 3: after the last round he accepts or leaves', () => {
    const h = haggle(bag.id, bag.price * 2, HAGGLE_ROUNDS - 1);
    expect(counterOffer(h, bag.price + 20, always).outcome).toBe('accepted');
    expect(counterOffer(h, bag.price + 20, never).outcome).toBe('left');
    expect(counterOffer(h, bag.price - 20, always).outcome).toBe('left');
  });
});

describe('the sale', () => {
  const funded = (cash: number) => {
    const week = newWeek();
    week.clock = 50;
    for (const id of CHARACTER_IDS) week.friends[id].cash = cash;
    return week;
  };

  it('rule 4: takes cash, not the bank', () => {
    expect(settle(funded(99), 'luiz', bag.id, 100, never)).toEqual({ ok: false, reason: 'not_enough_cash' });
    const sold = settle(funded(150), 'luiz', bag.id, 100, never);
    if (!sold.ok) throw new Error(sold.reason);
    expect(sold.week.friends.luiz.cash).toBe(50);
    expect(sold.week.friends.luiz.bank).toBe(2000);
    expect(sold.week.friends.luiz.souvenirs).toEqual([bag.id]);
  });

  it('refuses an unknown item or a price that is no price', () => {
    expect(settle(funded(1000), 'luiz', 'nothing', 100, never)).toEqual({ ok: false, reason: 'not_for_sale' });
    for (const price of [0, -5, 1.5, NaN]) expect(settle(funded(1000), 'luiz', bag.id, price, never)).toEqual({ ok: false, reason: 'bad_amount' });
  });

  it('rule 5: decides the fake at the sale, one in five, and it costs 5 happiness', () => {
    const fake = settle(funded(500), 'rafael', bag.id, 100, () => FAKE_CHANCE - 0.001);
    const real = settle(funded(500), 'rafael', bag.id, 100, () => FAKE_CHANCE);
    if (!fake.ok || !real.ok) throw new Error('refused');
    expect(fake.fake).toBe(true);
    expect(real.fake).toBe(false);
    expect(fake.week.friends.rafael.happiness).toBe(real.week.friends.rafael.happiness + FAKE_HAPPINESS);
  });

  it('gives 5 happiness, 10 for a liked kind and 15 for Huu\'s sneakers', () => {
    const gain = (id: (typeof CHARACTER_IDS)[number], kind: string) => {
      const sold = settle(funded(5000), id, SOUK_ITEMS.find((item) => item.kind === kind)!.id, 100, never);
      if (!sold.ok) throw new Error(sold.reason);
      return sold.week.friends[id].happiness - 70;
    };
    expect(gain('huu', 'sneakers')).toBe(BUY_SNEAKERS_HAPPINESS);
    for (const id of CHARACTER_IDS.filter((entry) => entry !== 'huu')) {
      const liked = SOUK_LIKES[id][0]!;
      expect(gain(id, liked)).toBe(BUY_LIKED_HAPPINESS);
      expect(gain(id, 'sneakers')).toBe(BUY_HAPPINESS);
    }
  });

  it('rule 6: sets lastSpend', () => {
    const sold = settle(funded(500), 'alexander', bag.id, 100, never);
    if (!sold.ok) throw new Error(sold.reason);
    expect(sold.week.friends.alexander.lastSpend).toBe(50);
  });
});
