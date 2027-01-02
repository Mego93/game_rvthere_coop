import { TICK_DT } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { dawnAt } from './dawn';
import { LAST_SECONDS, leaveMetro, newWalkHome, stepWalkHome, walkView } from '@lodgy/shared';

describe('the dawn', () => {
  it.each([0, 24, 120, 400])('goes from blue to peach without a jump when the last friend leaves at %s s', (last) => {
    const home = newWalkHome({ riding: ['huu', 'luiz'], seed: 1 });
    leaveMetro(home, 'huu');
    let before = dawnAt(walkView(home, 'huu')!);
    expect(before).toBe(0);
    for (let t = 0; t < last + LAST_SECONDS + 10; t += TICK_DT) {
      if (home.riding.length > 0 && t >= last) leaveMetro(home, 'luiz');
      stepWalkHome(home, TICK_DT, { huu: 1 });
      const now = dawnAt(walkView(home, 'huu')!);
      expect(now).toBeGreaterThanOrEqual(before - 1e-9);
      expect(now - before).toBeLessThan(0.002);
      before = now;
    }
    expect(before).toBe(1);
  });
});
