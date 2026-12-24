import { corridorHeightAt, corridorOf, type BuiltCourse } from '@lodgy/shared';
import { mountainRelief, noise2 } from './mountainRelief';

// The faces of the mountain are shaped sideways, which a grid of heights cannot do: long edges are split and each point is moved in or out of the face, into gullies and ridges with a fan at the foot. Drawing only.

// m, the longest edge left on a face.
const EDGE = 3.2;
// m the face may come out toward the foot, and be cut back into the hill.
const OUT = 2.4;
const IN = 4.5;
// m either side over which a face's slope and the direction it looks are taken.
const REACH = 3;

export interface Shaped {
  positions: number[];
  colours: number[];
  indices: number[];
  // Which of the four sides of the ground given each point lies on, a bit each: two points of a triangle on one side are an edge of the whole.
  sides: Uint8Array;
}

const smooth = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

// 1 in the floor of a gully, 0 on the crest between two.
const gully = (x: number, z: number, size: number): number => {
  const n = noise2(x / size, z / size) + (noise2(x / (size * 0.45) + 9, z / (size * 0.45)) - 0.5) * 0.35;
  return 1 - Math.min(1, Math.abs(n - 0.5) * 3.4);
};

export function createSculptor(course: BuiltCourse, edge = EDGE): (positions: ArrayLike<number>, colours: ArrayLike<number>, indices: ArrayLike<number>) => Shaped {
  const corridor = corridorOf(course)!;
  const relief = mountainRelief(course);
  const height = (x: number, z: number, or: number): number => {
    const y = corridorHeightAt(corridor, x, z);
    return y === null ? or : y + relief.delta(x, z);
  };

  // Where a point of the land is moved to.
  const move = (x: number, y: number, z: number): [number, number, number] => {
    const gx = (height(x + REACH, z, y) - height(x - REACH, z, y)) / (2 * REACH);
    const gz = (height(x, z + REACH, y) - height(x, z - REACH, y)) / (2 * REACH);
    const slope = Math.sqrt(gx * gx + gz * gz);
    const w = smooth((slope - 0.7) / 1.3);
    if (w === 0) return [x, y, z];
    // Downhill, out of the face.
    const ox = -gx / slope;
    const oz = -gz / slope;
    const low = Math.min(y, height(x + ox * 7, z + oz * 7, y));
    const high = Math.max(y, height(x - ox * 7, z - oz * 7, y));
    const t = high - low < 1 ? 0.5 : (y - low) / (high - low);
    // Gullies run down the face, wander with height, widen toward the foot and branch toward the crest.
    const bend = (noise2(y / 8, (x + z) / 40) - 0.5) * 6;
    const main = gully(x + bend + y * 0.12, z - bend + y * 0.07, 10) ** (1 + 2.2 * t);
    const branch = gully(x - y * 0.45 + 50, z + y * 0.45, 4.5) ** 2 * smooth(t * 1.6 - 0.2);
    const rough = noise2((x + y) / 1.9, (z - y) / 1.9) - 0.5;
    const fan = (1 - t) ** 3 * 2.6;
    let out = fan + (0.5 - t) * 1.6 - main * 4.2 - branch * 1.6 + rough * 0.9;
    out = Math.max(-IN, Math.min(OUT, out)) * w;
    // The crest is notched where a gully reaches it.
    const notch = smooth((t - 0.7) / 0.3) * (main * 1.6 + noise2(x / 6 + 4, z / 6) * 1.2) * w;
    return [x + ox * out, y - notch, z + oz * out];
  };

  return (from, shade, faces) => {
    const positions: number[] = [];
    const colours: number[] = [];
    for (let k = 0; k < from.length; k++) {
      positions.push(from[k]!);
      colours.push(shade[k]!);
    }
    // The triangles that need no more splitting, and those still to look at.
    const indices: number[] = [];
    let open: ArrayLike<number> = faces;
    for (let pass = 0; pass < 6 && open.length > 0; pass++) {
      const middles = new Map<number, number>();
      const middle = (a: number, b: number): number => {
        const dy = positions[a * 3 + 1]! - positions[b * 3 + 1]!;
        // Only the faces need it: flat ground keeps its triangles.
        if (Math.abs(dy) < 1.5) return -1;
        const dx = positions[a * 3]! - positions[b * 3]!;
        const dz = positions[a * 3 + 2]! - positions[b * 3 + 2]!;
        if (dx * dx + dy * dy + dz * dz <= edge * edge) return -1;
        const key = a < b ? a * 1e6 + b : b * 1e6 + a;
        let found = middles.get(key);
        if (found !== undefined) return found;
        found = positions.length / 3;
        for (let c = 0; c < 3; c++) {
          positions.push((positions[a * 3 + c]! + positions[b * 3 + c]!) / 2);
          colours.push((colours[a * 3 + c]! + colours[b * 3 + c]!) / 2);
        }
        middles.set(key, found);
        return found;
      };
      const next: number[] = [];
      for (let f = 0; f < open.length; f += 3) {
        const a = open[f]!;
        const b = open[f + 1]!;
        const c = open[f + 2]!;
        const ab = middle(a, b);
        const bc = middle(b, c);
        const ca = middle(c, a);
        const count = (ab >= 0 ? 1 : 0) + (bc >= 0 ? 1 : 0) + (ca >= 0 ? 1 : 0);
        if (count === 0) {
          indices.push(a, b, c);
          continue;
        }
        if (count === 3) {
          next.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
          continue;
        }
        // Turned so that the first edge is split, and for two the second also.
        let [p, q, r, m, n] = [a, b, c, ab, bc];
        if (count === 1) {
          if (bc >= 0) [p, q, r, m] = [b, c, a, bc];
          else if (ca >= 0) [p, q, r, m] = [c, a, b, ca];
          next.push(p, m, r, m, q, r);
        } else {
          if (ab < 0) [p, q, r, m, n] = [b, c, a, bc, ca];
          else if (bc < 0) [p, q, r, m, n] = [c, a, b, ca, ab];
          next.push(m, q, n, p, m, n, p, n, r);
        }
      }
      open = next;
    }
    for (let k = 0; k < open.length; k++) indices.push(open[k]!);
    let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (let v = 0; v < from.length; v += 3) {
      x0 = Math.min(x0, from[v]!);
      x1 = Math.max(x1, from[v]!);
      z0 = Math.min(z0, from[v + 2]!);
      z1 = Math.max(z1, from[v + 2]!);
    }
    const sides = new Uint8Array(positions.length / 3);
    for (let v = 0; v < positions.length; v += 3) {
      sides[v / 3] = (positions[v] === x0 ? 1 : 0) | (positions[v] === x1 ? 2 : 0) | (positions[v + 2] === z0 ? 4 : 0) | (positions[v + 2] === z1 ? 8 : 0);
      const [x, y, z] = move(positions[v]!, positions[v + 1]!, positions[v + 2]!);
      positions[v] = x;
      positions[v + 1] = y;
      positions[v + 2] = z;
    }
    return { positions, colours, indices, sides };
  };
}
