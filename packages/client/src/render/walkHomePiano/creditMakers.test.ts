import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { creditMakers } from './creditMakers';

const file = readFileSync(new URL('../../../public/CREDITS.md', import.meta.url), 'utf8');
const shown = (name: string) => (name.length > 24 ? `${name.slice(0, 23).trimEnd()}…` : name);

describe('the makers named in the credits file', () => {
  const makers = creditMakers(file);

  it('are each there once, in the file\'s order', () => {
    for (const name of ['Merc_TV', 'Libau Media', 'lionsharp', 'bilgehan.korkmaz', 'Colin.Greenall', 'Марк', 'MH...', 'Rob Tuytel', 'Rasmus Andersson', 'Meir Sadan', 'maxipub']) expect(makers).toContain(name);
    expect(new Set(makers).size).toBe(makers.length);
    expect(makers.indexOf('Merc_TV')).toBeLessThan(makers.indexOf('maxipub'));
  });

  it('leave no "by X" entry without its maker', () => {
    const entries = file.split('\n').filter((line) => /^- "[^"]+" by /.test(line));
    expect(entries.length).toBeGreaterThan(100);
    for (const line of entries) {
      const by = line.replace(/^- "[^"]+" by /, '').split(/ \(|\. Source:|, /)[0]!;
      for (const name of by.split(' and ')) expect(makers, line).toContain(shown(name));
    }
  });

  it('are short, and free of addresses and licence text', () => {
    for (const name of makers) {
      expect(name.length, name).toBeLessThanOrEqual(24);
      expect(name).not.toMatch(/https?:|www\.|\.com\/|CC BY|CC0|Licence|Source|`/);
      expect(name).toMatch(/\p{L}/u);
    }
  });

  it('are none where there is nothing to read', () => {
    for (const text of ['', 'nothing to read here']) expect(creditMakers(text)).toEqual([]);
  });
});
