import { describe, expect, test } from 'vitest';
import { splitPrompt } from './splitPrompt';
import { touchWording } from './touchWording';

describe('touchWording (T8, K1)', () => {
  test('interact hint', () => {
    expect(touchWording('E to board')).toBe('Act to board');
  });
  test('hold interact hint', () => {
    expect(touchWording('Hold E to refuel')).toBe('Hold Act to refuel');
  });
  test('hold use hint', () => {
    expect(touchWording('Hold F to heal yourself')).toBe('Hold Use to heal yourself');
  });
  test('reset hint', () => {
    expect(touchWording('Hold X to reset (60 s penalty)')).toBe('Hold Reset to reset (60 s penalty)');
  });
  test('step 41: a spot prompt reads Use on a phone', () => {
    expect(touchWording('F to eat in the kitchen')).toBe('Use to eat in the kitchen');
    expect(touchWording('Hold F to vibecode')).toBe('Hold Use to vibecode');
  });
  test('other text is unchanged', () => {
    expect(touchWording('Press E to board')).toBe('Press E to board');
    expect(touchWording('')).toBe('');
  });
  test('only the start of the string is replaced', () => {
    expect(touchWording('E to pick up the jerrycan')).toBe('Act to pick up the jerrycan');
    expect(touchWording('Hold F to revive Eve')).toBe('Hold Use to revive Eve');
  });
});

test("step 41e: the gym's and the pool's lines name the phone's buttons", () => {
  expect(touchWording('F on the beat to train')).toBe('Tap LIFT on the beat to train');
  expect(touchWording('Hold F in the water to float')).toBe('Hold Use in the water to float');
});

test("the gate's line shows the hand on a phone, as the other prompts do", () => {
  expect(touchWording('F: Find the restaurant')).toBe('Use: Find the restaurant');
  expect(splitPrompt('Use: Find the restaurant')).toEqual([{ key: 'Use', hold: false, text: 'Find the restaurant' }]);
  // A keyboard's line is left as it was.
  expect(splitPrompt('F: Find the restaurant')).toEqual([{ key: null, hold: false, text: 'F: Find the restaurant' }]);
});
