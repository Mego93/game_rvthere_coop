import { SONG_BEAT_SECONDS } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { ENDING_SOUNDS } from './ending';
import { MASSAGE_LOOP_SECONDS } from './music';
import { LOOP_SECONDS, SYNTHESISED, synthSamples, type SynthName } from './synth';

const rand = () => {
  let seed = 1;
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
};
const peak = (samples: Float32Array) => samples.reduce((most, v) => Math.max(most, Math.abs(v)), 0);

describe('synthSamples', () => {
  const music: SynthName[] = ['dinnerMusic', 'finaleMusic', 'casinoMusic'];

  it('makes each sound short, audible, within bounds and ending in silence', () => {
    for (const name of SYNTHESISED.filter((n) => !(ENDING_SOUNDS as readonly string[]).includes(n))) {
      const samples = synthSamples(name, 8000, rand());
      expect(samples.length, name).toBeGreaterThan(400);
      expect(samples.length, name).toBeLessThanOrEqual(8000 * (name.startsWith('massage') ? MASSAGE_LOOP_SECONDS : music.includes(name) ? LOOP_SECONDS : name === 'wheel' ? 6 : name === 'thunder' ? 3 : 2));
      expect(peak(samples), name).toBeGreaterThan(0.1);
      expect(peak(samples), name).toBeLessThanOrEqual(0.8);
      expect(Math.abs(samples[samples.length - 1]!), name).toBeLessThan(0.02);
    }
  });

  it('covers Tuesday: the drive, the table and the casino', () => {
    expect([...SYNTHESISED].sort()).toEqual(['alarm', 'ballDrop', 'beat', 'casinoMusic', 'chime', 'dinnerMusic', 'fanfare', 'finaleMusic', 'honk', 'laugh', 'shutter', 'splash', 'wheel', 'whoosh', 'roofRain', 'mumble', 'oranges', 'door', 'massageSoft', 'massageDrums', 'crack', 'aie', 'thunder', 'cluck', 'clap', 'boo', 'trolleyRoll', 'beltHum', 'roller', 'rumble', 'burner', 'wind', ...ENDING_SOUNDS].sort());
  });

  const RATE = 8000;
  const loudness = (samples: Float32Array, from: number, seconds: number) => Math.sqrt(samples.slice(Math.round(from * RATE), Math.round((from + seconds) * RATE)).reduce((sum, v) => sum + v * v, 0) / (seconds * RATE));
  // Places where the sound jumps up.
  const strokes = (samples: Float32Array) => {
    let count = 0;
    for (let at = 0.05; at < LOOP_SECONDS - 0.05; at += 0.05) if (loudness(samples, at, 0.02) > 1.5 * loudness(samples, at - 0.03, 0.03) + 0.01) count += 1;
    return count;
  };

  it('strikes on every beat of the game, one a second, in every loop', () => {
    for (const name of music) {
      const samples = synthSamples(name, RATE, rand());
      expect(samples.length, name).toBe(RATE * LOOP_SECONDS);
      for (let beat = 1; beat < LOOP_SECONDS; beat++) expect(loudness(samples, beat, 0.05), `${name} beat ${beat}`).toBeGreaterThan(1.3 * loudness(samples, beat - 0.05, 0.05));
    }
  });

  it('is busier in the finale and quieter in the casino', () => {
    const [dinner, finale, casino] = music.map((name) => synthSamples(name, RATE, rand()));
    expect(strokes(finale!)).toBeGreaterThan(strokes(dinner!) * 1.2);
    expect(peak(casino!)).toBeLessThan(peak(dinner!));
    expect(peak(casino!)).toBeLessThan(peak(finale!));
  });
});

it('Wednesday’s noises: rain on the roof goes on evenly, the two men never say a word but rise and fall', () => {
  let seed = 1;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const parts = (name: 'roofRain' | 'mumble') => {
    const samples = synthSamples(name, 8000, rand);
    return Array.from({ length: 8 }, (_, i) => Math.sqrt(samples.slice(i * 2000, (i + 1) * 2000).reduce((sum, v) => sum + v * v, 0) / 2000));
  };
  const rain = parts('roofRain');
  expect(Math.min(...rain)).toBeGreaterThan(Math.max(...rain) * 0.6);
  const talk = parts('mumble');
  expect(Math.min(...talk)).toBeLessThan(Math.max(...talk) * 0.7);
});

it('the massage’s music: sixteen beats to a loop, soft without the drum, then a stroke on every beat', () => {
  const RATE = 8000;
  const [soft, drums] = (['massageSoft', 'massageDrums'] as const).map((name) => synthSamples(name, RATE, rand()));
  expect([soft!.length, drums!.length]).toEqual([RATE * MASSAGE_LOOP_SECONDS, RATE * MASSAGE_LOOP_SECONDS]);
  expect(MASSAGE_LOOP_SECONDS / SONG_BEAT_SECONDS).toBe(16);
  const loudness = (samples: Float32Array, from: number) => Math.sqrt(samples.slice(Math.round(from * RATE), Math.round((from + 0.05) * RATE)).reduce((sum, v) => sum + v * v, 0) / (0.05 * RATE));
  for (let beat = 1; beat < 16; beat++) expect(loudness(drums!, beat * SONG_BEAT_SECONDS), `beat ${beat}`).toBeGreaterThan(1.3 * loudness(drums!, beat * SONG_BEAT_SECONDS - 0.05));
  expect(peak(soft!)).toBeLessThan(peak(drums!));
});
