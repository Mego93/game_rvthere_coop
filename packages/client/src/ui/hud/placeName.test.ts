import { vec3, type Spot } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { placeName } from './placeName';

const spots: Spot[] = [{ id: 'kitchen-1', kind: 'kitchen', pos: vec3(10, 0, 10), radius: 1.5 }];

describe('step 46: the place name', () => {
  it('is the story spot the friend stands at', () => {
    expect(placeName('villa', 'Villa', spots, vec3(11, 0, 11))).toBe('Kitchen');
  });
  it('keeps the area last shown at a border', () => {
    expect(placeName('arrival', 'x', [], vec3(0, 0, 3.5), 'Passport control')).toBe('Passport control');
  });
  it('else the area of the course, else the course name', () => {
    expect(placeName('villa', 'x', spots, vec3(30, 0, 30))).toBe('The villa');
    expect(placeName('arrival', 'x', [], null)).toBe('Airport');
    expect(placeName('arrival', 'x', [], vec3(0, 0, 22))).toBe('Passport control');
    expect(placeName('agafay', 'x', [], null)).toBe('Agafay desert');
    expect(placeName('medina', 'Medina run', [], vec3(0, 0, 0))).toBe('Medina run');
  });
});

it('step 41e: the quarter has a name of its own', () => {
  expect(placeName('quarter', 'quarter', [], null)).toBe('The gardens');
});

it('names the way to the riad as the quarter it goes through', () => {
  expect(placeName('jam', 'Jam', [], null, null)).toBe('The gardens');
});
