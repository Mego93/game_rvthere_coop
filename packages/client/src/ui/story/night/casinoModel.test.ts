import { isBet } from '@lodgy/shared';
import { describe, expect, test } from 'vitest';
import { CLOTH_CELLS, atTable, betName, casinoBoard, cellKey, maxBet, spinLine, stepAmount, tapCell } from './casinoModel';

describe('the cloth', () => {
  test('has every number and the seven chances', () => {
    expect(CLOTH_CELLS.filter((c) => c.kind === 'number').map((c) => c.number).sort((a, b) => a! - b!)).toEqual(Array.from({ length: 37 }, (_, i) => i));
    expect(CLOTH_CELLS.filter((c) => c.kind !== 'number').map((c) => c.kind).sort()).toEqual(['black', 'dozen1', 'dozen2', 'dozen3', 'even', 'odd', 'red']);
    expect(CLOTH_CELLS.find((c) => c.number === 1)).toMatchObject({ colour: 'red' });
    expect(CLOTH_CELLS.find((c) => c.number === 2)).toMatchObject({ colour: 'black' });
    expect(CLOTH_CELLS.find((c) => c.number === 0)).toMatchObject({ colour: 'green' });
  });
});

describe('bets', () => {
  test('go from 10 to 100, 20 on a number, never beyond what one has, in tens', () => {
    expect(maxBet('red', 1000)).toBe(100);
    expect(maxBet('number', 1000)).toBe(20);
    expect(maxBet('red', 75)).toBe(70);
    expect(maxBet('red', 5)).toBe(0);
    expect(stepAmount(10, -10)).toBe(10);
    expect(stepAmount(50, 10)).toBe(60);
    expect(stepAmount(100, 10)).toBe(100);
  });
  test('a tap places the amount, cut to what the cell takes; a tap on one’s own cell takes it back', () => {
    const red = CLOTH_CELLS.find((c) => c.kind === 'red')!;
    const seven = CLOTH_CELLS.find((c) => c.number === 7)!;
    expect(tapCell(undefined, red, 100, 500)).toEqual({ kind: 'red', amount: 100 });
    expect(tapCell(undefined, seven, 100, 500)).toEqual({ kind: 'number', number: 7, amount: 20 });
    expect(tapCell({ kind: 'red', amount: 100 }, red, 100, 500)).toBeNull();
    expect(tapCell({ kind: 'number', number: 7, amount: 20 }, seven, 10, 500)).toBeNull();
    expect(tapCell({ kind: 'red', amount: 100 }, seven, 10, 500)).toEqual({ kind: 'number', number: 7, amount: 10 });
    expect(tapCell(undefined, red, 50, 0)).toBeUndefined();
    for (const cell of CLOTH_CELLS) expect(isBet(tapCell(undefined, cell, 100, 500))).toBe(true);
    expect(cellKey({ kind: 'number', number: 7, amount: 10 })).toBe(cellKey(seven));
    expect(cellKey({ kind: 'red', amount: 10 })).toBe(cellKey(red));
  });
  test('are named', () => {
    expect(betName({ kind: 'number', number: 17, amount: 10 })).toBe('17');
    expect(betName({ kind: 'dozen2', amount: 10 })).toBe('13 to 24');
    expect(betName({ kind: 'red', amount: 10 })).toBe('Red');
  });
  test('the spin is told to the one who bet', () => {
    expect(spinLine({ kind: 'red', amount: 50 }, 1)).toEqual({ text: 'You win 50 dh', good: true });
    expect(spinLine({ kind: 'number', number: 7, amount: 20 }, 7)).toEqual({ text: 'You win 700 dh', good: true });
    expect(spinLine({ kind: 'red', amount: 50 }, 0)).toEqual({ text: 'You lose 50 dh', good: false });
    expect(spinLine(undefined, 7)).toBeNull();
  });
});

describe('the table', () => {
  test('can be bet at from within 3 m, on foot', () => {
    expect(atTable({ x: -0.3, z: 0.62 }, null)).toBe(true);
    expect(atTable({ x: 0, y: 0, z: 3.2 } as never, null)).toBe(true);
    expect(atTable({ x: 0, z: 3.4 }, null)).toBe(false);
    expect(atTable({ x: 0, z: 0 }, 'driver')).toBe(false);
    expect(atTable(null, null)).toBe(false);
  });
  test('the board shows each friend and the total, and says when the house keeps the rest', () => {
    const board = casinoBoard({ results: { huu: { net: 1000, capped: true }, luiz: { net: -60 } }, table: 940 });
    expect(board.rows).toEqual([
      { id: 'luiz', name: 'Luiz', net: '−60 dh', good: false, bad: true, note: null },
      { id: 'huu', name: 'Huu', net: '+1,000 dh', good: true, bad: false, note: 'The house keeps the rest' },
    ]);
    expect(board.table).toBe('Table +940 dh');
    expect(board.bonus).toBe('Up +5, down −3 happiness. The table is up: everyone +5');
    expect(casinoBoard({ results: {}, table: 0 }).bonus).toBe('Up +5, down −3 happiness');
  });
});
