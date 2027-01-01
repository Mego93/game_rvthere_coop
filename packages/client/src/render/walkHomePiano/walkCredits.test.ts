import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHARACTER_IDS, CHARACTER_NAMES, PLAYER_COLOURS } from '@lodgy/shared';
import { CREDIT_PANELS, creditsFor } from './walkCredits';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const served = read('../../../public/CREDITS.md');
const root = read('../../../../../CREDITS.md');
const sounds = read('../../../public/sounds/LICENSE.md');
const walls = CREDIT_PANELS.flatMap((p) => p.lines.map((l) => l.text));
const titled = (title: string) => CREDIT_PANELS.filter((p) => p.title === title).flatMap((p) => p.lines.map((l) => l.text));

describe('the credits on the walls', () => {
  it('begin with the six friends in their colours, who made the game, and thanks', () => {
    expect(CREDIT_PANELS[0]!.lines).toEqual(Object.values(CHARACTER_NAMES).map((text, i) => ({ text, colour: PLAYER_COLOURS[i] })));
    expect(CREDIT_PANELS[1]!.title).toBe('Made by');
    expect(CREDIT_PANELS[3]!.title).toBe('Thank you');
  });

  it('name every author of CREDITS.md', () => {
    const authors = [...served.matchAll(/"[^"\n]+"(?: \([^)\n]*\))? by (.+?)(?= \(https?:| \(links|, used for|\. Source|\. Licence)/g)].map((m) => m[1]!.replace(/^the /, ''));
    expect(authors.length).toBeGreaterThan(200);
    for (const author of authors) for (const name of author === 'Hubert & Fischer and Meir Sadan' ? ['Hubert & Fischer', 'Meir Sadan'] : [author]) expect(walls).toContain(name);
    for (const name of ['Joel Palmius', 'Margaret Toigo', 'wdg', 'Quaternius', 'Rob Tuytel', 'Greg Zaal', 'Jarod Guest', 'Rico Cilliers']) expect(walls).toContain(name);
  });

  it('name no artist that the credits files do not', () => {
    for (const title of ['Models', 'Figures', 'Textures and skies']) for (const name of titled(title)) expect(served, name).toContain(name);
    for (const name of titled('Fonts and sounds')) expect(served.includes(name) || sounds.includes(`| ${name} |`), name).toBe(true);
  });

  it('name each artist once, at most eighteen a panel, with no address or licence text', () => {
    const artists = ['Models', 'Figures', 'Textures and skies', 'Fonts and sounds'].flatMap(titled);
    expect(new Set(artists).size).toBe(artists.length);
    for (const panel of CREDIT_PANELS) expect(panel.lines.length).toBeLessThanOrEqual(18);
    for (const text of walls) expect(text).not.toMatch(/@|https?:|CC BY|CC0/);
  });

  it('are all passed by the first friend out of the metro, whoever it is, and begin alike for everybody', () => {
    // 120 s until the metro is empty and 45 s more, at 1.4 m/s, over stretches of 11.2 m.
    const slots = Math.floor((165 * 1.4) / 11.2);
    for (const id of CHARACTER_IDS) {
      const at = creditsFor(id);
      expect(new Set(Array.from({ length: slots }, (_, slot) => at(slot))).size).toBe(CREDIT_PANELS.length);
      for (let slot = 0; slot < 4; slot++) expect(at(slot)).toBe(CREDIT_PANELS[slot]);
    }
    expect(new Set(CHARACTER_IDS.map((id) => creditsFor(id)(4))).size).toBe(6);
  });

  it('go round again', () => {
    const at = creditsFor('luiz');
    const artists = CREDIT_PANELS.length - 4;
    expect(at(4 + artists)).toBe(at(4));
  });

  it('credit every model of the walk in both files', () => {
    const folder = new URL('../../../public/models/walkHomePiano/', import.meta.url);
    const models = existsSync(folder) ? readdirSync(folder).filter((f) => f.endsWith('.glb')) : [];
    for (const model of models) for (const file of [served, root]) expect(file).toContain(`walkHomePiano/${model}`);
  });
});
