import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHARACTER_IDS, CHARACTER_NAMES } from '@lodgy/shared';
import { creditCards, MADE_BY } from './creditCards';

const file = readFileSync(new URL('../../../public/CREDITS.md', import.meta.url), 'utf8');
const names = CHARACTER_IDS.map((id) => CHARACTER_NAMES[id]!);
const artistCards = (text: string | null) => creditCards(text).slice(4);
const shown = (name: string) => (name.length > 24 ? `${name.slice(0, 23).trimEnd()}…` : name);

describe('the credits on the walls (rule 9)', () => {
  const cards = creditCards(file);
  const artists = artistCards(file).flatMap((card) => card.lines);

  it('puts the six friends on two cards, then who made it, then the tools', () => {
    expect(cards[0]!.lines).toEqual(names.slice(0, 3));
    expect(cards[1]!.lines).toEqual(names.slice(3, 6));
    expect(cards[2]).toEqual({ title: 'Made by', lines: [MADE_BY] });
    expect(MADE_BY).toBe('Six friends who were there');
    expect(cards[3]!.lines).toEqual(['Three.js', 'Rapier', 'Vite', 'TypeScript', 'MakeHuman']);
  });

  it('reads the artists of the served file, each once, in its order, eight a card', () => {
    for (const name of ['Merc_TV', 'Libau Media', 'lionsharp', 'bilgehan.korkmaz', 'Colin.Greenall', 'Марк', 'MH...', 'Rob Tuytel', 'Rasmus Andersson', 'Meir Sadan', 'maxipub']) expect(artists).toContain(name);
    expect(new Set(artists).size).toBe(artists.length);
    expect(artists.indexOf('Merc_TV')).toBeLessThan(artists.indexOf('maxipub'));
    const groups = artistCards(file);
    expect(groups.slice(0, -1).every((card) => card.lines.length === 8)).toBe(true);
    expect(groups.at(-1)!.lines.length).toBeLessThanOrEqual(8);
  });

  it('leaves no "by X" entry of the file without its artist', () => {
    const entries = file.split('\n').filter((line) => /^- "[^"]+" by /.test(line));
    expect(entries.length).toBeGreaterThan(100);
    for (const line of entries) {
      const by = line.replace(/^- "[^"]+" by /, '').split(/ \(|\. Source:|, /)[0]!;
      for (const name of by.split(' and ')) expect(artists, line).toContain(shown(name));
    }
  });

  it('keeps every line short and free of addresses and licence text', () => {
    for (const card of cards) {
      expect(card.title.length).toBeGreaterThan(0);
      for (const line of card.lines) {
        if (card !== cards[2]) expect(line.length, line).toBeLessThanOrEqual(24);
        expect(line).not.toMatch(/https?:|www\.|\.com\/|CC BY|CC0|Licence|Source|`/);
        expect(line).toMatch(/\p{L}/u);
      }
    }
  });

  it('says where the list is when there is no file, or nothing in it', () => {
    for (const text of [null, '', 'nothing to read here']) {
      const fallback = creditCards(text);
      expect(fallback).toHaveLength(5);
      expect(fallback[4]!.lines.join(' ')).toContain('in the menu');
      expect(fallback.slice(0, 4)).toEqual(cards.slice(0, 4));
    }
  });
});
