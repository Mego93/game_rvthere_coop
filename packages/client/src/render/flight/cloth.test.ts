import { describe, expect, it } from 'vitest';
import { CLOTH_DESIGNS, clothAtlas, clothCell, PLANK_CELL, WHITE_CELL, WICKER_CELL } from './cloth';

const read = (lite: boolean, index: number) => {
  const texture = clothAtlas(lite);
  const { data, width, height } = texture.image as { data: Uint8Array; width: number; height: number };
  const cell = clothCell(index);
  const colours: string[] = [];
  for (let j = 0; j < 16; j++) {
    for (let i = 0; i < 16; i++) {
      const x = Math.floor((cell.u0 + (cell.du * (i + 0.5)) / 16) * width);
      const y = Math.floor((cell.v0 + (cell.dv * (j + 0.5)) / 16) * height);
      colours.push(Array.from(data.slice((y * width + x) * 4, (y * width + x) * 4 + 3), (v) => v >> 5).join(','));
    }
  }
  return new Set(colours);
};

describe('the cloth atlas', () => {
  it('holds eight different designs, painted without a canvas', () => {
    expect(CLOTH_DESIGNS).toBe(8);
    const seen = Array.from({ length: CLOTH_DESIGNS }, (_, i) => [...read(true, i)].sort().join(' '));
    expect(new Set(seen).size).toBe(8);
    for (let i = 0; i < CLOTH_DESIGNS; i++) expect(read(true, i).size).toBeGreaterThan(2);
  });

  it('keeps one cell plain white, and cells for wicker and planks', () => {
    expect([...read(true, WHITE_CELL)]).toEqual(['7,7,7']);
    expect(read(true, WICKER_CELL).size).toBeGreaterThan(1);
    expect(read(true, PLANK_CELL).size).toBeGreaterThan(1);
  });

  it('gives each cell its own part of the picture, inside it', () => {
    const cells = Array.from({ length: 12 }, (_, i) => clothCell(i));
    for (const c of cells) expect(c.u0 >= 0 && c.v0 >= 0 && c.u0 + c.du <= 1 && c.v0 + c.dv <= 1).toBe(true);
    expect(new Set(cells.map((c) => `${c.u0},${c.v0}`)).size).toBe(12);
  });

  it('is smaller on phones', () => {
    expect((clothAtlas(true).image as { width: number }).width).toBeLessThan((clothAtlas(false).image as { width: number }).width);
  });
});
