import { mulberry32 } from '../../ambient';
import type { CharacterId } from '../../characters';
import { INSPECTION_FADE_SECONDS, INSPECTION_SECONDS, INSPECTOR_SPEED, INSPECTOR_STANDOFF, INSPECTOR_TURN_SECONDS, RETURN_CAR_HALF_LENGTH, RETURN_CAR_HALF_WIDTH, RETURN_FREE_HAPPINESS } from './constants';
import { returnBill, splitBill, type ReturnBill, type ReturnShares } from './cost';
import { INSPECTION_LINES, returnResult } from './lines';

export const INSPECTION_STOPS = ['greet', 'tyre-front-left', 'bonnet', 'tyre-front-right', 'fuel', 'boot', 'scratch', 'verdict'] as const;
export type InspectionStop = (typeof INSPECTION_STOPS)[number];
export type InspectorAct = 'walk' | 'talk' | 'tap' | 'write' | 'sigh' | 'crouch' | 'point';

export interface InspectorPose {
  x: number;
  z: number;
  yaw: number;
  act: InspectorAct;
  // The stop he is at, or walking to.
  stop: InspectionStop;
}

// On the car, in its frame: the nose to -z, x to its right, y up from the ground.
export const INSPECTION_POINTS: Readonly<Record<InspectionStop, Readonly<{ x: number; y: number; z: number }>>> = {
  greet: { x: -0.5, y: 1, z: -2.25 },
  'tyre-front-left': { x: -0.88, y: 0.35, z: -1.4 },
  bonnet: { x: 0, y: 1, z: -1.7 },
  'tyre-front-right': { x: 0.88, y: 0.35, z: -1.4 },
  fuel: { x: 0.88, y: 0.95, z: 1.4 },
  boot: { x: 0, y: 1, z: 2.25 },
  scratch: { x: -0.88, y: 0.8, z: 0.4 },
  verdict: { x: -0.88, y: 1.2, z: 0.4 },
};

const SIDE = RETURN_CAR_HALF_WIDTH + INSPECTOR_STANDOFF;
const END = RETURN_CAR_HALF_LENGTH + INSPECTOR_STANDOFF;
type Spot = readonly [x: number, z: number];

// The way to each stop from the one before, round the corners of the car, and what he does there; the verdict takes the s that are left.
const ROUTE: Record<InspectionStop, { way: Spot[]; acts: [InspectorAct, number][] }> = {
  greet: { way: [[-SIDE, -END]], acts: [['talk', 2.5], ['write', 1]] },
  'tyre-front-left': { way: [[-SIDE, -1.4]], acts: [['crouch', 0.6], ['tap', 1], ['talk', 0.8], ['write', 0.6]] },
  bonnet: { way: [[-SIDE, -END], [0, -END]], acts: [['talk', 2.6], ['write', 1.4]] },
  'tyre-front-right': { way: [[SIDE, -END], [SIDE, -1.4]], acts: [['tap', 1], ['sigh', 1.4], ['write', 0.6]] },
  fuel: { way: [[SIDE, 1.4]], acts: [['talk', 2.6], ['write', 1.4]] },
  boot: { way: [[SIDE, END], [0, END]], acts: [['crouch', 1], ['talk', 1.8], ['write', 1.2]] },
  scratch: { way: [[-SIDE, END], [-SIDE, 0.4]], acts: [['point', 1.6], ['talk', 1.9], ['write', 1]] },
  verdict: { way: [[-2.3, 0.4]], acts: [['talk', 4], ['write', Infinity]] },
};

interface Segment {
  from: number;
  to: number;
  start: Spot;
  end: Spot;
  yaw: number;
  act: InspectorAct;
  stop: InspectionStop;
}

// Yaw 0 faces -z and a positive yaw turns left.
const facing = (from: Spot, to: Spot) => Math.atan2(from[0] - to[0], from[1] - to[1]);

const SEGMENTS: readonly Segment[] = (() => {
  const segments: Segment[] = [];
  let at = ROUTE.greet.way[0]!;
  let t = 0;
  for (const stop of INSPECTION_STOPS) {
    for (const next of ROUTE[stop].way) {
      const seconds = Math.hypot(next[0] - at[0], next[1] - at[1]) / INSPECTOR_SPEED;
      if (seconds > 0) segments.push({ from: t, to: (t += seconds), start: at, end: next, yaw: facing(at, next), act: 'walk', stop });
      at = next;
    }
    const point = INSPECTION_POINTS[stop];
    const yaw = facing(at, [point.x, point.z]);
    for (const [act, seconds] of ROUTE[stop].acts) {
      segments.push({ from: t, to: (t = Math.min(INSPECTION_SECONDS, t + seconds)), start: at, end: at, yaw, act, stop });
    }
  }
  return segments;
})();

export function inspectorAt(t: number): InspectorPose {
  const now = Math.min(INSPECTION_SECONDS, Math.max(0, t));
  let index = 0;
  while (index < SEGMENTS.length - 1 && now >= SEGMENTS[index]!.to) index += 1;
  const s = SEGMENTS[index]!;
  const k = s.to > s.from ? (now - s.from) / (s.to - s.from) : 1;
  const before = SEGMENTS[index - 1]?.yaw ?? s.yaw;
  const turn = Math.atan2(Math.sin(s.yaw - before), Math.cos(s.yaw - before));
  const yaw = before + turn * Math.min(1, (now - s.from) / INSPECTOR_TURN_SECONDS);
  return { x: s.start[0] + (s.end[0] - s.start[0]) * k, z: s.start[1] + (s.end[1] - s.start[1]) * k, yaw, act: s.act, stop: s.stop };
}

