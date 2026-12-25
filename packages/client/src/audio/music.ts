import { SONG_BEAT_SECONDS } from '@lodgy/shared';
// The evening's own music and noises, original and made here: one beat of the game is one second of every loop.
export const LOOP_SECONDS = 8;
// Sixteen beats of the massage's song.
export const MASSAGE_LOOP_SECONDS = 10;

const EVENING = ['chime', 'whoosh', 'laugh', 'shutter', 'fanfare', 'ballDrop', 'wheel', 'dinnerMusic', 'finaleMusic', 'casinoMusic', 'massageSoft', 'massageDrums', 'crack', 'aie', 'thunder'] as const;
export type EveningSound = (typeof EVENING)[number];
export const isEvening = (name: string): name is EveningSound => (EVENING as readonly string[]).includes(name);

const TAU = Math.PI * 2;
const PEAKS: Record<EveningSound, number> = { chime: 0.5, whoosh: 0.5, laugh: 0.6, shutter: 0.6, fanfare: 0.6, ballDrop: 0.6, wheel: 0.45, dinnerMusic: 0.6, finaleMusic: 0.75, casinoMusic: 0.35, massageSoft: 0.4, massageDrums: 0.65, crack: 0.6, aie: 0.5, thunder: 0.7 };
const SECONDS = { chime: 0.7, whoosh: 0.4, laugh: 1.2, shutter: 0.25, fanfare: 1.6, ballDrop: 0.9, wheel: 6, crack: 0.12, aie: 0.45, thunder: 3 };

// The riad: a lute's figure and a flute over it, two beats to a note.
const LUTE = [0, 7, 12, 7, 3, 10, 15, 10, 5, 12, 17, 12, -2, 5, 10, 7] as const;
const FLUTE = [24, 22, 19, 15, 17, 19, 22, 19] as const;

// A plucked bass and lead in a minor pentatonic, in semitones from A2; each line is one beat, in thirds.
const GNAWA_BASS = [[0, null, 0], [7, 5, null], [3, null, 5], [0, null, null], [0, null, 0], [10, 7, null], [5, 3, 5], [0, null, null]] as const;
const GNAWA_LEAD = [[12, null, 15], [17, null, null], [15, 12, 10], [12, null, null], [19, null, 17], [15, null, 17], [15, 12, 10], [12, null, null]] as const;
const LOUNGE = [[0, 3, 7, 10], [5, 8, 12, 15], [-2, 2, 5, 8], [3, 7, 10, 14]] as const;

const pitch = (semitones: number) => 110 * 2 ** (semitones / 12);

