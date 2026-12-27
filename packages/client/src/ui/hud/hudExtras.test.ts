import { describe, expect, it } from 'vitest';
import { centreText, walletText } from './hudExtras';

describe('step 46: the clock, the line under it and the money', () => {
  const base = { timer: '4:12.0', goal: { bearing: 0, distance: 339.6 }, story: null, race: false };
  it('is the run time over the distance left', () => {
    expect(centreText(base)).toEqual({ clock: '4:12.0', sub: '340 m', warn: false });
    expect(centreText({ ...base, goal: null })).toEqual({ clock: '4:12.0', sub: '', warn: false });
  });
  it('in story mode shows the day and hour, and the night warning', () => {
    expect(centreText({ ...base, story: { day: 1, clock: '14:20', night: false } }).sub).toBe('Day 1 14:20');
    expect(centreText({ ...base, story: { day: 0, clock: '14:20', night: false } }).sub).toBe('Test day 14:20');
    expect(centreText({ ...base, story: { day: 1, clock: '23:00', night: true } })).toMatchObject({ sub: 'Go to bed', warn: true });
  });
  it('is empty in a buggy race, whose own clock sits there', () => {
    expect(centreText({ ...base, race: true })).toEqual({ clock: '', sub: '', warn: false });
  });
  it('has no day and hour while the clock stands still, from Friday’s alarm to the return', () => {
    const story = { day: 6, clock: '08:00', night: false };
    expect(centreText({ ...base, story, still: true }).sub).toBe('');
    expect(centreText({ ...base, story, still: true, outing: true }).sub).toBe('340 m');
  });

  it('money is dirhams in story mode, else coins in dollars', () => {
    expect(walletText(7, null)).toBe('$7');
    expect(walletText(7, 1450)).toBe('1,450 dh');
  });
  it('on a story outing also shows the distance, and the shared coins beside the dirhams', () => {
    const story = { day: 1, clock: '14:20', night: false };
    expect(centreText({ ...base, story, outing: true }).sub).toBe('Day 1 14:20 · 340 m');
    expect(centreText({ ...base, story, outing: true, goal: null }).sub).toBe('Day 1 14:20');
    expect(walletText(7, 1450, true)).toBe('1,450 dh · $7');
    expect(walletText(7, null, true)).toBe('$7');
  });
});
