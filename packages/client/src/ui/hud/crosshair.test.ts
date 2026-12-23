import { describe, expect, it } from 'vitest';
import { crosshairOpen, crosshairShown } from './crosshair';

describe('step 46: the crosshair', () => {
  it('opens while moving or for 0.2 s after a shot', () => {
    expect(crosshairOpen(0, 10)).toBe(false);
    expect(crosshairOpen(2, 10)).toBe(true);
    expect(crosshairOpen(0, 0.1)).toBe(true);
    expect(crosshairOpen(0, 0.25)).toBe(false);
  });
  it('shows on foot, and in third person only when armed', () => {
    const on = { onFoot: true, firstPerson: true, armed: false };
    expect(crosshairShown(on)).toBe(true);
    expect(crosshairShown({ ...on, firstPerson: false })).toBe(false);
    expect(crosshairShown({ ...on, firstPerson: false, armed: true })).toBe(true);
    expect(crosshairShown({ ...on, onFoot: false, armed: true })).toBe(false);
  });
});
