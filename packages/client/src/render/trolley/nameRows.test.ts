import { describe, expect, it } from 'vitest';
import { nameRows } from './nameRows';

const tag = (id: string, x: number, y = 0, width = 1) => ({ id, x, y, width });

describe('names that would run into each other', () => {
  it('stay where they are when apart', () => {
    expect(nameRows([tag('a', 0), tag('b', 1.2), tag('c', 2.4)], 0.36)).toEqual({ a: 0, b: 0, c: 0 });
  });

  it('are stacked, the first given keeping its place', () => {
    expect(nameRows([tag('a', 0), tag('b', 0.6), tag('c', 0.3)], 0.36)).toEqual({ a: 0, b: 1, c: 2 });
  });

  it('use a row again once there is room in it', () => {
    expect(nameRows([tag('a', 0), tag('b', 0.6), tag('c', 1.2)], 0.36)).toEqual({ a: 0, b: 1, c: 0 });
  });

  it('count how high each friend stands', () => {
    expect(nameRows([tag('a', 0, 0), tag('b', 0, 1.5)], 0.36)).toEqual({ a: 0, b: 0 });
    // The second stands a line higher and needs no other; the third cannot then be raised into that name.
    expect(nameRows([tag('a', 0, 0), tag('b', 0, 0.36), tag('c', 0, 0)], 0.36)).toEqual({ a: 0, b: 0, c: 2 });
  });
});
