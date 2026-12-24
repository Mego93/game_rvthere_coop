import { corridorOf, rotate, vec3, type BuiltCourse, type CorridorTile } from '@lodgy/shared';

// The mountain's banks are near-vertical in the physics, a 4 m grid that steps along its crest. They are drawn as eroded earth instead: cut back from the foot into gullies, ridges and debris fans, never above the physics land and never under the road or its shoulders. Drawing only.

// m between the samples.
const CELL = 2;
// Rise over run of the faces: the floor of a gully, the back of a ridge, and the steepest face left under a road.
const SLOPE_LOW = 0.8;
const SLOPE_HIGH = 2.6;
const HELD = 3.2;
const LEAST_HELD = 3.19;
// m between neighbouring samples that can still be walked.
const WALK = 1.6;
// Samples past a road's shoulders that stay as the physics has them.
const STRAY = 7;
// Every face stands higher over its foot than this many m per m of run: the lowest, 14 m tall over the gentlest slope, is 18 m high after 34 m.
const LEAST = 0.5;
// m, a little less than the lowest step from one sample to the next that a face can climb.
const STEP = 1;
// Blocks of 2 ** BLOCK samples to a side.
const BLOCK = 4;
// m of debris fan at the foot of a face, and its rise over run.
const FAN = 7;
const FAN_SLOPE = 0.55;
// m, the lowest height at which a face rounds off to its brow; above the top of the fan.
const TALL_MIN = 14;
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
  const fx = x - ix;
  const fz = z - iz;
  const u = fx * fx * (3 - 2 * fx);
  const v = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz);
  const b = hash(ix, iz + 1);
  const low = a + (hash(ix + 1, iz) - a) * u;
  const high = b + (hash(ix + 1, iz + 1) - b) * u;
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

// The work goes through small functions called many times over: the engine is quick to compile those, and slow with one long run through a big one.

