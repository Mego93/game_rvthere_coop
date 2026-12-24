import { describe, expect, it } from 'vitest';
import { beatIndex, beatPlausible } from './beat';

describe('beats', () => {
  it('names the beat hit, or none', () => {
    expect(beatIndex(5.5, 1, 5.5)).toBe(0);
    expect(beatIndex(5.5, 1, 7.69)).toBe(2);
    expect(beatIndex(5.5, 1, 7.8)).toBeNull();
    expect(beatIndex(5.5, 1, 4.5)).toBeNull();
  });

  it('believes a message that is near its beat and said to be in time', () => {
    expect(beatPlausible({ beat: 0, off: 0.2 }, 5, 5)).toBe(true);
    expect(beatPlausible({ beat: 0, off: -0.21 }, 5, 5)).toBe(false);
    expect(beatPlausible({ beat: 0, off: 0 }, 5, 4.7)).toBe(true);
    expect(beatPlausible({ beat: 0, off: 0 }, 5, 4.6)).toBe(false);
    expect(beatPlausible({ beat: 0, off: 0 }, 5, 6)).toBe(true);
    expect(beatPlausible({ beat: 0, off: 0 }, 5, 6.1)).toBe(false);
  });
});
