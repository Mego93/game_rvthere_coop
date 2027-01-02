import { describe, expect, test } from 'vitest';
import { createStageSwap } from './stageSwap';

function rig(holds: Partial<Record<string, number>> = {}) {
  const log: string[] = [];
  const swap = createStageSwap('flight', (kind) => {
    let waits = holds[kind] ?? 0;
    log.push(`open ${kind}`);
    return { kind, leave: () => waits-- <= 0, dispose: () => log.push(`close ${kind}`) };
  });
  return { log, swap };
}

describe('one stage giving way to the next', () => {
  test('at once, and the same stage named again does nothing', () => {
    const { log, swap } = rig();
    swap.change('flight');
    swap.change('metro');
    expect(log).toEqual(['open flight', 'close flight', 'open metro']);
    expect(swap.stage().kind).toBe('metro');
    expect(swap.waiting()).toBe(false);
  });

  test('a stage that is still leaving is kept until it may go', () => {
    const { log, swap } = rig({ metro: 2 });
    swap.change('metro');
    swap.change('street');
    expect(swap.kind()).toBe('metro');
    expect(swap.waiting()).toBe(true);
    swap.change('street');
    swap.step();
    expect(swap.kind()).toBe('metro');
    swap.step();
    expect(log.at(-1)).toBe('open street');
    expect(swap.kind()).toBe('street');
  });

  test('disposing closes the one that is open', () => {
    const { log, swap } = rig();
    swap.stage();
    swap.dispose();
    expect(log).toEqual(['open flight', 'close flight']);
  });
});
