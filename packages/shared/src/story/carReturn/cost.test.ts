import { describe, expect, it } from 'vitest';
import { CHARACTER_IDS, type CharacterId } from '../../characters';
import { newWeek, type Week } from '../week';
import { conditionCost, fuelCost, returnBill, settleReturn, splitBill } from './cost';

const rich = (cash: number, bank: number): Week => {
  const week = newWeek();
  for (const id of CHARACTER_IDS) Object.assign(week.friends[id], { cash, bank, happiness: 50 });
  week.clock = 123;
  return week;
};
const sum = (shares: Partial<Record<CharacterId, number>>) => Object.values(shares).reduce((a, b) => a + b, 0);

describe('costs', () => {
  it('charges fuel below 70 % rising evenly to 400', () => {
    expect([1, 0.7, 0.35, 0, -1, 2].map(fuelCost)).toEqual([0, 0, 200, 400, 400, 0]);
    expect(fuelCost(0.69)).toBe(6);
  });

  it('charges condition below 80 % rising evenly to 600', () => {
    expect([1, 0.8, 0.4, 0, -1, 2].map(conditionCost)).toEqual([0, 0, 300, 600, 600, 0]);
    expect(conditionCost(0.79)).toBe(8);
  });

  it('adds up a bill, free when both are free', () => {
    expect(returnBill({ fuel: 0.9, health: 0.9 })).toEqual({ fuel: 0, condition: 0, total: 0, free: true });
    expect(returnBill({ fuel: 0, health: 0 })).toEqual({ fuel: 400, condition: 600, total: 1000, free: false });
  });

  it('splits into whole shares that add up, the first friends paying the odd dirhams', () => {
    for (let count = 1; count <= 6; count += 1) {
      const present = CHARACTER_IDS.slice(0, count);
      for (const total of [0, 1, 7, 100, 1000]) {
        const shares = splitBill(total, present);
        expect(sum(shares)).toBe(total);
        const values = present.map((id) => shares[id]!);
        expect(values.every(Number.isInteger)).toBe(true);
        expect([...values].sort((a, b) => b - a)).toEqual(values);
        expect(values[0]! - values[count - 1]!).toBeLessThanOrEqual(1);
      }
    }
    expect(splitBill(100, [])).toEqual({});
  });
});

describe('settleReturn', () => {
  const bill = returnBill({ fuel: 0, health: 1 });

  it('takes cash before the bank, and leaves the given week alone', () => {
    const week = rich(50, 1000);
    const before = JSON.stringify(week);
    const next = settleReturn(week, ['sounile', 'huu'], bill);
    expect(JSON.stringify(week)).toBe(before);
    expect(next.friends.sounile).toMatchObject({ cash: 0, bank: 850, happiness: 50 });
    expect(next.friends.huu).toMatchObject({ cash: 0, bank: 850 });
    expect(next.friends.luiz).toMatchObject({ cash: 50, bank: 1000 });
  });

  it('never takes a friend with too little under zero', () => {
    const next = settleReturn(rich(10, 5), ['huu'], bill);
    expect(next.friends.huu).toMatchObject({ cash: 0, bank: 0 });
  });

  it('counts as spending for Alexander, present or not, when something is charged', () => {
    expect(settleReturn(rich(0, 1000), ['huu'], bill).friends.alexander).toMatchObject({ lastSpend: 123, bank: 1000 });
    expect(settleReturn(rich(0, 1000), ['huu'], returnBill({ fuel: 1, health: 1 })).friends.alexander.lastSpend).toBeNull();
  });

  it('gives 5 happiness to each present friend when free, at most 100', () => {
    const week = rich(0, 1000);
    week.friends.huu.happiness = 98;
    const next = settleReturn(week, ['huu', 'luiz'], returnBill({ fuel: 1, health: 1 }));
    expect([next.friends.huu.happiness, next.friends.luiz.happiness, next.friends.rafael.happiness]).toEqual([100, 55, 50]);
    expect(next.friends.luiz.bank).toBe(1000);
  });
});
