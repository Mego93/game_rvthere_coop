import { describe, expect, it } from 'vitest';
import { STAMP, dirhams, sheetOf } from './returnOverlay';

describe('the return sheet', () => {
  it('starts blank', () => {
    const sheet = sheetOf({});
    expect(sheet.rows.map((r) => r.value)).toEqual(['', '', '']);
    expect([sheet.total, sheet.stamp]).toEqual(['', '']);
    expect(sheet.shares).toEqual([]);
  });

  it('writes an amount or a tick as he looks', () => {
    const sheet = sheetOf({ fuel: 171, condition: 0, scratch: true });
    expect(sheet.rows.map((r) => [r.label, r.value, r.tone])).toEqual([
      ['Fuel', '171 dh', 'cost'],
      ['Condition', '✓', 'ok'],
      ['One scratch (ours)', '✓', 'ok'],
    ]);
  });

  it('names each share', () => {
    const sheet = sheetOf({ total: 119, shares: { huu: 60, luiz: 59 } });
    expect(sheet.total).toBe(dirhams(119));
    expect(sheet.shares).toEqual([{ name: 'Huu', amount: '60 dh' }, { name: 'Luiz', amount: '59 dh' }]);
  });

  it('stamps a perfect return and lists no shares', () => {
    const sheet = sheetOf({ total: 0, shares: { huu: 0 } });
    expect(sheet.stamp).toBe(STAMP);
    expect(sheet.shares).toEqual([]);
  });
});
