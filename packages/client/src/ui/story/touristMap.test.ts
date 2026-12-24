import { describe, expect, it } from 'vitest';
import { isMapKey, mapAllowed, mapModel } from './touristMap';

const roads = {
  nodes: { a: [-100, 0], b: [100, 0], c: [100, 100], d: [100, -100] } as Record<string, [number, number]>,
  edges: [
    { id: 'ab', from: 'a', to: 'b', width: 12, name: 'Avenue des Palmes' },
    { id: 'bc', from: 'b', to: 'c', width: 9, name: 'Rue du Four' },
    { id: 'bd', from: 'b', to: 'd', width: 9, name: 'Rue du Four', closed: true as const },
  ],
};
const bay = { x: 0, z: 0 };
const model = mapModel(roads, bay, [{ label: 'Tower', kind: 'tower', x: 100, z: -100 }, { label: 'Roadworks', kind: 'roadworks', x: 50, z: 0 }], [{ x: -100, z: 0, island: 5, half: 14 }], 400);

describe('mapModel', () => {
  it('keeps the shape, north up, inside the square', () => {
    for (const line of model.lines) for (const v of [line.x1, line.y1, line.x2, line.y2]) expect(v).toBeGreaterThanOrEqual(0), expect(v).toBeLessThanOrEqual(400);
    const ab = model.lines[0]!;
    const bd = model.lines[2]!;
    expect(ab.y1).toBeCloseTo(ab.y2, 6);
    expect(ab.x2).toBeGreaterThan(ab.x1);
    expect(bd.y2).toBeLessThan(bd.y1);
    // The same metres are the same pixels east and south.
    expect((ab.x2 - ab.x1) / 200).toBeCloseTo((bd.y1 - bd.y2) / 100, 6);
  });

  it('draws a closed road like any other: the map knows nothing of roadworks', () => {
    expect(model.lines).toHaveLength(3);
    expect(model.lines[2]).not.toHaveProperty('closed');
  });

  it('names each street once, upright along its longest stretch', () => {
    expect(model.streets.map((s) => s.name).sort()).toEqual(['Avenue des Palmes', 'Rue du Four']);
    for (const street of model.streets) expect(Math.abs(street.angle)).toBeLessThanOrEqual(90);
    expect(model.streets.find((s) => s.name === 'Avenue des Palmes')!.angle).toBeCloseTo(0, 6);
  });

  it('circles the restaurant and marks the landmarks', () => {
    expect(model.restaurant.x).toBeCloseTo((model.lines[0]!.x1 + model.lines[0]!.x2) / 2, 6);
    expect(model.landmarks).toEqual([{ name: 'Tower', kind: 'tower', x: model.lines[2]!.x2, y: model.lines[2]!.y2 }]);
    expect(model.rounds).toHaveLength(1);
    expect(model.rounds[0]!.x).toBeCloseTo(model.lines[0]!.x1, 6);
  });

  it('does not show the roadworks', () => {
    expect(model.landmarks.map((l) => l.name)).not.toContain('Roadworks');
  });

  it('has no car on it', () => {
    expect(Object.keys(model).sort()).toEqual(['landmarks', 'lines', 'restaurant', 'rounds', 'streets']);
  });
});

describe('who may look at it', () => {
  it('is anyone in the quarter but the seated driver', () => {
    expect(mapAllowed(true, null)).toBe(true);
    expect(mapAllowed(true, 'front')).toBe(true);
    expect(mapAllowed(true, 'driver')).toBe(false);
    expect(mapAllowed(false, null)).toBe(false);
  });

  it('opens with M, not while typing', () => {
    const key = { code: 'KeyM', repeat: false, ctrlKey: false, metaKey: false, altKey: false };
    expect(isMapKey(key, null)).toBe(true);
    expect(isMapKey(key, 'INPUT')).toBe(false);
    expect(isMapKey({ ...key, repeat: true }, null)).toBe(false);
    expect(isMapKey({ ...key, code: 'KeyN' }, null)).toBe(false);
  });
});
