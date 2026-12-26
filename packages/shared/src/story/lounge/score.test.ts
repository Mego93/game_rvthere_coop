import { describe, expect, test } from 'vitest';
import { likesOf, videoScore } from './score';

const none = { framed: 0, good: 0, passers: 0, lit: 0, leaned: false };

describe('rules 21 and 22', () => {
  test('the parts add up and are clamped', () => {
    expect(videoScore(none)).toBe(0);
    expect(videoScore({ ...none, framed: 25 })).toBe(50);
    expect(videoScore({ ...none, good: 8 })).toBe(50);
    expect(videoScore({ ...none, framed: 25, passers: 2 })).toBe(40);
    expect(videoScore({ ...none, lit: 25, leaned: true })).toBe(20);
    expect(videoScore({ ...none, passers: 5 })).toBe(0);
    expect(videoScore({ framed: 25, good: 8, passers: 0, lit: 25, leaned: true })).toBe(100);
    expect(videoScore({ ...none, framed: 12.6 })).toBe(25);
  });
  test('likes rise with the score', () => {
    expect(likesOf(0)).toBe(3);
    expect(likesOf(100)).toBe(10000);
    for (let s = 1; s <= 100; s++) expect(likesOf(s)).toBeGreaterThan(likesOf(s - 1));
  });
});
