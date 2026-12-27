// The flight home, line 14 and the walk home, made here: original figures and noises, no recording and no known tune.

export const ENDING_SOUNDS = ['jetHum', 'trainRoll', 'trainDoors', 'suitcaseWheels', 'phoneBuzz', 'streetPiano', 'metro1', 'metro2', 'metro3', 'metro4', 'metro5'] as const;
export type EndingSound = (typeof ENDING_SOUNDS)[number];
export const isEnding = (name: string): name is EndingSound => (ENDING_SOUNDS as readonly string[]).includes(name);

const TAU = Math.PI * 2;
const SECONDS: Record<EndingSound, number> = { jetHum: 2, trainRoll: 2, trainDoors: 1.4, suitcaseWheels: 1, phoneBuzz: 0.5, streetPiano: 8, metro1: 8, metro2: 8, metro3: 8, metro4: 8, metro5: 8 };
const PEAKS: Record<EndingSound, number> = { jetHum: 0.5, trainRoll: 0.55, trainDoors: 0.55, suitcaseWheels: 0.6, phoneBuzz: 0.5, streetPiano: 0.45, metro1: 0.3, metro2: 0.25, metro3: 0.22, metro4: 0.16, metro5: 0.18 };

// The carriage's music: a slow turn of four chords over 8 s, in semitones from A2.
const ROOTS = [3, 0, 8, 10] as const;
const ARPEGGIO = [0, 7, 12, 16] as const;
const TUNE = [31, null, 28, 26, 24, null, 27, null] as const;
const BELLS = [null, 43, null, null, null, 39, null, 38] as const;
// The street's piano: [s, semitone]; slow, with room between the notes.
const PIANO = [[0, 3], [0.1, 19], [1, 22], [2, 24], [3.2, 19], [4, 8], [4.1, 20], [5, 24], [6, 26], [6.9, 22]] as const;

const pitch = (semitones: number) => 110 * 2 ** (semitones / 12);

export function endingSamples(name: EndingSound, rate: number, rand: () => number): Float32Array {
  const count = Math.round(rate * SECONDS[name]);
  const out = new Float32Array(count);
  const note = (at: number, long: number, hz: number, loud: number, attack: number, decay: number) => {
    const from = Math.round(at * rate);
    const length = Math.min(count - from, Math.round(long * rate));
    for (let i = 0; i < length; i++) {
      const t = i / rate;
      out[from + i]! += loud * (Math.sin(TAU * hz * t) + 0.3 * Math.sin(TAU * 2 * hz * t) * Math.exp(-t * 5) + 0.1 * Math.sin(TAU * 3 * hz * t) * Math.exp(-t * 9)) * Math.min(1, t / attack, (length - i) / rate / 0.05) * Math.exp(-t * decay);
    }
  };
  if (name === 'metro1') ROOTS.forEach((root, i) => [0, 7].forEach((step) => note(i * 2, 2, pitch(root + step), 1, 0.4, 0.3)));
  else if (name === 'metro2') ROOTS.forEach((root, i) => ARPEGGIO.forEach((step, k) => note(i * 2 + k * 0.5, 0.5, pitch(root + 12 + step), 1, 0.01, 5)));
  else if (name === 'metro3') TUNE.forEach((step, i) => step !== null && note(i, i === 7 ? 0.9 : 1.5, pitch(step), 1, 0.15, 0.8));
  else if (name === 'metro5') BELLS.forEach((step, i) => step !== null && note(i, 0.9, pitch(step), 1, 0.005, 4));
  else if (name === 'streetPiano') for (const [at, step] of PIANO) note(at, 7.9 - at, pitch(step), step < 12 ? 0.7 : 1, 0.008, 0.9);
  else {
    let low = 0;
    for (let i = 0; i < count; i++) {
      const t = i / rate;
      const edge = Math.min(1, t * 60, ((count - 1 - i) / rate) * 60);
      // A brush on every half second.
      if (name === 'metro4') out[i] = (rand() * 2 - 1) * Math.exp(-(t % 0.5) * 14);
      else if (name === 'jetHum') {
        low += (rand() * 2 - 1 - low) * 0.06;
        out[i] = low * 2 + 0.25 * Math.sin(TAU * 95 * t) + 0.12 * Math.sin(TAU * 190 * t);
      } else if (name === 'trainRoll') {
        // Two bogies over a joint, twice a loop.
        low += (rand() * 2 - 1 - low) * 0.05;
        const since = Math.min((t + 0.9) % 1, (t + 0.75) % 1);
        out[i] = low * 2.2 + Math.sin(TAU * 70 * t) * Math.exp(-since * 30) * 0.6;
      } else if (name === 'trainDoors') {
        // Two notes, then the doors running.
        low += (rand() * 2 - 1 - low) * 0.2;
        const chime = t < 0.6 ? Math.sin(TAU * (t < 0.3 ? 988 : 784) * t) * Math.exp(-(t % 0.3) * 9) * Math.min(1, (t % 0.3) * 200) : 0;
        out[i] = chime + (t > 0.65 ? low * Math.sin((Math.PI * (t - 0.65)) / 0.75) * 0.9 : 0);
      } else if (name === 'suitcaseWheels') {
        // Small hard wheels, a knock at each joint of the pavement.
        low += (rand() * 2 - 1 - low) * 0.3;
        out[i] = low * 0.6 + Math.sin(TAU * 180 * t) * Math.exp(-((t + 0.9) % 0.5) * 50) * 0.7;
      } else out[i] = Math.tanh(3 * Math.sin(TAU * 165 * t)) * (0.6 + 0.4 * Math.sin(TAU * 28 * t));
      out[i]! *= edge;
    }
  }
  const most = out.reduce((top, v) => Math.max(top, Math.abs(v)), 0) || 1;
  return out.map((v) => (v / most) * PEAKS[name]);
}