export function eveningSamples(name: EveningSound, rate: number, rand: () => number): Float32Array {
  const long = name.endsWith('Music') ? LOOP_SECONDS : name.startsWith('massage') ? MASSAGE_LOOP_SECONDS : SECONDS[name as keyof typeof SECONDS];
  const count = Math.round(rate * long);
  const out = new Float32Array(count);
  // One voice from `at` s for `long` s.
  const add = (at: number, long: number, voice: (t: number, left: number) => number) => {
    const from = Math.round(at * rate);
    const length = Math.min(count - from, Math.round(long * rate));
    for (let i = 0; i < length; i++) out[from + i]! += voice(i / rate, 1 - i / length);
  };
  const pluck = (at: number, hz: number, loud: number, ring: number, bright = 0.5) =>
    add(at, ring, (t, left) => loud * (Math.sin(TAU * hz * t) + bright * Math.sin(TAU * 2 * hz * t) * Math.exp(-t * 9) + 0.25 * bright * Math.sin(TAU * 3 * hz * t) * Math.exp(-t * 16)) * Math.min(1, t * 300, left * 6) * Math.exp(-t * (3.2 / ring)));
  // Iron castanets and hands: short bursts of noise, the castanets thin and high.
  const click = (at: number, loud: number) => {
    let last = 0;
    add(at, 0.07, (t) => {
      const noise = rand() * 2 - 1;
      const high = noise - last;
      last = noise;
      return loud * (high * 0.5 + 0.4 * Math.sin(TAU * 3150 * t)) * Math.exp(-t * 90);
    });
  };
  const clap = (at: number, loud: number) => {
    let low = 0;
    add(at, 0.11, (t) => {
      low += (rand() * 2 - 1 - low) * 0.45;
      return loud * low * Math.exp(-t * 45) * Math.min(1, t * 900);
    });
  };
  const drum = (at: number, loud: number) => add(at, 0.22, (t) => loud * Math.sin(TAU * (70 + 60 * Math.exp(-t * 30)) * t) * Math.exp(-t * 16));

  if (name === 'dinnerMusic' || name === 'finaleMusic') {
    const fast = name === 'finaleMusic';
    for (let beat = 0; beat < LOOP_SECONDS; beat++) {
      drum(beat, fast ? 0.9 : 0.6);
      clap(beat, fast ? 0.9 : 0.45);
      GNAWA_BASS[beat]!.forEach((note, i) => note !== null && pluck(beat + i / 3, pitch(note), i === 0 ? 0.55 : 0.3, 0.3));
      GNAWA_LEAD[beat]!.forEach((note, i) => note !== null && pluck(beat + i / 3, pitch(note + 12), fast ? 0.22 : 0.16, 0.28, 0.8));
      // Twice as many strokes in the finale: it sounds faster, and the beat is still the beat.
      const strokes = fast ? 6 : 3;
      for (let i = 0; i < strokes; i++) click(beat + i / strokes, i === 0 ? 0.3 : fast ? 0.2 : 0.14);
      if (fast) {
        clap(beat + 0.5, 0.6);
        drum(beat + 2 / 3, 0.4);
      }
    }
  } else if (name === 'casinoMusic') {
    for (let beat = 0; beat < LOOP_SECONDS; beat++) {
      const chord = LOUNGE[Math.floor(beat / 2)]!;
      pluck(beat, pitch(chord[0]), 0.55, 0.8, 0.3);
      for (const [i, note] of chord.entries()) pluck(beat + 0.5 + i * 0.012, pitch(note + 12), 0.09, 0.4, 0.2);
      click(beat, 0.16);
      click(beat + 2 / 3, 0.08);
    }
  } else if (name === 'massageSoft' || name === 'massageDrums') {
    const beats = MASSAGE_LOOP_SECONDS / SONG_BEAT_SECONDS;
    for (let beat = 0; beat < beats; beat++) pluck(beat * SONG_BEAT_SECONDS, pitch(LUTE[beat]!), 0.35, 0.55, 0.6);
    // Breath in it: it swells in and dies away.
    FLUTE.forEach((note, i) => {
      const hz = pitch(note);
      add(i * 2 * SONG_BEAT_SECONDS, 2 * SONG_BEAT_SECONDS, (t, left) => 0.13 * (Math.sin(TAU * hz * t + 0.6 * Math.sin(TAU * 5 * t)) + (rand() - 0.5) * 0.25) * Math.min(1, t * 6, left * 4));
    });
    if (name === 'massageDrums') {
      for (let beat = 0; beat < beats; beat++) {
        const at = beat * SONG_BEAT_SECONDS;
        drum(at, beat % 4 === 0 ? 1.1 : 0.85);
        click(at, 0.25);
        click(at + SONG_BEAT_SECONDS / 2, 0.12);
        if (beat % 2 === 1) clap(at + SONG_BEAT_SECONDS / 2, 0.35);
      }
    }
  } else if (name === 'crack') {
    click(0, 1);
    drum(0, 0.3);
  } else if (name === 'aie') {
    // A voice that jumps up and falls: two vowels.
    add(0, 0.45, (t, left) => {
      const hz = t < 0.14 ? 250 + 900 * t : 376 - 260 * (t - 0.14);
      return (Math.sin(TAU * hz * t) + 0.55 * Math.sin(TAU * 2 * hz * t) + 0.35 * Math.sin(TAU * 3 * hz * t)) * Math.min(1, t * 40, left * 4);
    });
  } else if (name === 'thunder') {
    let low = 0;
    add(0, 3, (t, left) => (low += (rand() * 2 - 1 - low) * 0.025) * (1 + 0.6 * Math.sin(TAU * 2.3 * t)) * Math.min(1, t * 8) * left * left);
  } else if (name === 'chime') {
    [0, 0.16].forEach((at, i) => pluck(at, pitch(24 + i * 7), 0.6, 0.5));
  } else if (name === 'whoosh') {
    let low = 0;
    add(0, 0.38, (t, left) => (low += (rand() * 2 - 1 - low) * (0.02 + t)) * Math.sin(Math.PI * (1 - left)));
  } else if (name === 'laugh') {
    for (let i = 0; i < 6; i++) add(i * 0.17, 0.13, (t, left) => Math.tanh(3 * Math.sin(TAU * (300 - i * 18) * t)) * Math.sin(Math.PI * (1 - left)) * (1 - i * 0.1));
  } else if (name === 'shutter') {
    click(0, 1);
    click(0.09, 0.8);
  } else if (name === 'fanfare') {
    [12, 16, 19, 24].forEach((note, i) => pluck(i * 0.16, pitch(note), 0.5, 1.1, 0.8));
    for (let i = 0; i < 18; i++) click(0.6 + i * 0.05, 0.25);
  } else if (name === 'ballDrop') {
    // Bouncing to rest in a pocket.
    [0, 0.19, 0.33, 0.44, 0.52, 0.58, 0.63].forEach((at, i) => add(at, 0.09, (t) => Math.sin(TAU * (1900 + 130 * (i % 3)) * t) * Math.exp(-t * 70) * (1 - i * 0.11)));
  } else {
    // The ball running round: ticks that come further apart, over a low roll.
    for (let at = 0.05, gap = 0.07; at < 5.6; at += gap, gap *= 1.035) add(at, 0.04, (t) => Math.sin(TAU * 1500 * t) * Math.exp(-t * 130));
    let low = 0;
    add(0, 6, (t, left) => (low += (rand() * 2 - 1 - low) * 0.06) * 0.8 * left * Math.min(1, t * 4));
  }
  const fade = Math.round(rate * 0.01);
  for (let i = 0; i < fade; i++) out[count - 1 - i]! *= i / fade;
  const most = out.reduce((top, v) => Math.max(top, Math.abs(v)), 0) || 1;
  return out.map((v) => (v / most) * PEAKS[name]);
}
