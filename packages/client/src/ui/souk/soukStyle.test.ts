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

describe('the area name on a phone', () => {
  test('keeps left of an open offer card', () => {
    expect(SOUK_STYLE).toMatch(/body\.souk-offer #souk-ui\.touch \.souk-banner \{ left: 27%;/);
  });
});

describe('the haggle chip on a phone', () => {
  test('starts below the eye button, which ends at 104 px', () => {
    expect(SOUK_STYLE).toContain('#souk-ui.touch .souk-chip { right: calc(160px + var(--safe-right)); top: calc(112px + var(--safe-top));');
  });
});

describe('the offer card on a narrow phone', () => {
  test('its column never grows past the card', () => {
    expect(SOUK_STYLE).toMatch(/\.souk-card \{[^}]*grid-template-columns: minmax\(0, 1fr\)/);
  });

  test('under 700 px it stops short of the action buttons and drops the picture', () => {
    const narrow = SOUK_STYLE.split('@media (max-width: 700px)')[1] ?? '';
    expect(narrow).toMatch(/#souk-ui\.touch \.souk-card \{ left: calc\(50% - 40px\); right: calc\(158px \+ var\(--safe-right\)\); min-width: 0; \}/);
    expect(narrow).toMatch(/#souk-ui\.touch \.souk-art \{ display: none; \}/);
  });
});

describe('the step buttons', () => {
  test('shrink with the card and do not spill out of it', () => {
    expect(SOUK_STYLE).toMatch(/\.souk-steps button \{ flex: 1; min-width: 0; \}/);
    expect(SOUK_STYLE).toContain('#souk-ui.touch .souk-card .souk-steps button, #souk-ui.touch .souk-card .souk-actions button { padding: 4px 0; }');
  });
});
