import { describe, expect, it } from 'vitest';
import { CLOTH_DESIGNS, CLOTH_GLSL, clothAtlas, clothCell, PLANK_CELL, WHITE_CELL, WICKER_CELL } from './cloth';

const read = (index: number) => {
  const { data, width, height } = clothAtlas(true).image as { data: Uint8Array; width: number; height: number };
  const cell = clothCell(index);
  const colours = new Set<string>();
  for (let j = 0; j < 16; j++) {
    for (let i = 0; i < 16; i++) {
      const x = Math.floor((cell.u0 + (cell.du * (i + 0.5)) / 16) * width);
      const y = Math.floor((cell.v0 + (cell.dv * (j + 0.5)) / 16) * height);
      colours.add(Array.from(data.slice((y * width + x) * 4, (y * width + x) * 4 + 3), (v) => v >> 5).join(','));
    }
  }
  return colours;
};

describe('the cloth', () => {
  it('has eight designs drawn by the shader, each told apart by where its u lies', () => {
    expect(CLOTH_DESIGNS).toBe(8);
    for (let i = 0; i < CLOTH_DESIGNS - 1; i++) expect(CLOTH_GLSL).toContain(`design == ${i}`);
    for (let i = 0; i < CLOTH_DESIGNS; i++) {
      const cell = clothCell(i);
      for (const u of [0, 0.5, 1]) expect(Math.floor((cell.u0 + u * cell.du + 1) / 4) - 1).toBe(i);
      // Past the atlas, so no design reads a painted cell.
      expect(cell.u0).toBeGreaterThan(2);
    }
  });

  it('keeps a plain white cell, and cells for wicker and planks, painted without a canvas', () => {
    expect([...read(WHITE_CELL)]).toEqual(['7,7,7']);
    expect(read(WICKER_CELL).size).toBeGreaterThan(1);
    expect(read(PLANK_CELL).size).toBeGreaterThan(1);
    const cells = [WHITE_CELL, WICKER_CELL, PLANK_CELL].map((i) => clothCell(i));
    for (const c of cells) expect(c.u0 >= 0 && c.v0 >= 0 && c.u0 + c.du <= 1 && c.v0 + c.dv <= 1).toBe(true);
    expect(new Set(cells.map((c) => c.u0)).size).toBe(3);
  });

  it('is smaller on phones', () => {
    expect((clothAtlas(true).image as { width: number }).width).toBeLessThan((clothAtlas(false).image as { width: number }).width);
  });
});
