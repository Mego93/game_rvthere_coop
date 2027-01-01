import { describe, expect, it } from 'vitest';
import { createViewBuffer } from './buffer';

const blend = (a: { x: number; name: string }, b: { x: number; name: string }, t: number) => ({ x: a.x + (b.x - a.x) * t, name: b.name });

describe('the side views as they arrive', () => {
  it('has nothing before the first, then shows the world a moment behind, blended', () => {
    const buffer = createViewBuffer(blend, 0.1);
    expect(buffer.sample(1)).toBeNull();
    buffer.push({ x: 0, name: 'a' }, 1);
    expect(buffer.sample(1)).toEqual({ x: 0, name: 'a' });
    buffer.push({ x: 10, name: 'b' }, 1.05);
    expect(buffer.sample(1.125)!.x).toBeCloseTo(5);
    expect(buffer.sample(2)).toEqual({ x: 10, name: 'b' });
  });

  it('starts over after a long silence, such as a pause', () => {
    const buffer = createViewBuffer(blend, 0.1);
    buffer.push({ x: 0, name: 'a' }, 1);
    buffer.push({ x: 10, name: 'b' }, 5);
    expect(buffer.sample(5)).toEqual({ x: 10, name: 'b' });
  });
});
