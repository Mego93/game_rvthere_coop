import { describe, expect, it } from 'vitest';
import type { CharacterId } from '../characters';
import { seededRandom } from '../courses/marrakech.extras';
import { CASINO_BET_SECONDS } from './constants';
import { betValid, casinoResult, casinoView, newCasino, payout, placeBet, ready, stepCasino, type Bet, type Casino, type CasinoEffect } from './roulette';

const red = (amount = 100): Bet => ({ kind: 'red', amount });

// A table with each friend's own money beside the module.
function table(present: CharacterId[] = ['huu', 'luiz'], money = 5000, rand: () => number = () => 1.5 / 37) {
  const casino = newCasino();
  const purse: Partial<Record<CharacterId, number>> = Object.fromEntries(present.map((id) => [id, money]));
  const effects: CasinoEffect[] = [];
  let here = present;
  const step = (seconds: number) => {
    for (let i = 0; i < Math.max(1, Math.round(seconds * 10)); i++) {
      for (const e of stepCasino(casino, seconds ? 0.1 : 0, here, rand, (id) => purse[id] ?? 0)) {
        effects.push(e);
        if (e.kind === 'stake') purse[e.id] = (purse[e.id] ?? 0) - e.own;
        if (e.kind === 'pay') purse[e.id] = (purse[e.id] ?? 0) + e.cash;
      }
    }
  };
  step(0);
  const bet = (id: CharacterId, b: Bet | null) => placeBet(casino, id, b, purse[id] ?? 0);
  const view = () => casinoView(casino);
  // Closes by everyone's confirmation and runs to the next betting.
  const spin = () => {
    for (const id of here) ready(casino, id, true);
    step(0.1);
    step(10.2);
  };
  return { casino, purse, effects, step, bet, view, spin, set: (ids: CharacterId[]) => (here = ids) };
}

describe('the bets', () => {
  it('are whole tens from 10 to 100, at most 20 on a number, and no more than he has', () => {
    expect(betValid(red(), 100)).toBe(true);
    expect(betValid(red(), 90)).toBe(false);
    expect(betValid(red(15), 500)).toBe(false);
    expect(betValid({ kind: 'number', number: 0, amount: 30 }, 500)).toBe(false);
  });

  it('pay 1, 2 or 35 to 1, and zero takes all but the number 0', () => {
    const cases: [Bet, number, number][] = [
      [red(10), 1, 20], [red(10), 2, 0], [{ kind: 'black', amount: 10 }, 2, 20], [{ kind: 'odd', amount: 10 }, 7, 20], [{ kind: 'even', amount: 10 }, 8, 20],
      [{ kind: 'dozen1', amount: 10 }, 12, 30], [{ kind: 'dozen2', amount: 10 }, 13, 30], [{ kind: 'dozen3', amount: 10 }, 36, 30], [{ kind: 'dozen3', amount: 10 }, 24, 0],
      [{ kind: 'number', number: 17, amount: 10 }, 17, 360], [{ kind: 'number', number: 0, amount: 10 }, 0, 360], [{ kind: 'even', amount: 10 }, 0, 0], [{ kind: 'dozen1', amount: 10 }, 0, 0], [{ kind: 'black', amount: 10 }, 0, 0],
    ];
    for (const [bet, drawn, back] of cases) expect(payout(bet, drawn), `${bet.kind} ${drawn}`).toBe(back);
  });
});

