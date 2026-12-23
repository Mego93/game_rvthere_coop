import { BANK_GAP, ROAD_WIDTH, STRETCH_APART } from '../constants';
import type { Box } from '../course';
import { rotate, vec3 } from '../math';

// Where two legs of a hairpin come close at different heights, nothing of one may hang over the other: each is cut back short of the midline, and the land between them is the bank.

// m from the route beyond which no box of a segment can reach another stretch: a box's middle, its length and the midline rule's reach.
const MEET = 120;
// m along a box between the points that its edge is checked at.
const SAMPLE = 2;
// m, the steps a cut edge is drawn back by.
const STEP = 0.5;

// The boxes of the segment from `from` to `to` m along the route, each with its edges drawn back from other stretches; a box with nothing left is dropped.
export function createStretches(route: readonly (readonly [number, number])[]): <T extends Box>(boxes: T[], from: number, to: number) => T[] {
  const cum = [0];
  for (let i = 1; i < route.length; i++) cum.push(cum[i - 1]! + Math.hypot(route[i]![0] - route[i - 1]![0], route[i]![1] - route[i - 1]![1]));
  // The fraction along segment i of its point nearest to (x, z), and the squared distance there. No objects: a build asks hundreds of thousands of times.
  const fraction = (i: number, x: number, z: number): number => {
    const [ax, az] = route[i]!;
    const dx = route[i + 1]![0] - ax;
    const dz = route[i + 1]![1] - az;
    const length = dx * dx + dz * dz;
    return length === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / length));
  };
  const squared = (i: number, x: number, z: number): number => {
    const t = fraction(i, x, z);
    const [ax, az] = route[i]!;
    const ex = x - ax - (route[i + 1]![0] - ax) * t;
    const ez = z - az - (route[i + 1]![1] - az) * t;
    return ex * ex + ez * ez;
  };

  // The segments of other stretches that come within MEET m of the route between `from` and `to`; `first` is the first of its own.
  const meeting = (from: number, to: number): { first: number; others: number[] } => {
    let first = 0;
    while (first + 1 < route.length - 1 && cum[first + 1]! <= from + 1e-6) first++;
    const others = new Set<number>();
    // Route points are at most 10 m apart, so every fourth is near enough to judge by.
    for (let i = first; i < route.length && cum[i]! <= to + 1e-6; i += 4) {
      const [x, z] = route[i]!;
      for (let j = 0; j + 1 < route.length; j += 4) {
        if (Math.abs(cum[j]! - cum[i]!) <= STRETCH_APART || (route[j]![0] - x) ** 2 + (route[j]![1] - z) ** 2 >= MEET * MEET) continue;
        for (let k = Math.max(0, j - 4); k <= Math.min(route.length - 2, j + 3); k++) others.add(k);
      }
    }
    return { first, others: [...others] };
  };

  return (boxes, from, to) => {
    const { first, others } = meeting(from, to);
    if (others.length === 0) return boxes;
    return boxes.flatMap((box) => {
      const right = rotate(box.rot, vec3(1, 0, 0));
      const ahead = rotate(box.rot, vec3(0, 0, -1));
      const { x: hx, z: hz } = box.halfExtents;
      // The nearest point of the box's own segment to its middle.
      let best = Infinity;
      let at = first;
      for (let i = first; i + 1 < route.length && cum[i]! <= to + 1e-6; i++) {
        const d = squared(i, box.center.x, box.center.z);
        if (d < best) [best, at] = [d, i];
      }
      const t = fraction(at, box.center.x, box.center.z);
      const along = cum[at]! + (cum[at + 1]! - cum[at]!) * t;
      const ownX = route[at]![0] + (route[at + 1]![0] - route[at]![0]) * t;
      const ownZ = route[at]![1] + (route[at + 1]![1] - route[at]![1]) * t;
      // The box's middle across the road, from the centre line (right is positive).
      const centre = (box.center.x - ownX) * right.x + (box.center.z - ownZ) * right.z;
      // No point on the box's sides lies farther from its middle than hz + hx, nor needs more room than its own offset and the gap: farther segments cannot matter.
      const reach = Math.abs(centre) + hx + BANK_GAP + hz + hx;
      const near = others.filter((i) => Math.abs(cum[i]! - along) > STRETCH_APART && squared(i, box.center.x, box.center.z) <= reach * reach);
      if (near.length === 0) return box;
      const count = Math.max(1, Math.ceil((2 * hz) / SAMPLE));
      // Whether the line `lateral` m from the centre line, beside the whole box, keeps clear of the other stretches.
      const clear = (lateral: number): boolean => {
        const room = (Math.abs(lateral) + BANK_GAP) ** 2;
        for (let s = 0; s <= count; s++) {
          const u = -hz + (2 * hz * s) / count;
          const x = box.center.x + ahead.x * u + right.x * (lateral - centre);
          const z = box.center.z + ahead.z * u + right.z * (lateral - centre);
          for (const i of near) if (squared(i, x, z) < room) return false;
        }
        return true;
      };
      // Only an edge that lies out beyond the road is drawn back. The gap to another stretch never grows faster than the edge moves out, so the last clear step is found by halving.
      const drawIn = (edge: number): number => {
        if (Math.abs(edge) <= ROAD_WIDTH / 2 + STEP || clear(edge)) return edge;
        const side = Math.sign(edge);
        let lo = 0;
        let hi = Math.ceil((Math.abs(edge) - ROAD_WIDTH / 2) / STEP);
        while (hi - lo > 1) {
          const mid = (lo + hi) >> 1;
          if (clear(edge - side * mid * STEP)) hi = mid;
          else lo = mid;
        }
        return edge - side * hi * STEP;
      };
      const low = drawIn(centre - hx);
      const high = drawIn(centre + hx);
      if (low === centre - hx && high === centre + hx) return box;
      if (high - low < STEP) return [];
      const shift = (low + high) / 2 - centre;
      return {
        ...box,
        center: vec3(box.center.x + right.x * shift, box.center.y + right.y * shift, box.center.z + right.z * shift),
        halfExtents: vec3((high - low) / 2, box.halfExtents.y, hz),
      };
    });
  };
}
