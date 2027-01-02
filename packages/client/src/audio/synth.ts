import { ENDING_SOUNDS, endingSamples, isEnding } from './ending';
import { eveningSamples, isEvening, LOOP_SECONDS } from './music';

export { LOOP_SECONDS };

// Tuesday's sounds are made here: no recording is shipped, so there is nothing to credit.
export const SYNTHESISED = ['beat', 'honk', 'splash', 'alarm', 'chime', 'whoosh', 'laugh', 'shutter', 'fanfare', 'ballDrop', 'wheel', 'dinnerMusic', 'finaleMusic', 'casinoMusic', 'roofRain', 'mumble', 'oranges', 'door', 'massageSoft', 'massageDrums', 'crack', 'aie', 'thunder', 'cluck', 'clap', 'boo', 'trolleyRoll', 'beltHum', 'roller', 'rumble', 'burner', 'wind', ...ENDING_SOUNDS] as const;
export type SynthName = (typeof SYNTHESISED)[number];

const TAU = Math.PI * 2;
const PEAK = 0.7;

const SECONDS = { beat: 0.12, honk: 0.45, splash: 1.1, alarm: 1.4, roofRain: 2, mumble: 2, oranges: 1.6, door: 1.2, cluck: 1.1, clap: 0.6, boo: 1, trolleyRoll: 1, beltHum: 1, roller: 0.9, rumble: 0.8, burner: 1.8, wind: 2 };

const square = (phase: number) => Math.tanh(4 * Math.sin(TAU * phase));

export function synthSamples(name: SynthName, rate: number, rand: () => number = Math.random): Float32Array {
  if (isEvening(name)) return eveningSamples(name, rate, rand);
  if (isEnding(name)) return endingSamples(name, rate, rand);
  const count = Math.round(rate * SECONDS[name]);
  const out = new Float32Array(count);
  let low = 0;
  let drop = 0;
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
    } else if (name === 'roofRain') {
      // A hiss on tin with single drops over it.
      low += (rand() * 2 - 1 - low) * 0.35;
      if (rand() < 90 / rate) drop = 1;
      drop *= Math.exp(-260 / rate);
      out[i] = (low * 0.6 + drop * Math.sin(TAU * 2100 * t) * 0.35) * Math.min(1, t * 100, left * 200);
    } else if (name === 'burner') {
      // Gas lit all at once, then its roar.
      low += (rand() * 2 - 1 - low) * (0.12 + 0.5 * Math.exp(-t * 9));
      out[i] = low * Math.min(1, t * 25, left * 3) * (0.85 + 0.15 * Math.sin(TAU * 31 * t));
    } else if (name === 'wind') {
      // Dark noise that swells twice a loop.
      low += (rand() * 2 - 1 - low) * 0.035;
      out[i] = low * (0.7 + 0.3 * Math.sin(TAU * t)) * Math.min(1, t * 50, left * 100);
    } else if (name === 'mumble') {
      // Two voices taking turns, syllables without words.
      const second = t % 1 >= 0.5;
      const syllable = Math.max(0, Math.sin(TAU * (second ? 3.5 : 4.5) * t)) ** 0.6 * Math.sin(Math.PI * ((t % 0.5) / 0.5));
      const hz = (second ? 190 : 120) * (1 + 0.12 * Math.sin(TAU * 2 * t));
      out[i] = (Math.sin(TAU * hz * t) + 0.5 * Math.sin(TAU * hz * 2 * t) + 0.3 * Math.sin(TAU * hz * 3 * t)) * syllable;
    } else if (name === 'oranges') {
      // Soft knocks, fewer as they come to rest.
      if (rand() < (22 * left) / rate) drop = 1;
      drop *= Math.exp(-55 / rate);
      out[i] = drop * Math.sin(TAU * 140 * t) * Math.min(1, left * 4);
    } else if (name === 'door') {
      // A heavy latch, then old wood turning.
      low += (rand() * 2 - 1 - low) * 0.08;
      out[i] = Math.sin(TAU * 90 * t) * Math.exp(-t * 20) + (t > 0.2 ? (low + 0.25 * square((70 + 30 * t) * t)) * Math.sin((Math.PI * (t - 0.2)) / 1) * 0.5 : 0);
      out[i]! *= Math.min(1, left * 8);
    } else if (name === 'cluck') {
      // Five short cries, each falling.
      const into = t % 0.22;
      out[i] = square((760 - 1400 * into) * into) * Math.exp(-into * 22) * Math.min(1, left * 8);
    } else if (name === 'clap') {
      // A few hands, not quite together.
      if (rand() < 30 / rate) drop = 1;
      drop *= Math.exp(-180 / rate);
      out[i] = (rand() * 2 - 1) * drop * Math.min(1, left * 8);
    } else if (name === 'boo') {
      // Low voices sliding down.
      const hz = 150 - 45 * t;
      out[i] = (Math.sin(TAU * hz * t) + 0.5 * Math.sin(TAU * hz * 2 * t) + 0.3 * Math.sin(TAU * (hz * 1.04) * t)) * Math.min(1, t * 12, left * 5);
    } else if (name === 'trolleyRoll') {
      // Small wheels over floor joints, seamless as a loop of one second.
      low += (rand() * 2 - 1 - low) * 0.12;
      out[i] = (low * 0.7 + Math.sin(TAU * 310 * t) * Math.exp(-(t % 0.25) * 60) * 0.3) * Math.min(1, t * 100, left * 200);
    } else if (name === 'beltHum') {
      out[i] = (Math.sin(TAU * 60 * t) + 0.4 * Math.sin(TAU * 120 * t) + 0.2 * Math.sin(TAU * 180 * t)) * (0.85 + 0.15 * Math.sin(TAU * 8 * t)) * Math.min(1, t * 100, left * 200);
    } else if (name === 'roller') {
      // Metal slats winding up, one after another.
      low += (rand() * 2 - 1 - low) * 0.5;
      out[i] = (low + 0.5 * square(180 * t)) * Math.exp(-(t % 0.07) * 70) * Math.min(1, left * 6);
    } else if (name === 'rumble') {
      // A stomach that is not happy.
      low += (rand() * 2 - 1 - low) * 0.03;
      const hz = 75 + 28 * Math.sin(TAU * 3.3 * t);
      out[i] = (Math.sin(TAU * hz * t) + low * 3) * Math.sin(Math.PI * (i / count)) * (0.6 + 0.4 * Math.sin(TAU * 7 * t));
    } else out[i] = square((t % 0.35 < 0.175 ? 940 : 700) * t) * Math.min(1, t * 60, left * 6);
  }
  const most = out.reduce((top, v) => Math.max(top, Math.abs(v)), 0) || 1;
  return out.map((v) => (v / most) * PEAK);
}
