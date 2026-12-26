import { describe, expect, test } from 'vitest';
import { TICK_DT } from '../constants';
import { lieDown, newNap, newOwnGames, ownGamesDone, ownGamesFull, ownGamesView, rouse, stepNap, stepOwnGames, type OwnGames } from './ownGame';

const code = (g: OwnGames, seconds: number, sessions: Parameters<typeof stepOwnGames>[2]) => {
  for (let i = 0; i < Math.round(seconds / TICK_DT); i++) stepOwnGames(g, TICK_DT, sessions);
};
const at = (id: 'huu' | 'luiz' | 'sounile' | 'rafael', laptop: string) => ({ id, laptop });

describe('a game of one’s own', () => {
  test('1.25 % a second, 80 s alone, 1.5 times for Sunil', () => {
    const g = newOwnGames(['huu', 'sounile'], 0);
    code(g, 40, [at('huu', 'a'), at('sounile', 'b')]);
    expect(ownGamesView(g, ['huu', 'sounile']).progress).toEqual({ huu: 50, sounile: 75 });
    code(g, 45, [at('huu', 'a'), at('sounile', 'b')]);
    expect(ownGamesView(g, ['huu', 'sounile']).progress).toEqual({ huu: 100, sounile: 100 });
  });
  test('a second friend at the laptop adds his speed to the owner’s game; a third adds nothing', () => {
    const g = newOwnGames(['huu', 'sounile', 'luiz'], 0);
    code(g, 8, [at('huu', 'a'), at('sounile', 'a'), at('luiz', 'a')]);
    expect(ownGamesView(g, ['huu', 'sounile', 'luiz'])).toEqual({ progress: { huu: 25, sounile: 0, luiz: 0 }, helping: { sounile: 'huu' } });
  });
  test('done at 50 % for everyone here, full at 100 %', () => {
    const g = newOwnGames(['huu', 'luiz'], 0);
    code(g, 40, [at('huu', 'a')]);
    expect(ownGamesDone(g, ['huu', 'luiz'])).toBe(false);
    expect(ownGamesDone(g, ['huu'])).toBe(true);
    expect(ownGamesDone(g, [])).toBe(false);
    expect(ownGamesFull(g, ['huu'])).toBe(false);
    code(g, 41, [at('huu', 'a')]);
    expect(ownGamesFull(g, ['huu'])).toBe(true);
  });
  test('a friend who joins starts at 0, one reopening the afternoon where it says', () => {
    expect(ownGamesView(newOwnGames(['huu'], 50), ['huu', 'rafael']).progress).toEqual({ huu: 50, rafael: 0 });
  });
});

describe('the nap', () => {
  const sleep = (n: ReturnType<typeof newNap>, seconds: number) => {
    let relief = 0;
    for (let i = 0; i < Math.round(seconds / TICK_DT); i++) relief += stepNap(n, TICK_DT).huu ?? 0;
    return relief;
  };
  test('takes 2 a second, 30 at most in the day', () => {
    const n = newNap();
    lieDown(n, 'huu');
    expect(sleep(n, 5)).toBeCloseTo(10);
    expect(sleep(n, 20)).toBeCloseTo(20);
    expect(sleep(n, 5)).toBe(0);
  });
  test('napped after 10 s of lying in all, and getting up stops it', () => {
    const n = newNap();
    lieDown(n, 'huu');
    sleep(n, 6);
    rouse(n, 'huu');
    expect(sleep(n, 6)).toBe(0);
    expect(n.napped).toEqual([]);
    lieDown(n, 'huu');
    sleep(n, 4);
    expect(n.napped).toEqual(['huu']);
    expect(n.lying).toEqual(['huu']);
  });
});
