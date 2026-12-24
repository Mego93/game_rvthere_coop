import type { TrafficKind, TrafficLane } from '../traffic';
import { QUARTER_ROADS, QUARTER_ROUNDABOUTS } from './quarterLayout';

// The traffic's lanes: loops over the road graph, keeping right. Each block's loop goes round it on its own side of the street, so only the roundabouts are shared.

type Point = [x: number, z: number];

interface Loop {
  id: string;
  nodes: string[];
  speeds: Partial<Record<TrafficKind, number>>;
}

const LOOPS: readonly Loop[] = [
  { id: 'outer', nodes: ['westCorner', 'gate', 'eastCorner', 'tower', 'towerNorth', 'northEast', 'bigRound', 'roundB', 'roundA'], speeds: { car: 10, scooter: 8 } },
  { id: 'centre', nodes: ['westCorner', 'roundA', 'roundB', 'avenue', 'restaurantWest', 'north', 'bay', 'cross', 'towerNorth', 'tower', 'eastCorner', 'gate'], speeds: { car: 11, scooter: 8 } },
  // Twice through each roundabout of the north-west, so that it gives way at them.
  { id: 'round', nodes: ['bigRound', 'roundB', 'roundA', 'roundB'], speeds: { car: 9, scooter: 7 } },
  { id: 'restaurant', nodes: ['avenue', 'cross', 'bay', 'north', 'restaurantWest'], speeds: { car: 8, scooter: 7 } },
  { id: 'park', nodes: ['roundB', 'bigRound', 'northEast', 'towerNorth', 'cross', 'avenue'], speeds: { carriage: 2.8 } },
];

// m of radius at a street corner, and between points round a roundabout.
const CORNER = 5;
const ARC_STEP = 2;
// m before the ring at which a vehicle gives way, and along the other's circle that it watches.
const LINE = 3.5;
const WATCH_BEFORE = 14;
const WATCH_AFTER = 4;
const TURN = Math.PI * 2;

const node = (id: string): Point => QUARTER_ROADS.nodes[id]!;
const offsetOf = (a: string, b: string): number => QUARTER_ROADS.edges.find((e) => (e.from === a && e.to === b) || (e.from === b && e.to === a))!.width / 4;

interface Passage {
  round: string;
  arm: string;
  // The angle it joins the circle at, how far round it goes, and its first and last point there.
  angle: number;
  sweep: number;
  first: number;
  last: number;
}

function trace(nodes: readonly string[]): { points: Point[]; passages: Passage[] } {
  const points: Point[] = [];
  const passages: Passage[] = [];
  nodes.forEach((id, i) => {
    const before = nodes[(i + nodes.length - 1) % nodes.length]!;
    const after = nodes[(i + 1) % nodes.length]!;
    const [nx, nz] = node(id);
    const unit = (from: Point, to: Point): Point => {
      const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
      return [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
    };
    const u = unit(node(before), [nx, nz]);
    const v = unit([nx, nz], node(after));
    const [inOff, outOff] = [offsetOf(before, id), offsetOf(id, after)];
    // Right of a heading (tx, tz) is (-tz, tx).
    const beside = (along: number, t: Point, off: number): Point => [nx + t[0] * along - t[1] * off, nz + t[1] * along + t[0] * off];
    const round = QUARTER_ROUNDABOUTS.find((r) => r.id === id);
    if (round) {
      const r = round.lane;
      const angle = Math.atan2(-u[1], -u[0]) - Math.asin(inOff / r);
      const exit = Math.atan2(v[1], v[0]) + Math.asin(outOff / r);
      // Round with the angle falling: north of the centre after east.
      const sweep = (((angle - exit) % TURN) + TURN) % TURN;
      points.push(beside(-(r + 6), u, inOff));
      const first = points.length;
      const steps = Math.max(1, Math.ceil((sweep * r) / ARC_STEP));
      for (let k = 0; k <= steps; k++) {
        const a = angle - (sweep * k) / steps;
        points.push([nx + r * Math.cos(a), nz + r * Math.sin(a)]);
      }
      passages.push({ round: id, arm: before, angle, sweep, first, last: points.length - 1 });
      points.push(beside(r + 6, v, outOff));
      return;
    }
    const turn = u[0] * v[1] - u[1] * v[0];
    if (Math.abs(turn) < 0.5) {
      if (inOff !== outOff) points.push(beside(-8, u, inOff), beside(8, u, outOff));
      return;
    }
    const corner: Point = [nx - u[1] * inOff - v[1] * outOff, nz + u[0] * inOff + v[0] * outOff];
    const from: Point = [corner[0] - u[0] * CORNER, corner[1] - u[1] * CORNER];
    const to: Point = [corner[0] + v[0] * CORNER, corner[1] + v[1] * CORNER];
    for (let k = 0; k <= 4; k++) {
      const t = k / 4;
      points.push([
        (1 - t) ** 2 * from[0] + 2 * (1 - t) * t * corner[0] + t ** 2 * to[0],
        (1 - t) ** 2 * from[1] + 2 * (1 - t) * t * corner[1] + t ** 2 * to[1],
      ]);
    }
  });
  return { points, passages };
}

function build(): TrafficLane[] {
  const traced = LOOPS.map((loop) => {
    const { points, passages } = trace(loop.nodes);
    const starts = [0];
    for (let i = 0; i < points.length; i++) {
      const next = points[(i + 1) % points.length]!;
      starts.push(starts[i]! + Math.hypot(next[0] - points[i]![0], next[1] - points[i]![1]));
    }
    const lanes = (Object.entries(loop.speeds) as [TrafficKind, number][]).map(([kind, speed]): TrafficLane => ({ id: `${loop.id}-${kind}`, kind, speed, closed: true, points, yields: [] }));
    return { lanes, passages, starts, length: starts[points.length]! };
  });
  for (const own of traced) {
    for (const entry of own.passages) {
      const at = (((own.starts[entry.first]! - LINE) % own.length) + own.length) % own.length;
      for (const other of traced) {
        for (const passing of other.passages) {
          if (passing.round !== entry.round || passing.arm === entry.arm) continue;
          // How far round its way the other is where this one joins.
          const reach = (((passing.angle - entry.angle) % TURN) + TURN) % TURN;
          if (reach <= 0.01 || reach >= passing.sweep - 0.01) continue;
          const join = other.starts[passing.first]!;
          const s = join + (reach / passing.sweep) * (other.starts[passing.last]! - join);
          const to = other.lanes.map((lane) => lane.id);
          for (const lane of own.lanes) lane.yields.push({ at, to, from: Math.max(join, s - WATCH_BEFORE), until: s + WATCH_AFTER });
        }
      }
    }
  }
  return traced.flatMap((loop) => loop.lanes);
}

export const QUARTER_LANES: readonly TrafficLane[] = build();
