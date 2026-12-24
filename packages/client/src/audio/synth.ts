import { eveningSamples, isEvening, LOOP_SECONDS } from './music';

export { LOOP_SECONDS };

// Tuesday's sounds are made here: no recording is shipped, so there is nothing to credit.
export const SYNTHESISED = ['beat', 'honk', 'splash', 'alarm', 'chime', 'whoosh', 'laugh', 'shutter', 'fanfare', 'ballDrop', 'wheel', 'dinnerMusic', 'finaleMusic', 'casinoMusic'] as const;
export type SynthName = (typeof SYNTHESISED)[number];

const TAU = Math.PI * 2;
const PEAK = 0.7;

const SECONDS = { beat: 0.12, honk: 0.45, splash: 1.1, alarm: 1.4 };

const square = (phase: number) => Math.tanh(4 * Math.sin(TAU * phase));

export function synthSamples(name: SynthName, rate: number, rand: () => number = Math.random): Float32Array {
  if (isEvening(name)) return eveningSamples(name, rate, rand);
  const count = Math.round(rate * SECONDS[name]);
  const out = new Float32Array(count);
  let low = 0;
  for (let i = 0; i < count; i++) {
    const t = i / rate;
    const left = 1 - i / count;
    // A wooden tick.
    if (name === 'beat') out[i] = Math.sin(TAU * 880 * t) * Math.exp(-t * 45);
    // Two horns a third apart.
    else if (name === 'honk') out[i] = (square(415 * t) + square(523 * t)) * Math.min(1, t * 60, left * 8);
    else if (name === 'splash') {
      // Noise that darkens as the water closes over.
      low += (rand() * 2 - 1 - low) * (0.6 * Math.exp(-t * 3) + 0.04);
      out[i] = low * Math.min(1, t * 200) * left * left;
    } else out[i] = square((t % 0.35 < 0.175 ? 940 : 700) * t) * Math.min(1, t * 60, left * 6);
  }
  const most = out.reduce((top, v) => Math.max(top, Math.abs(v)), 0) || 1;
  return out.map((v) => (v / most) * PEAK);
}