describe('the casino', () => {
  it('gives 200 of chips once to every friend present or arriving', () => {
    const t = table(['huu']);
    expect(t.view().chips).toEqual({ huu: 200 });
    t.set(['huu', 'luiz']);
    t.step(0.1);
    t.set(['huu']);
    t.step(0.1);
    t.set(['huu', 'luiz']);
    t.step(0.1);
    expect(t.view().chips).toEqual({ huu: 200, luiz: 200 });
  });

  it('runs 8 spins of 15, 6 and 4 s, then the board for 12 s', () => {
    const t = table(['huu']);
    expect(t.view()).toMatchObject({ spin: 1, phase: 'bets' });
    t.step(15.05);
    expect(t.view().phase).toBe('wheel');
    t.step(6);
    expect(t.view().phase).toBe('result');
    t.step(4);
    expect(t.view()).toMatchObject({ spin: 2, phase: 'bets' });
    t.step(25.2 * 7);
    expect(t.view()).toMatchObject({ spin: 8, phase: 'board' });
    expect(t.effects.filter((e) => e.kind === 'ballDrop')).toHaveLength(8);
    t.step(12.1);
    expect(t.effects.at(-1)).toEqual({ kind: 'done' });
  });

  it('closes early when everyone present is ready, and draws only then', () => {
    let draws = 0;
    const t = table(['huu', 'luiz'], 5000, () => (draws++, 0.5));
    t.bet('huu', red());
    ready(t.casino, 'huu', true);
    t.step(1);
    expect(t.view().phase).toBe('bets');
    expect(t.view()).not.toHaveProperty('drawn');
    expect(draws).toBe(0);
    ready(t.casino, 'luiz', true);
    t.step(0.1);
    expect(t.view()).toMatchObject({ phase: 'wheel', drawn: 18 });
    expect(draws).toBe(1);
  });

  it('keeps one bet a friend, changed until it closes; a change needs a new confirmation', () => {
    const t = table(['huu']);
    ready(t.casino, 'huu', true);
    expect(t.bet('huu', red(50))).toBe(true);
    expect(t.view().ready).toEqual([]);
    expect(t.bet('huu', red(30))).toBe(true);
    expect(t.view().bets).toEqual({ huu: red(30) });
    expect(t.bet('huu', null)).toBe(true);
    expect(t.view().bets).toEqual({});
    t.step(15.1);
    expect(t.bet('huu', red())).toBe(false);
  });

  it('refuses a bet above chips, cash and bank, and takes the stake at closing: chips first', () => {
    const t = table(['huu'], 30);
    t.purse.huu = -200;
    expect(t.bet('huu', red(10))).toBe(false);
    t.purse.huu = 30;
    const u = table(['huu'], 30, () => 2.5 / 37);
    u.bet('huu', red(100));
    u.spin();
    expect(u.view().chips.huu).toBe(100);
    expect(u.effects.filter((e) => e.kind === 'stake')).toEqual([{ kind: 'stake', id: 'huu', own: 0 }]);
    u.bet('huu', red(100));
    u.spin();
    u.bet('huu', red(30));
    u.spin();
    expect(u.effects.filter((e) => e.kind === 'stake').at(-1)).toEqual({ kind: 'stake', id: 'huu', own: 30 });
    expect(u.bet('huu', red(10))).toBe(false);
  });

  it('rounds a stake he can no longer pay down to tens, and drops a bet under the least one', () => {
    const t = table(['huu', 'luiz'], 100, () => 2.5 / 37);
    for (let i = 0; i < 2; i++) {
      t.bet('huu', red(100));
      t.bet('luiz', red(100));
      t.spin();
    }
    t.bet('huu', red(100));
    t.bet('luiz', red(100));
    t.purse.huu = 47;
    t.purse.luiz = 6;
    t.step(CASINO_BET_SECONDS + 0.1);
    expect(t.view().phase).toBe('wheel');
    expect(t.view().bets).toEqual({ huu: red(40) });
    expect(t.purse).toEqual({ huu: 7, luiz: 6 });
  });

  it('pays all that comes back as cash, and counts a result against his own money only', () => {
    // 1 is red.
    const t = table(['huu'], 500);
    t.bet('huu', red(100));
    t.spin();
    expect(t.effects.filter((e) => e.kind === 'pay')).toEqual([{ kind: 'pay', id: 'huu', cash: 200 }]);
    expect(t.effects.some((e) => e.kind === 'win')).toBe(true);
    expect(t.view()).toMatchObject({ results: { huu: { net: 200 } }, table: 200 });
  });

  it('leaves the rest above +1,000 with the house, for the whole evening, and says so', () => {
    const t = table(['huu'], 5000, () => 17.5 / 37);
    const lucky: Bet = { kind: 'number', number: 17, amount: 20 };
    for (let i = 0; i < 3; i++) {
      t.bet('huu', lucky);
      t.spin();
    }
    expect(t.view().results.huu).toEqual({ net: 1000, capped: true });
    expect(casinoResult(t.casino).table).toBe(1000);
  });

  it('settles the bet of a friend who leaves, and gives a returner his result and no second chips', () => {
    const t = table(['huu', 'luiz']);
    t.bet('huu', red(100));
    t.set(['luiz']);
    t.spin();
    expect(t.effects.filter((e) => e.kind === 'pay')).toEqual([{ kind: 'pay', id: 'huu', cash: 200 }]);
    t.set(['huu', 'luiz']);
    t.step(0.1);
    expect(t.view().results.huu).toEqual({ net: 200 });
    expect(t.view().chips.huu).toBe(100);
  });

  it('ends with +5 up, -3 down, and +5 for all when the table is up', () => {
    const t = table(['huu', 'luiz', 'rafael'], 500);
    for (let i = 0; i < 8; i++) {
      // Huu wins on red with his chips and more; Luiz puts his own money on black.
      t.bet('huu', red(100));
      t.bet('luiz', { kind: 'black', amount: i < 3 ? 100 : 10 });
      t.spin();
    }
    const happiness = t.effects.filter((e) => e.kind === 'happiness');
    expect(happiness).toEqual([
      { kind: 'happiness', id: 'huu', amount: 5 }, { kind: 'happiness', id: 'huu', amount: 5 },
      { kind: 'happiness', id: 'luiz', amount: -3 }, { kind: 'happiness', id: 'luiz', amount: 5 },
      { kind: 'happiness', id: 'rafael', amount: 5 },
    ]);
    expect(t.effects.filter((e) => e.kind === 'board')).toHaveLength(1);
  });

  it('over 10,000 nights of everything on red, ends between +150 and +210 on average', () => {
    const rand = seededRandom('casino');
    let total = 0;
    for (let night = 0; night < 10_000; night++) {
      const casino: Casino = newCasino();
      let money = 100_000;
      const step = (dt: number) => {
        for (const e of stepCasino(casino, dt, ['huu'], rand, () => money)) {
          if (e.kind === 'stake') money -= e.own;
          if (e.kind === 'pay') money += e.cash;
        }
      };
      step(0);
      for (let spin = 0; spin < 8; spin++) {
        placeBet(casino, 'huu', red(100), money);
        ready(casino, 'huu', true);
        step(0);
        step(6);
        step(4);
      }
      total += casinoResult(casino).results.huu!.net;
    }
    expect(total / 10_000).toBeGreaterThan(150);
    expect(total / 10_000).toBeLessThan(210);
  });
});
