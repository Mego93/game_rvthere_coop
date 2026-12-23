import { describe, expect, test } from 'vitest';
import { SOUK_STYLE } from './soukStyle';

// The rules a desktop page reads: not the touch ones, not the short-screen block.
const desktop = SOUK_STYLE.split('@media')[0]!.split('\n').filter((line) => !line.includes('.touch'));

describe('the souk text on a desktop', () => {
  test('nothing is set under 12 px', () => {
    const sizes = desktop.flatMap((line) =>
      [...line.matchAll(/(?:font-size|font):[^;}]*/g)].map((rule) => ({ rule: rule[0], px: Number(/(?:clamp\()?(\d+(?:\.\d+)?)px/.exec(rule[0])?.[1] ?? Infinity) })),
    );
    expect(sizes.length).toBeGreaterThan(5);
    expect(sizes.filter((size) => size.px < 12 && size.px > 0)).toEqual([]);
  });

  test('the price and the money in hand never break', () => {
    expect(SOUK_STYLE).toMatch(/\.souk-price, \.souk-cash \{[^}]*white-space: nowrap/);
  });
});

describe('the tailor picker on a phone', () => {
  test('the action buttons and the slots are out of the way while it is open', () => {
    expect(SOUK_STYLE).toMatch(/body\.souk-picking #touch-actions, body\.souk-picking #touch-slots \{ visibility: hidden; \}/);
  });
});
