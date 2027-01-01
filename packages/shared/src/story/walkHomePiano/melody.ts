// A tune written for this game, and the game's own quiet piano that plays it.

const BPM = 58;
const BEAT = 60 / BPM;

// Eight bars of four beats, A minor turning to C: [note, beats].
const BARS: readonly (readonly (readonly [number, number])[])[] = [
  [[69, 1], [64, 0.5], [67, 0.5], [72, 2]],
  [[69, 1.5], [67, 0.5], [64, 2]],
  [[67, 1], [72, 0.5], [74, 0.5], [76, 2]],
  [[74, 1.5], [71, 0.5], [69, 1], [67, 1]],
  [[72, 1], [71, 0.5], [72, 0.5], [76, 2]],
  [[77, 1.5], [76, 0.5], [74, 1], [69, 1]],
  [[72, 1], [67, 1], [69, 2]],
  [[71, 1], [67, 1], [69, 2]],
];
// The left hand, one note a beat: Am F C G/B Am Dm F Am.
const CHORDS: readonly (readonly number[])[] = [
  [45, 52, 57, 52],
  [53, 57, 60, 57],
  [48, 52, 55, 52],
  [47, 50, 55, 50],
  [45, 52, 57, 52],
  [50, 53, 57, 53],
  [53, 57, 60, 57],
  [45, 52, 57, 52],
];
const PHRASE_BARS = 4;
const REST_BEATS = 2;

export const MELODY: readonly { note: number; beats: number }[] = Object.freeze(BARS.flat().map(([note, beats]) => Object.freeze({ note, beats })));

export function createGuide() {
  let i = 0;
  let on = true;
  return {
    get next(): number | null {
      return on ? MELODY[i]!.note : null;
    },
    hear(note: number): void {
      if (on && note % 12 === MELODY[i]!.note % 12) i = (i + 1) % MELODY.length;
    },
    toggle(): void {
      on = !on;
    },
  };
}

type Played = { note: number; strength: number; at: number; seconds: number };

// A fixed scatter in 0..1, so that it sounds played and is the same every time.
const scatter = (i: number): number => {
  const v = Math.sin(i * 12.9898) * 43758.5453;
  return v - Math.floor(v);
};

const LOOP_BEATS = BARS.length * 4 + (BARS.length / PHRASE_BARS) * REST_BEATS;
const LOOP_SECONDS = LOOP_BEATS * BEAT;

const LOOP: readonly Played[] = (() => {
  const out: Played[] = [];
  const add = (beat: number, note: number, strength: number, beats: number) => {
    const i = out.length;
    out.push({ note, strength: strength + Math.round(scatter(i) * 6 - 3), at: beat * BEAT + scatter(i + 500) * 0.025, seconds: beats * BEAT });
  };
  BARS.forEach((bar, b) => {
    const start = b * 4 + Math.floor(b / PHRASE_BARS) * REST_BEATS;
    CHORDS[b]!.forEach((note, beat) => add(start + beat, note, beat === 0 ? 37 : 31, beat === 0 ? 2 : 1.2));
    let beat = 0;
    for (const [note, beats] of bar) {
      add(start + beat, note, beat === 0 ? 54 : 49, beats * 0.95);
      beat += beats;
    }
  });
  return out.sort((a, b) => a.at - b.at);
})();

export function gamePiano(from: number, to: number): Played[] {
  const out: Played[] = [];
  if (!Number.isFinite(from) || !Number.isFinite(to)) return out;
  for (let k = Math.floor(from / LOOP_SECONDS); k * LOOP_SECONDS < to; k++) {
    for (const p of LOOP) {
      const at = k * LOOP_SECONDS + p.at;
      if (at >= from && at < to) out.push({ ...p, at });
    }
  }
  return out;
}
