// No recording of a crowd is shipped, so the souk's murmur is made here: bands of noise in the range of voices, swelling each at its own pace.
const VOICES = [220, 330, 470, 620, 840];
const PEAK = 0.45;

export function crowdSamples(rate: number, seconds: number, rand: () => number = Math.random): Float32Array {
  const count = Math.round(rate * seconds);
  const out = new Float32Array(count);
  VOICES.forEach((pitch, voice) => {
    const w = (2 * Math.PI * pitch) / rate;
    const radius = 0.97;
    let [y1, y2] = [0, 0];
    // Whole swells in the loop, so that its ends meet.
    const swells = voice + 2;
    for (let i = 0; i < count; i++) {
      const y = (rand() * 2 - 1) + 2 * radius * Math.cos(w) * y1 - radius * radius * y2;
      y2 = y1;
      y1 = y;
      out[i]! += y * (0.55 + 0.45 * Math.sin((2 * Math.PI * swells * i) / count + voice * 1.7));
    }
  });
  const fade = Math.min(count >> 1, Math.round(rate * 0.05));
  for (let i = 0; i < fade; i++) {
    out[i]! *= i / fade;
    out[count - 1 - i]! *= i / fade;
  }
  const peak = out.reduce((most, v) => Math.max(most, Math.abs(v)), 0) || 1;
  return out.map((v) => (v / peak) * PEAK);
}
