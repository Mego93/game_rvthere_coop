import { describe, expect, test } from 'vitest';
import { CHARACTER_IDS, type CharacterId } from '../../characters';
import { TICK_DT } from '../../constants';
import { loungeView, newLounge, stepLounge, type LoungeEffect } from './lounge';
import { loungeBotInputs } from './loungeBots';

const whole = (present: CharacterId[], seed: number, bots: boolean) => {
  const l = newLounge({ seed, present, suits: [] });
  const effects: LoungeEffect[] = [];
  for (let i = 0; i < 120 * 60 && l.phase !== 'done'; i++) effects.push(...stepLounge(l, TICK_DT, bots ? loungeBotInputs(l, present) : {}, present));
  return { l, effects };
};

describe('scripted friends', () => {
  test('groups of one to six finish and score 60 or more', () => {
    for (let n = 1; n <= 6; n++) {
      for (let seed = 0; seed < 5; seed++) {
        for (const present of [CHARACTER_IDS.slice(0, n), [...CHARACTER_IDS].reverse().slice(0, n)]) {
          const { l, effects } = whole([...present], seed, true);
          expect(l.phase).toBe('done');
          for (const result of l.results) expect(result.score).toBeGreaterThanOrEqual(60);
          expect(effects.at(-1)).toMatchObject({ kind: 'done', happiness: 5 });
        }
      }
    }
  });
  test('no friend ever moves faster than 7 m/s', () => {
    for (let n = 1; n <= 6; n++) {
      for (const present of [CHARACTER_IDS.slice(0, n), [...CHARACTER_IDS].reverse().slice(0, n)]) {
        for (let seed = 0; seed < 4; seed++) {
          const l = newLounge({ seed, present, suits: [] });
          // Odd seeds leave everyone at the ends of the lane between videos.
          let last = new Map(loungeView(l).friends.map((f) => [f.id, f.x]));
          let fastest = 0;
          for (let i = 0; i < 120 * 60 && l.phase !== 'done'; i++) {
            const inputs = loungeBotInputs(l, present);
            if (seed % 2 === 1 && l.phase !== 'video') present.forEach((id, k) => { inputs[id] = { move: k % 2 ? 1 : -1, use: false }; });
            stepLounge(l, TICK_DT, inputs, present);
            const now = new Map(loungeView(l).friends.map((f) => [f.id, f.x]));
            for (const [id, x] of now) fastest = Math.max(fastest, Math.abs(x - last.get(id)!) / TICK_DT);
            last = now;
          }
          expect(l.phase).toBe('done');
          expect(fastest).toBeLessThanOrEqual(7 + 1e-6);
        }
      }
    }
  });
  test('one films, one lights, others stop, Luiz leans once', () => {
    const { effects } = whole([...CHARACTER_IDS], 3, true);
    for (const kind of ['phone', 'light', 'complain']) expect(effects.filter((e) => e.kind === kind)).toHaveLength(3);
    expect(effects.some((e) => e.kind === 'turnedBack')).toBe(true);
  });
  test('the excepted friend gets no inputs, and the state is not touched', () => {
    const l = newLounge({ seed: 1, present: ['alexander', 'huu'], suits: [] });
    stepLounge(l, 4, {}, ['alexander', 'huu']);
    const copy = JSON.stringify(l);
    const inputs = loungeBotInputs(l, ['alexander', 'huu'], 'huu');
    expect(Object.keys(inputs)).toEqual(['alexander']);
    expect(JSON.stringify(l)).toBe(copy);
  });
  test('a group that does nothing finishes too', () => {
    for (let n = 1; n <= 6; n++) expect(whole(CHARACTER_IDS.slice(0, n), n, false).l.phase).toBe('done');
  });
});
