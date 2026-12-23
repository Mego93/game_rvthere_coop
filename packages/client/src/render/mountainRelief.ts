import { corridorOf, rotate, vec3, type BuiltCourse } from '@lodgy/shared';

// The mountain's banks are near-vertical in the physics, a 4 m grid that steps along its crest. They are drawn as eroded earth instead: cut back from the foot into gullies, ridges and debris fans, never above the physics land and never under the road or its shoulders. Drawing only.

// m between the samples.
const CELL = 2;
// Rise over run of the faces: the floor of a gully, the back of a ridge, and the steepest face left under a road.
const SLOPE_LOW = 0.8;
const SLOPE_HIGH = 2.6;
const HELD = 3.2;
// m between neighbouring samples that can still be walked.
const WALK = 1.6;
// Samples past a road's shoulders that stay as the physics has them.
const STRAY = 7;
// m of debris fan at the foot of a face, and its rise over run.
const FAN = 7;
const FAN_SLOPE = 0.55;
// m from its foot that a face leans back over.
const RUN = 34;

const hash = (x: number, z: number): number => {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(z, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
};

// Value noise in [0, 1].
export function noise2(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const s = (t: number) => t * t * (3 - 2 * t);
  const u = s(x - ix);
  const v = s(z - iz);
  const low = hash(ix, iz) + (hash(ix + 1, iz) - hash(ix, iz)) * u;
  const high = hash(ix, iz + 1) + (hash(ix + 1, iz + 1) - hash(ix, iz + 1)) * u;
  return low + (high - low) * v;
}

// 1 on a ridge's crest, 0 in the floor of a gully.
const ridge = (x: number, z: number, size: number): number => {
  const warp = noise2(x / (size * 2.3) + 7.1, z / (size * 2.3)) * size * 1.6;
  return Math.min(1, Math.abs(noise2((x + warp) / size, (z - warp) / size) - 0.5) * 3.2);
};

export interface Relief {
  // m to add to the physics land at (x, z) when drawing it; never above 0.
  delta(x: number, z: number): number;
}

const cache = new WeakMap<BuiltCourse, Relief>();

export function mountainRelief(course: BuiltCourse): Relief {
  let found = cache.get(course);
  if (!found) {
    found = build(course);
    cache.set(course, found);
  }
  return found;
}

function build(course: BuiltCourse): Relief {
  const corridor = corridorOf(course);
  if (!corridor) return { delta: () => 0 };
  let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const t of corridor.tiles) {
    x0 = Math.min(x0, t.x0);
    z0 = Math.min(z0, t.z0);
    x1 = Math.max(x1, t.x0 + t.cols * t.cell);
    z1 = Math.max(z1, t.z0 + t.rows * t.cell);
  }
  const w = Math.round((x1 - x0) / CELL) + 1;
  const d = Math.round((z1 - z0) / CELL) + 1;
  const h = new Float32Array(w * d).fill(NaN);
  for (const t of corridor.tiles) {
    const from = Math.round((t.x0 - x0) / CELL);
    const down = Math.round((t.z0 - z0) / CELL);
    // Two samples to a cell: the tile's own heights, and halfway between them on the cell's edges and its diagonal.
    const stride = t.rows + 1;
    const own = (i: number, j: number) => t.heights[j + i * stride]!;
    for (let j = 0; j <= t.rows * 2; j++) {
      for (let i = 0; i <= t.cols * 2; i++) {
        const a = i >> 1;
        const b = j >> 1;
        const y = i % 2 === 0 ? (j % 2 === 0 ? own(a, b) : (own(a, b) + own(a, b + 1)) / 2) : j % 2 === 0 ? (own(a, b) + own(a + 1, b)) / 2 : (own(a + 1, b) + own(a, b + 1)) / 2;
        h[from + i + (down + j) * w] = y;
      }
    }
  }
  // Where a box of road or shoulder lies, the land stays.
  const held = new Uint8Array(w * d);
  for (const box of course.ground) {
    const u = rotate(box.rot, vec3(1, 0, 0));
    const v = rotate(box.rot, vec3(0, 0, 1));
    const { x: hx, z: hz } = box.halfExtents;
    for (let a = -hx; a <= hx + 1e-6; a += Math.min(CELL * 0.7, hx)) {
      for (let b = -hz; b <= hz + 1e-6; b += Math.min(CELL * 0.7, Math.max(hz, 0.1))) {
        const i = Math.round((box.center.x + u.x * a + v.x * b - x0) / CELL);
        const j = Math.round((box.center.z + u.z * a + v.z * b - z0) / CELL);
        if (i >= 0 && j >= 0 && i < w && j < d) held[i + j * w] = 1;
      }
    }
  }
  // And so does what can be walked to in a few steps from there: the land that is shaped is out of anyone's ordinary way.
  const queue: number[] = [];
  const steps = new Uint8Array(w * d);
  for (let c = 0; c < w * d; c++) if (held[c] && !Number.isNaN(h[c]!)) queue.push(c);
  for (let k = 0; k < queue.length; k++) {
    const c = queue[k]!;
    for (const n of [c - 1, c + 1, c - w, c + w]) {
      if (steps[c]! >= STRAY || n < 0 || n >= w * d || held[n] || !(Math.abs(h[n]! - h[c]!) <= WALK)) continue;
      held[n] = 1;
      steps[n] = steps[c]! + 1;
      queue.push(n);
    }
  }
  // Each cell takes the lowest (cut) or highest (hold) face rising or falling from any other, passed on neighbour to neighbour.
  const spread = (values: Float32Array, source: Int32Array, from: (s: number, run: number) => number, better: (a: number, b: number) => boolean) => {
    const pass = (dj: number) => {
      // The four neighbours already passed, as steps of column and row.
      const across = [-dj, -dj, 0, dj];
      const down = [0, -dj, -dj, -dj];
      for (let j = dj > 0 ? 0 : d - 1; j >= 0 && j < d; j += dj) {
        for (let i = dj > 0 ? 0 : w - 1; i >= 0 && i < w; i += dj) {
          const c = i + j * w;
          if (Number.isNaN(h[c]!)) continue;
          let tried = -1;
          for (let k = 0; k < 4; k++) {
            const ni = i + across[k]!;
            const nj = j + down[k]!;
            if (ni < 0 || nj < 0 || ni >= w || nj >= d) continue;
            const s = source[ni + nj * w]!;
            // The cell's own source can give it nothing better.
            if (s < 0 || s === source[c] || s === tried) continue;
            tried = s;
            const value = from(s, Math.sqrt((i - (s % w)) ** 2 + (j - Math.floor(s / w)) ** 2) * CELL);
            if (source[c]! < 0 || better(value, values[c]!)) {
              values[c] = value;
              source[c] = s;
            }
          }
        }
      }
    };
    pass(1);
    pass(-1);
    pass(1);
  };
  const xOf = (s: number) => x0 + (s % w) * CELL;
  const zOf = (s: number) => z0 + Math.floor(s / w) * CELL;

  // The slope above each foot: low where a gully starts, high where a ridge does.
  const slope = new Float32Array(w * d);
  const tall = new Float32Array(w * d);
  const cut = new Float32Array(w * d);
  const cutFrom = new Int32Array(w * d).fill(-1);
  const hold = new Float32Array(w * d).fill(-Infinity);
  const holdFrom = new Int32Array(w * d).fill(-1);
  for (let c = 0; c < w * d; c++) {
    if (Number.isNaN(h[c]!)) continue;
    const x = xOf(c);
    const z = zOf(c);
    const big = ridge(x, z, 17);
    slope[c] = SLOPE_LOW + (SLOPE_HIGH - SLOPE_LOW) * (big * 0.7 + ridge(x + 311, z, 6.5) * 0.3);
    // Several heights: how far this foot's face may rise before it rounds off.
    tall[c] = 14 + 46 * noise2(x / 47 + 3.3, z / 47) ** 1.4 + 9 * ridge(x, z + 97, 13);
    cut[c] = h[c]!;
    cutFrom[c] = c;
    if (held[c]) {
      hold[c] = h[c]!;
      holdFrom[c] = c;
    }
  }
  const profile = (s: number, run: number): number => {
    const rise = run < FAN ? run * FAN_SLOPE : FAN * FAN_SLOPE + (run - FAN) * slope[s]!;
    const top = tall[s]!;
    // Past its height the face leans back to a brow; far from its foot it cuts nothing.
    return h[s]! + (rise < top ? rise : top + (rise - top) * 0.35) + Math.max(0, run - RUN) * 2.5;
  };
  spread(cut, cutFrom, profile, (a, b) => a < b);
  spread(hold, holdFrom, (s, run) => h[s]! - run * HELD, (a, b) => a > b);

  const delta = new Float32Array(w * d);
  for (let c = 0; c < w * d; c++) {
    if (Number.isNaN(h[c]!) || held[c]) continue;
    const s = cutFrom[c]!;
    let y = Math.min(h[c]!, cut[c]!);
    const rise = y - h[s]!;
    if (rise > 1) {
      // Gullies run down the fall line (their place is the foot's), widen downwards and branch higher up.
      const x = xOf(c);
      const z = zOf(c);
      const sx = xOf(s);
      const sz = zOf(s);
      const up = Math.min(1, rise / 30);
      const main = 1 - ridge(sx + rise * 0.18, sz - rise * 0.12, 11);
      const fine = 1 - ridge(sx * 1.0 + x * 0.35, sz + z * 0.35, 5);
      y -= Math.min(1, rise / 6) * (main * main * (7 - 3 * up) + fine * fine * 2.2 * up);
      y = Math.max(y, h[s]!);
      // Rough ground, so no face is a clean plane.
      y -= noise2(x / 3.1, z / 3.1) * 1.1 * Math.min(1, rise / 8);
    }
    delta[c] = Math.min(0, Math.max(y, hold[c]!) - h[c]!);
  }
  // Rounds the edges the passes leave.
  const round = new Float32Array(delta);
  for (let j = 1; j < d - 1; j++) {
    for (let i = 1; i < w - 1; i++) {
      const c = i + j * w;
      if (held[c] || Number.isNaN(h[c]!)) continue;
      let sum = 0;
      let count = 0;
      for (let b = -1; b <= 1; b++) {
        for (let a = -1; a <= 1; a++) {
          const n = c + a + b * w;
          if (Number.isNaN(h[n]!)) continue;
          sum += h[n]! + delta[n]!;
          count++;
        }
      }
      round[c] = Math.min(0, sum / count - h[c]!);
    }
  }
  return {
    delta(x, z) {
      const u = (x - x0) / CELL;
      const v = (z - z0) / CELL;
      const i = Math.floor(u);
      const j = Math.floor(v);
      if (i < 0 || j < 0 || i >= w - 1 || j >= d - 1) return 0;
      const a = round[i + j * w]!;
      const b = round[i + 1 + j * w]!;
      const c = round[i + (j + 1) * w]!;
      const e = round[i + 1 + (j + 1) * w]!;
      const low = a + (b - a) * (u - i);
      return low + (c + (e - c) * (u - i) - low) * (v - j);
    },
  };
}
