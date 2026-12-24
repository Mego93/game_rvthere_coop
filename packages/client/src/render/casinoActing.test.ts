import { CASINO_CLOTH, CASINO_WHEEL_ORDER, CASINO_WHEEL_SECONDS } from '@lodgy/shared';
import { describe, expect, test } from 'vitest';
import { chipsFor, spinAt } from './casinoActing';

const SLICE = (Math.PI * 2) / CASINO_WHEEL_ORDER.length;
const pocketUnderBall = ({ wheel, ball }: { wheel: number; ball: number }) => {
  const k = Math.round((((wheel - ball) / SLICE) % 37 + 37) % 37) % 37;
  return CASINO_WHEEL_ORDER[k];
};

describe('the wheel and the cloth', () => {
  test('the ball ends in the drawn pocket and rides it', () => {
    for (let drawn = 0; drawn <= 36; drawn++) {
      expect(pocketUnderBall(spinAt(CASINO_WHEEL_SECONDS, drawn))).toBe(drawn);
      expect(pocketUnderBall(spinAt(CASINO_WHEEL_SECONDS + 3, drawn))).toBe(drawn);
    }
  });

  test('it runs on the rim first, against the wheel, and falls towards the end without a jump', () => {
    const start = spinAt(0.5, 4);
    const next = spinAt(0.6, 4);
    expect(next.wheel).toBeGreaterThan(start.wheel);
    expect(next.ball).toBeLessThan(start.ball);
    expect(start.share).toBeGreaterThan(0.85);
    expect(spinAt(CASINO_WHEEL_SECONDS, 4).share).toBeLessThan(0.7);
    for (let t = 0; t < CASINO_WHEEL_SECONDS; t += 1 / 60) {
      const [a, b] = [spinAt(t, 4), spinAt(t + 1 / 60, 4)];
      expect(Math.abs(b.share - a.share)).toBeLessThan(0.06);
      expect(Math.abs(b.ball - a.ball)).toBeLessThan(0.5);
    }
  });

  test('each bet lies inside its own cell, apart from the others, higher when bigger', () => {
    const chips = chipsFor({ rafael: { kind: 'red', amount: 100 }, huu: { kind: 'red', amount: 5 }, luiz: { kind: 'number', number: 17, amount: 10 }, nandan: { kind: 'dozen2', amount: 20 } });
    const cell = (name: unknown) => CASINO_CLOTH.find((c) => c.cell === name)!;
    for (const [id, name] of [['rafael', 'red'], ['huu', 'red'], ['luiz', 17], ['nandan', 'dozen-2']] as const) {
      const mine = chips.filter((c) => c.id === id);
      const c = cell(name);
      expect(mine.length).toBeGreaterThan(0);
      for (const chip of mine) expect(Math.abs(chip.x - c.x) < c.w / 2 && Math.abs(chip.z - c.z) < c.d / 2).toBe(true);
    }
    const of = (id: string) => chips.filter((c) => c.id === id);
    expect(of('rafael').length).toBeGreaterThan(of('huu').length);
    expect(Math.hypot(of('rafael')[0]!.x - of('huu')[0]!.x, of('rafael')[0]!.z - of('huu')[0]!.z)).toBeGreaterThan(0.04);
  });
});
