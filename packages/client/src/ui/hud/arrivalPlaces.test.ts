import { ARRIVAL_ROUTES, vec3 } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { AREA_MARGIN, arrivalPlace } from './arrivalPlaces';

const at = (x: number, z: number, y = 0, previous: string | null = null) => arrivalPlace(vec3(x, y, z), previous);

describe('the place name in the arrival', () => {
  it('names each part of the terminal', () => {
    expect(at(0, 22)).toBe('Passport control');
    expect(at(-26, 15)).toBe('Baggage claim');
    expect(at(26, 15)).toBe('Duty-free');
    expect(at(0, -12)).toBe('Main hall');
    expect(at(22, -10)).toBe('Café Atlas');
    expect(at(-25, 15, 4)).toBe('Lounge');
    expect(at(7.5, 23, 4)).toBe('Gate 2');
    expect(at(7.5, 40, 3.8)).toBe('Gate 2');
    expect(at(-10, 58, 3.5)).toBe('Aircraft');
    expect(at(-10, 70)).toBe('Apron');
  });

  it('names the outside parts of the district', () => {
    expect(at(0, -40)).toBe('Forecourt');
    expect(at(70, -50, 3.5)).toBe('Car park');
    expect(at(48, -50, 2)).toBe('Car park');
    expect(at(10, -80)).toBe('Taxi lane');
    expect(at(101, -40)).toBe('Service road');
    expect(at(68, -110)).toBe('Car rental');
    expect(at(-90, -100)).toBe('Airport');
  });

  it('changes only once the friend is the margin past a border, both ways', () => {
    const near = AREA_MARGIN - 0.1;
    const far = AREA_MARGIN + 0.1;
    // Passport control to the hall, and back.
    expect(at(0, 4 - near, 0, 'Passport control')).toBe('Passport control');
    expect(at(0, 4 - far, 0, 'Passport control')).toBe('Main hall');
    expect(at(0, 4 + near, 0, 'Main hall')).toBe('Main hall');
    expect(at(0, 4 + far, 0, 'Main hall')).toBe('Passport control');
    // The café lies inside the hall: its border holds in both directions too.
    expect(at(14 - near, -10, 0, 'Café Atlas')).toBe('Café Atlas');
    expect(at(14 - far, -10, 0, 'Café Atlas')).toBe('Main hall');
    expect(at(14 + near, -10, 0, 'Main hall')).toBe('Main hall');
    expect(at(14 + far, -10, 0, 'Main hall')).toBe('Café Atlas');
  });

  it('reaches every route\'s end without a nameless stretch', () => {
    for (const route of ARRIVAL_ROUTES) {
      let name: string | null = null;
      for (const p of route.points) name = arrivalPlace(p, name);
      expect(name).toBe('Car rental');
    }
  });
});
