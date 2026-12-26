// Every sound of the walk home is made here: no recording is shipped, so there is nothing to credit.

const TAU = Math.PI * 2;

const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function normalise(out: Float32Array, to: number): Float32Array {
  let most = 0;
  for (const v of out) most = Math.max(most, Math.abs(v));
  for (let i = 0; i < out.length; i++) out[i] = (out[i]! / (most || 1)) * to;
  return out;
}

function edges(out: Float32Array, rate: number, rise: number, fall: number): Float32Array {
  const head = Math.min(out.length, Math.round(rise * rate));
  const tail = Math.min(out.length, Math.round(fall * rate));
  for (let i = 0; i < head; i++) out[i]! *= i / head;
  for (let i = 0; i < tail; i++) out[out.length - 1 - i]! *= i / tail;
  return out;
}

// An old upright: slightly stiff strings in pairs, the high partials gone first, and the felt hammer under the onset.
export function pianoSamples(note: number, rate: number): Float32Array {
  const hz = 440 * 2 ** ((note - 69) / 12);
  const height = Math.min(1, Math.max(0, (note - 48) / 41));
  const seconds = 7 - 4 * height;
  const out = new Float32Array(Math.round(rate * seconds));
  const stiffness = 0.00035;
  for (let k = 1; k <= 10; k++) {
    // The hammer strikes near a seventh of the string, which thins those partials.
    const loud = (Math.abs(Math.sin((Math.PI * k) / 7.3)) + 0.08) / k ** 1.5;
    const decay = (3.6 / seconds) * (1 + 0.45 * (k - 1)) * (1 + height);
    for (const detune of [-0.0005, 0.0005]) {
      const f = k * hz * Math.sqrt((1 + stiffness * k * k) / (1 + stiffness)) * (1 + detune);
      if (f >= rate * 0.45) continue;
      const step = (TAU * f) / rate;
      const [cos, sin] = [Math.cos(step), Math.sin(step)];
      const fade = Math.exp(-decay / rate);
      let x = loud;
      let y = 0;
      for (let i = 0; i < out.length; i++) {
        out[i]! += y;
        const nx = (x * cos - y * sin) * fade;
        y = (x * sin + y * cos) * fade;
        x = nx;
      }
    }
  }
  normalise(out, 1);
  const rand = seeded(note * 97 + 1);
  let low = 0;
  for (let i = 0; i < rate * 0.08; i++) {
    const t = i / rate;
    low += (rand() * 2 - 1 - low) * 0.12;
    out[i]! += low * 0.9 * Math.exp(-t * 90) + 0.12 * Math.sin(TAU * 110 * t) * Math.exp(-t * 60);
  }
  return normalise(edges(out, rate, 0.004, 0.5), 0.8);
}

// Small hard wheels on Paris pavement: a low rumble and irregular ticks, made to loop.
export function wheelSamples(rate: number, rand: () => number): Float32Array {
  const count = Math.round(rate * 2);
  const overlap = Math.round(rate * 0.2);
  const raw = new Float32Array(count + overlap);
  let low = 0;
  let lower = 0;
  for (let i = 0; i < raw.length; i++) {
    low += (rand() * 2 - 1 - low) * 0.06;
    lower += (low - lower) * 0.12;
    raw[i] = lower * 4;
  }
  const out = raw.slice(0, count);
  for (let i = 0; i < overlap; i++) {
    const w = i / overlap;
    out[i] = raw[i]! * Math.sqrt(w) + raw[count + i]! * Math.sqrt(1 - w);
  }
  // The joints between the paving stones, the two wheels a moment apart.
  for (let at = 0; at < count; ) {
    const strength = 0.35 + rand() * 0.5;
    const ring = 900 + rand() * 1400;
    for (const [late, share] of [[0, 1], [0.035, 0.6]] as const) {
      const start = at + Math.round(late * rate);
      for (let i = 0; i < rate * 0.025; i++) {
        const t = i / rate;
        out[(start + i) % count]! += (Math.sin(TAU * ring * t) * 0.5 + (rand() * 2 - 1) * 0.5) * strength * share * Math.exp(-t * 260) * Math.min(1, i / 12);
      }
    }
    at += Math.round(rate * (0.09 + rand() * 0.22));
  }
  return normalise(out, 0.7);
}

// A phone on a table, twice.
export function buzzSamples(rate: number): Float32Array {
  const out = new Float32Array(Math.round(rate * 1.2));
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    for (const start of [0.02, 0.62]) {
      const into = t - start;
      if (into < 0 || into > 0.42) continue;
      const shape = Math.min(1, into * 40, (0.42 - into) * 25);
      out[i] = (Math.tanh(3 * Math.sin(TAU * 172 * t)) * (0.8 + 0.2 * Math.sin(TAU * 31 * t)) + 0.2 * Math.sin(TAU * 344 * t)) * shape;
    }
  }
  return normalise(out, 0.6);
}

// The latch, the weight of the door swinging, and its soft close.
export function doorSamples(rate: number, rand: () => number): Float32Array {
  const out = new Float32Array(Math.round(rate * 2.6));
  let low = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    const noise = rand() * 2 - 1;
    low += (noise - low) * 0.05;
    for (const [at, share] of [[0.02, 0.7], [0.11, 1]] as const) {
      if (t >= at) out[i]! += (noise * 0.4 + Math.sin(TAU * 1700 * t) * 0.6) * share * 0.5 * Math.exp(-(t - at) * 160);
    }
    if (t > 0.2 && t < 1.3) out[i]! += low * 1.2 * Math.sin((Math.PI * (t - 0.2)) / 1.1) ** 2;
    if (t >= 1.75) out[i]! += (Math.sin(TAU * 72 * t) * 0.9 + low * 1.5) * Math.exp(-(t - 1.75) * 12) * Math.min(1, (t - 1.75) * 150);
  }
  return normalise(edges(out, rate, 0.003, 0.2), 0.75);
}

// The impulse response of an empty street: a few walls close by, then a dark tail.
export function roomSamples(rate: number, seconds: number, rand: () => number): Float32Array {
  const out = new Float32Array(Math.round(rate * seconds));
  let low = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    low += (rand() * 2 - 1 - low) * (0.5 * Math.exp(-t * 2) + 0.12);
    out[i] = t < 0.012 ? 0 : low * Math.exp((-6 * t) / seconds);
  }
  for (const [at, share] of [[0.021, 0.5], [0.037, 0.4], [0.064, 0.3]] as const) out[Math.round(at * rate)]! += share;
  return normalise(edges(out, rate, 0.002, 0.1), 0.6);
}
