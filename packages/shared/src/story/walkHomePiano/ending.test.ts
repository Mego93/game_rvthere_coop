import { describe, expect, test } from 'vitest';
import { endingAt, endingStart } from './ending';

describe('after the door', () => {
  test('7: buzz 2, photo 8, inside 3, light 3, dark 2, words 5', () => {
    expect((['buzz', 'photo', 'inside', 'light', 'dark', 'words', 'done'] as const).map(endingStart)).toEqual([0, 2, 10, 13, 16, 18, 23]);
    expect(endingAt(0)).toEqual({ stage: 'buzz', into: 0, length: 2 });
    expect(endingAt(2)).toEqual({ stage: 'photo', into: 0, length: 8 });
    expect(endingAt(17)).toEqual({ stage: 'dark', into: 1, length: 2 });
    expect(endingAt(100)).toEqual({ stage: 'done', into: 77, length: 0 });
    expect(endingAt(-1)).toEqual({ stage: 'buzz', into: 0, length: 2 });
  });
});