type Cue = { at: number; stop: InspectionStop; kind: 'arrive' | 'leave' | 'tap' | 'sigh' | 'note' | 'end' };

const CUES: readonly Cue[] = (() => {
  const cues: Cue[] = [];
  for (const stop of INSPECTION_STOPS) {
    const there = SEGMENTS.filter((s) => s.stop === stop && s.act !== 'walk');
    cues.push({ at: there[0]!.from, stop, kind: 'arrive' });
    for (const s of there) {
      if (s.act === 'tap' || s.act === 'sigh') cues.push({ at: s.from, stop, kind: s.act });
      if (s.act === 'write' && stop !== 'verdict') cues.push({ at: s.from, stop, kind: 'note' });
    }
  }
  cues.push({ at: INSPECTION_SECONDS, stop: 'verdict', kind: 'end' });
  return cues.sort((a, b) => a.at - b.at);
})();

export interface Inspection {
  t: number;
  bill: ReturnBill;
  // The line of each stop, drawn from the seed.
  lines: Record<InspectionStop, string>;
  // The first cue not yet gone by.
  next: number;
  // Who was present at the last step.
  present: CharacterId[];
  done: boolean;
}

export type InspectionEffect =
  | { kind: 'line'; text: string }
  | { kind: 'tap' | 'sigh' | 'note'; stop: InspectionStop }
  | { kind: 'bill'; bill: ReturnBill }
  | { kind: 'done'; bill: ReturnBill; shares: ReturnShares; happiness: number };

export interface InspectionView {
  t: number;
  inspector: InspectorPose;
  line: string | null;
  notes: InspectionStop[];
  // The rows of his sheet filled in so far.
  bill: { fuel?: number; condition?: number; scratch?: true; total?: number; shares?: ReturnShares };
  fade: number;
  done: boolean;
}

export function newInspection({ fuel, health, seed }: { fuel: number; health: number; seed: number }): Inspection {
  const bill = returnBill({ fuel, health });
  const rand = mulberry32(seed);
  const pick = (set: readonly string[]) => set[Math.floor(rand() * set.length)]!;
  const lines = {
    greet: pick(INSPECTION_LINES.greet),
    'tyre-front-left': pick(INSPECTION_LINES.tyreFrontLeft),
    bonnet: pick(bill.condition ? INSPECTION_LINES.bonnetCost : INSPECTION_LINES.bonnetFree),
    'tyre-front-right': pick(INSPECTION_LINES.tyreFrontRight),
    fuel: pick(bill.fuel ? INSPECTION_LINES.fuelCost : INSPECTION_LINES.fuelFree),
    boot: pick(bill.condition ? INSPECTION_LINES.bootCost : INSPECTION_LINES.bootFree),
    scratch: pick(INSPECTION_LINES.scratch),
    verdict: pick(INSPECTION_LINES[returnResult(bill)]),
  };
  return { t: 0, bill, lines, next: 0, present: [], done: false };
}

const sticks = (bill: ReturnBill, stop: InspectionStop): boolean =>
  stop === 'scratch' || (stop === 'fuel' && bill.fuel > 0) || ((stop === 'bonnet' || stop === 'boot') && bill.condition > 0);

export function stepInspection(inspection: Inspection, dt: number, present: readonly CharacterId[]): InspectionEffect[] {
  const effects: InspectionEffect[] = [];
  if (inspection.done || !(dt >= 0) || !Number.isFinite(dt)) return effects;
  inspection.present = [...present];
  const t = inspection.t + dt;
  // Sums of small steps fall a hair short of a whole time.
  inspection.t = t >= INSPECTION_SECONDS - 1e-6 ? INSPECTION_SECONDS : t;
  const { bill } = inspection;
  for (let cue = CUES[inspection.next]; cue && cue.at <= inspection.t + 1e-6; cue = CUES[++inspection.next]) {
    const { kind, stop } = cue;
    if (kind === 'arrive') {
      effects.push({ kind: 'line', text: inspection.lines[stop] });
      if (stop === 'verdict') effects.push({ kind: 'bill', bill: { ...bill } });
    } else if (kind === 'end') {
      inspection.done = true;
      effects.push({ kind: 'done', bill: { ...bill }, shares: splitBill(bill.total, present), happiness: bill.free ? RETURN_FREE_HAPPINESS : 0 });
    } else if (kind === 'tap' || kind === 'sigh' || (kind === 'note' && sticks(bill, stop))) effects.push({ kind, stop });
  }
  return effects;
}

export function inspectionView(inspection: Inspection): InspectionView {
  const { t, bill, done } = inspection;
  const passed = CUES.slice(0, inspection.next);
  const reached = (stop: InspectionStop) => passed.some((cue) => cue.kind === 'arrive' && cue.stop === stop);
  const inspector = inspectorAt(t);
  return {
    t,
    inspector,
    line: inspector.act === 'walk' ? null : inspection.lines[inspector.stop],
    notes: passed.filter((cue) => cue.kind === 'note' && sticks(bill, cue.stop)).map((cue) => cue.stop),
    bill: {
      ...(reached('fuel') ? { fuel: bill.fuel } : {}),
      ...(reached('boot') ? { condition: bill.condition } : {}),
      ...(reached('scratch') ? { scratch: true as const } : {}),
      ...(reached('verdict') ? { total: bill.total, shares: splitBill(bill.total, inspection.present) } : {}),
    },
    fade: Math.min(1, Math.max(0, (t - (INSPECTION_SECONDS - INSPECTION_FADE_SECONDS)) / INSPECTION_FADE_SECONDS)),
    done,
  };
}
