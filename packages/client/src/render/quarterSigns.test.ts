import { QUARTER_LANDMARKS, QUARTER_ROADS } from '@lodgy/shared';
import { describe, expect, test } from 'vitest';
import { SIGN_ATLAS, SIGN_PLATES, fitText, signCell, splitStreet, streetPlate, type Measure } from './quarterSigns';

// Wider than any of the fonts used: 0.6 of the size a letter.
const wide: Measure = (text, px) => text.length * px * 0.6;

describe('quarter signs', () => {
  test('fitText gives the tallest size that fits both ways', () => {
    expect(fitText('abcdefghij', 300, 100, wide)).toBe(50);
    expect(fitText('ab', 300, 100, wide)).toBe(100);
  });

  test('a street is split into its kind and its own name', () => {
    expect(splitStreet('Avenue des Grands Palmiers')).toEqual(['Avenue des', 'Grands Palmiers']);
    expect(splitStreet("Rue de l'Amandier")).toEqual(["Rue de l'", 'Amandier']);
    expect(splitStreet('Avenue de la Tour')).toEqual(['Avenue de la', 'Tour']);
  });

  test('every street of the layout has a plate with its French and Arabic names', () => {
    for (const edge of QUARTER_ROADS.edges) {
      const plate = SIGN_PLATES[streetPlate(edge.name)]!;
      expect(plate, edge.name).toBeDefined();
      expect(plate.lines.map((l) => l.text).join(' ')).toContain(splitStreet(edge.name)[1]);
      expect(plate.lines.map((l) => l.text)).toContain(edge.nameAr);
    }
  });

  test('every hotel, the casino and the restaurant have a plate', () => {
    for (const mark of QUARTER_LANDMARKS.filter((l) => l.kind === 'hotel' || l.kind === 'casino' || l.kind === 'restaurant')) expect(SIGN_PLATES[mark.id]?.lines.some((l) => l.text === mark.label), mark.id).toBe(true);
  });

  test('every line fits its cell at a size that can be read, and the street names at a fifth of the plate', () => {
    for (const [key, plate] of Object.entries(SIGN_PLATES)) {
      const cell = signCell(key);
      expect(cell.x + cell.w, key).toBeLessThanOrEqual(SIGN_ATLAS.width);
      expect(cell.y + cell.h, key).toBeLessThanOrEqual(SIGN_ATLAS.height);
      for (const line of plate.lines) {
        const px = fitText(line.text, cell.w * 0.92, line.height * cell.h, wide);
        expect(wide(line.text, px)).toBeLessThanOrEqual(cell.w * 0.92 + 1e-6);
        if (line.big) expect(px / cell.h, `${key} ${line.text}`).toBeGreaterThanOrEqual(0.19);
      }
    }
  });

  test('no two plates share any of the sheet', () => {
    const cells = Object.keys(SIGN_PLATES).map(signCell);
    for (const [i, a] of cells.entries()) for (const b of cells.slice(i + 1)) expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).toBe(false);
  });
});
