import { describe, expect, test } from 'vitest';
import { hashSeed } from '../ambient';
import { quarter } from './quarter';

const pin = (value: unknown): number => hashSeed(JSON.stringify(value, (_, v: unknown) => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v)));

describe('the quarter under the jam (T9)', () => {
  test('is unchanged: its boxes, ground, checkpoints and lanes', () => {
    const { ground, terrain, walls, checkpoints, route, quarter: own } = quarter;
    expect({ all: pin({ ground, terrain, walls, checkpoints, route }), quarter: pin(own) }).toEqual({ all: 887923961, quarter: 506808981 });
  });
});