// Two samples to a cell of the tile: its own heights, and halfway between them on the cell's edges and its diagonal.
function fill(h: Float32Array, w: number, { rows, cols, heights }: CorridorTile, from: number, down: number): void {
  const stride = rows + 1;
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const here = j + i * stride;
      const c = from + i * 2 + (down + j * 2) * w;
      h[c] = heights[here]!;
      if (i < cols) h[c + 1] = (heights[here]! + heights[here + stride]!) / 2;
      if (j < rows) h[c + w] = (heights[here]! + heights[here + 1]!) / 2;
      if (i < cols && j < rows) h[c + w + 1] = (heights[here + stride]! + heights[here + 1]!) / 2;
    }
  }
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
  for (const t of corridor.tiles) fill(h, w, t, Math.round((t.x0 - x0) / CELL), Math.round((t.z0 - z0) / CELL));
  // Most of the grid has no land, so everything below is kept per cell of land: `slot` is a grid cell's number among them, -1 without land. It has a rim of one cell more all round, so that a neighbour is always there to ask.
  const wide = w + 2;
  const slot = new Int32Array(wide * (d + 2)).fill(-1);
  let count = 0;
  // Each cell of land's place in `slot`, its column and row, and its height.
  const place = new Int32Array(w * d);
  const column = new Int32Array(w * d);
  const row = new Int32Array(w * d);
  const land = new Float32Array(w * d);
  for (let j = 0, c = 0; j < d; j++) {
    for (let i = 0; i < w; i++, c++) {
      const y = h[c]!;
      if (y !== y) continue;
      const at = (j + 1) * wide + i + 1;
      slot[at] = count;
      place[count] = at;
      column[count] = i;
      row[count] = j;
      land[count++] = y;
    }
  }
  // Where a box of road or shoulder lies, the land stays.
  const held = new Uint8Array(count);
  for (const box of course.ground) {
    const u = rotate(box.rot, vec3(1, 0, 0));
    const v = rotate(box.rot, vec3(0, 0, 1));
    const { x: hx, z: hz } = box.halfExtents;
    for (let a = -hx; a <= hx + 1e-6; a += Math.min(CELL * 0.7, hx)) {
      for (let b = -hz; b <= hz + 1e-6; b += Math.min(CELL * 0.7, Math.max(hz, 0.1))) {
        const i = Math.round((box.center.x + u.x * a + v.x * b - x0) / CELL);
        const j = Math.round((box.center.z + u.z * a + v.z * b - z0) / CELL);
        const n = i < 0 || j < 0 || i >= w || j >= d ? -1 : slot[(j + 1) * wide + i + 1]!;
        if (n >= 0) held[n] = 1;
      }
    }
  }
  // And so does what can be walked to in a few steps from there: the land that is shaped is out of anyone's ordinary way.
  const queue: number[] = [];
  const steps = new Uint8Array(count);
  for (let n = 0; n < count; n++) if (held[n]) queue.push(n);
  for (let k = 0; k < queue.length; k++) {
    const c = queue[k]!;
    if (steps[c]! >= STRAY) continue;
    for (const step of [-1, 1, -wide, wide]) {
      const n = slot[place[c]! + step]!;
      if (n < 0 || held[n] || !(Math.abs(land[n]! - land[c]!) <= WALK)) continue;
      held[n] = 1;
      steps[n] = steps[c]! + 1;
      queue.push(n);
    }
  }
  // Few cells are ever cut, so only those that can take a face are asked: `ask` holds them. A face starts at a step it can climb from one cell to the next, and goes on to the neighbours of a cell it cut.
  const ask = new Uint8Array(count);
  const around = [-1, -wide - 1, -wide, -wide + 1, 1, wide - 1, wide, wide + 1];
  for (let c = 0; c < count; c++) {
    const y = land[c]!;
    for (let k = 4; k < 8; k++) {
      const n = slot[place[c]! + around[k]!]!;
      if (n < 0) continue;
      const step = y - land[n]!;
      if (step > STEP) ask[c] = 1;
      else if (step < -STEP) ask[n] = 1;
    }
  }
  // Each cell takes the lowest (sign 1) or highest (sign -1) face rising or falling from any other, passed on neighbour to neighbour.
  // A face moves at least `least` m from its source's height per m of run, so a source too near a cell's own value in height, or on the wrong side of it, is passed over unasked.
  const spread = (values: Float32Array, source: Int32Array, from: (s: number, run: number) => number, sign: 1 | -1, least: number) => {
    const reach = (CELL * least) ** 2;
    const pass = (dj: 1 | -1) => {
      // The four neighbours already passed: the one before in the row, then the three of the row before.
      const steps = [-dj, -dj * (wide + 1), -dj * wide, -dj * (wide - 1)];
      for (let c = dj > 0 ? 0 : count - 1; c >= 0 && c < count; c += dj) {
        if (ask[c] === 0) continue;
        const here = place[c]!;
        let own = source[c]!;
        let tried = -1;
        let changed = false;
        for (let k = 0; k < 4; k++) {
          const n = slot[here + steps[k]!]!;
          if (n < 0) continue;
          const s = source[n]!;
          // The cell's own source can give it nothing better.
          if (s < 0 || s === own || s === tried) continue;
          tried = s;
          const room = (values[c]! - land[s]!) * sign;
          if (room <= 0) continue;
          const di = column[c]! - column[s]!;
          const dk = row[c]! - row[s]!;
          if ((di * di + dk * dk) * reach >= room * room) continue;
          const value = from(s, Math.sqrt(di * di + dk * dk) * CELL);
          if ((value - values[c]!) * sign < 0) {
            values[c] = value;
            source[c] = s;
            own = s;
            changed = true;
          }
        }
        if (changed) for (let k = 0; k < 8; k++) ask[Math.max(0, slot[here + around[k]!]!)] = 1;
      }
    };
    pass(1);
    pass(-1);
    pass(1);
  };

  // The slope above each foot: low where a gully starts, high where a ridge does. Few cells are ever the foot of a face, so each is worked out when first asked; 0 is not yet.
  const slope = new Float32Array(count);
  const tall = new Float32Array(count);
  const cut = land.slice(0, count);
  const cutFrom = new Int32Array(count);
  const xOf = (n: number) => x0 + column[n]! * CELL;
  const zOf = (n: number) => z0 + row[n]! * CELL;
  for (let c = 0; c < count; c++) cutFrom[c] = c;
  const foot = (s: number): void => {
    const x = xOf(s);
    const z = zOf(s);
    slope[s] = SLOPE_LOW + (SLOPE_HIGH - SLOPE_LOW) * (ridge(x, z, 17) * 0.7 + ridge(x + 311, z, 6.5) * 0.3);
    // Several heights: how far this foot's face may rise before it rounds off.
    tall[s] = TALL_MIN + 46 * noise2(x / 47 + 3.3, z / 47) ** 1.4 + 9 * ridge(x, z + 97, 13);
  };
  const profile = (s: number, run: number): number => {
    // The fan is lower than any face is tall.
    if (run < FAN) return land[s]! + run * FAN_SLOPE;
    if (slope[s] === 0) foot(s);
    const rise = FAN * FAN_SLOPE + (run - FAN) * slope[s]!;
    const top = tall[s]!;
    // Past its height the face leans back to a brow; far from its foot it cuts nothing.
    return land[s]! + (rise < top ? rise : top + (rise - top) * 0.35) + Math.max(0, run - RUN) * 2.5;
  };
  spread(cut, cutFrom, profile, 1, LEAST);
  const shaped: number[] = [];
  for (let c = 0; c < count; c++) if (!held[c] && cutFrom[c] !== c) shaped.push(c);
  for (const c of shaped) {
    const s = cutFrom[c]!;
    let y = Math.min(land[c]!, cut[c]!);
    const rise = y - land[s]!;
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
      y = Math.max(y, land[s]!);
      // Rough ground, so no face is a clean plane.
      y -= noise2(x / 3.1, z / 3.1) * 1.1 * Math.min(1, rise / 8);
    }
    cut[c] = y;
  }
  // What a road holds up matters only down to the lowest cut cell round about: that reaches less far than one block of cells, so each cell starts from the lowest cut in its own block and those round it.
  const blocksWide = (w >> BLOCK) + 3;
  const lowest = new Float32Array(blocksWide * ((d >> BLOCK) + 3)).fill(Infinity);
  for (const c of shaped) {
    const b = ((row[c]! >> BLOCK) + 1) * blocksWide + (column[c]! >> BLOCK) + 1;
    lowest[b] = Math.min(lowest[b]!, cut[c]!);
  }
  const floor = lowest.map((y, b) => {
    for (const n of [-1, 1, -blocksWide - 1, -blocksWide, -blocksWide + 1, blocksWide - 1, blocksWide, blocksWide + 1]) y = Math.min(y, lowest[b + n] ?? Infinity);
    return y;
  });
  const hold = new Float32Array(count);
  const holdFrom = new Int32Array(count).fill(-1);
  const holders: number[] = [];
  for (let c = 0; c < count; c++) {
    const low = floor[((row[c]! >> BLOCK) + 1) * blocksWide + (column[c]! >> BLOCK) + 1]!;
    hold[c] = held[c] ? land[c]! : low;
    if (!held[c]) continue;
    holdFrom[c] = c;
    if (low < land[c]! - CELL * LEAST_HELD) holders.push(c);
  }
  ask.fill(0);
  for (const c of holders) {
    for (let k = 0; k < 8; k++) {
      const n = slot[place[c]! + around[k]!]!;
      if (n >= 0 && hold[n]! < land[c]! - CELL * LEAST_HELD) ask[n] = 1;
    }
  }
  spread(hold, holdFrom, (s, run) => land[s]! - run * HELD, -1, LEAST_HELD);

  const delta = new Float32Array(count);
  for (const c of shaped) delta[c] = Math.min(0, Math.max(cut[c]!, hold[c]!) - land[c]!);
  // Rounds the edges the passes leave; the heights' own grid, by now the cut land, is averaged into the result.
  for (const c of shaped) h[column[c]! + row[c]! * w] = land[c]! + delta[c]!;
  const round = new Float32Array(w * d);
  for (let c = 0; c < count; c++) {
    const i = column[c]!;
    const j = row[c]!;
    if (held[c] || i === 0 || j === 0 || i === w - 1 || j === d - 1) {
      round[i + j * w] = delta[c]!;
      continue;
    }
    const k = i + j * w;
    let mean = (h[k - w - 1]! + h[k - w]! + h[k - w + 1]! + h[k - 1]! + h[k]! + h[k + 1]! + h[k + w - 1]! + h[k + w]! + h[k + w + 1]!) / 9;
    // At the land's edge, of those that are there.
    if (mean !== mean) {
      let sum = 0;
      let samples = 0;
      for (const n of [k - w - 1, k - w, k - w + 1, k - 1, k, k + 1, k + w - 1, k + w, k + w + 1]) {
        if (h[n]! !== h[n]!) continue;
        sum += h[n]!;
        samples++;
      }
      mean = sum / samples;
    }
    round[k] = Math.min(0, mean - land[c]!);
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
