import { describe, expect, it } from 'vitest';
import { CHARACTER_IDS, type CharacterId } from '../../characters';
import { inspectionView, inspectorAt, INSPECTION_POINTS, newInspection, stepInspection, INSPECTION_STOPS, type InspectionEffect, type InspectionStop } from './inspection';
import { INSPECTION_LINES, returnResult, type ReturnResult } from './lines';
import { returnBill } from './cost';

const ALL = CHARACTER_IDS;
const run = (fuel: number, health: number, dt = 0.1, present: readonly CharacterId[] = ALL, seed = 1) => {
  const inspection = newInspection({ fuel, health, seed });
  const effects: InspectionEffect[] = [];
  let seconds = 0;
  while (!inspectionView(inspection).done) {
    effects.push(...stepInspection(inspection, dt, present));
    seconds += dt;
    expect(seconds).toBeLessThanOrEqual(100);
  }
  return { inspection, effects, seconds };
};
const of = <K extends InspectionEffect['kind']>(effects: InspectionEffect[], kind: K) => effects.filter((e): e is InspectionEffect & { kind: K } => e.kind === kind);
const clearance = (x: number, z: number) => Math.hypot(Math.max(0, Math.abs(x) - 0.88), Math.max(0, Math.abs(z) - 2.25));

const CASES: { result: ReturnResult; fuel: number; health: number; notes: InspectionStop[] }[] = [
  { result: 'perfect', fuel: 1, health: 1, notes: ['scratch'] },
  { result: 'fuel', fuel: 0.2, health: 1, notes: ['fuel', 'scratch'] },
  { result: 'dents', fuel: 1, health: 0.4, notes: ['bonnet', 'boot', 'scratch'] },
  { result: 'both', fuel: 0.4, health: 0.5, notes: ['bonnet', 'fuel', 'boot', 'scratch'] },
  { result: 'wreck', fuel: 0, health: 0.2, notes: ['bonnet', 'fuel', 'boot', 'scratch'] },
];

describe('inspection', () => {
  it('lasts 45 s whatever the step', () => {
    for (const dt of [1 / 60, 0.1, 0.7, 3]) expect(run(0.5, 0.5, dt).seconds).toBeGreaterThanOrEqual(45 - 1e-6);
    for (const dt of [1 / 60, 0.1, 0.7, 3]) expect(run(0.5, 0.5, dt).seconds).toBeLessThan(45 + dt);
    expect(run(0.5, 0.5, 100).effects).toEqual(run(0.5, 0.5, 1 / 60).effects);
  });

  it('is not stopped for good by a step that is no time', () => {
    const inspection = newInspection({ fuel: 1, health: 1, seed: 1 });
    for (const dt of [Number.NaN, -1, Infinity]) expect(stepInspection(inspection, dt, [])).toEqual([]);
    expect(inspection.t).toBe(0);
  });

  it('walks without jumping, never nearer than 0.45 m to the car', () => {
    const dt = 1 / 60;
    let last = inspectorAt(0);
    for (let t = dt; t <= 45; t += dt) {
      const now = inspectorAt(t);
      expect(Math.hypot(now.x - last.x, now.z - last.z)).toBeLessThanOrEqual(1.5 * dt + 1e-6);
      expect(Math.abs(Math.atan2(Math.sin(now.yaw - last.yaw), Math.cos(now.yaw - last.yaw)))).toBeLessThan(0.4);
      expect(clearance(now.x, now.z)).toBeGreaterThanOrEqual(0.45);
      last = now;
    }
  });

  it('visits the stops in order and faces what he looks at once he has turned', () => {
    const seen: InspectionStop[] = [];
    for (let t = 0; t <= 45; t += 0.05) {
      const now = inspectorAt(t);
      if (seen.at(-1) !== now.stop) seen.push(now.stop);
      if (now.act === 'walk' || now.act !== inspectorAt(Math.max(0, t - 0.3)).act) continue;
      const point = INSPECTION_POINTS[now.stop];
      const ahead = { x: -Math.sin(now.yaw), z: -Math.cos(now.yaw) };
      const to = { x: point.x - now.x, z: point.z - now.z };
      expect((ahead.x * to.x + ahead.z * to.z) / Math.hypot(to.x, to.z)).toBeGreaterThan(0.99);
    }
    expect(seen).toEqual([...INSPECTION_STOPS]);
  });

  it('keeps the points on the car', () => {
    for (const stop of INSPECTION_STOPS) {
      const { x, y, z } = INSPECTION_POINTS[stop];
      expect(Math.abs(x)).toBeLessThanOrEqual(0.88);
      expect(Math.abs(z)).toBeLessThanOrEqual(2.25);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThanOrEqual(1.6);
    }
  });

  it('gives the verdict at least 6 s, fading over the last 3', () => {
    let arrived = 0;
    while (!(inspectorAt(arrived).stop === 'verdict' && inspectorAt(arrived).act !== 'walk')) arrived += 0.05;
    expect(arrived).toBeLessThanOrEqual(39);
    const inspection = newInspection({ fuel: 1, health: 1, seed: 1 });
    stepInspection(inspection, 42, ALL);
    expect(inspectionView(inspection).fade).toBeCloseTo(0);
    stepInspection(inspection, 1.5, ALL);
    expect(inspectionView(inspection).fade).toBeCloseTo(0.5);
    stepInspection(inspection, 10, ALL);
    expect(inspectionView(inspection)).toMatchObject({ t: 45, fade: 1, done: true });
    expect(stepInspection(inspection, 1, ALL)).toEqual([]);
  });

  it('sends one bill and one done', () => {
    const { effects } = run(0.2, 0.3, 1 / 60);
    const bill = returnBill({ fuel: 0.2, health: 0.3 });
    expect(of(effects, 'bill')).toEqual([{ kind: 'bill', bill }]);
    expect(of(effects, 'done')).toHaveLength(1);
    expect(effects.at(-1)!.kind).toBe('done');
    expect(of(effects, 'tap').map((e) => e.stop)).toEqual(['tyre-front-left', 'tyre-front-right']);
    expect(of(effects, 'sigh').length).toBeGreaterThan(0);
  });

  it.each(CASES)('sticks the notes and says the lines of a $result result', ({ result, fuel, health, notes }) => {
    const bill = returnBill({ fuel, health });
    expect(returnResult(bill)).toBe(result);
    for (let seed = 0; seed < 20; seed += 1) {
      const { inspection, effects } = run(fuel, health, 0.25, ALL, seed);
      expect(of(effects, 'note').map((e) => e.stop)).toEqual(notes);
      expect(inspectionView(inspection).notes).toEqual(notes);
      const said = of(effects, 'line').map((e) => e.text);
      const sets = [
        INSPECTION_LINES.greet, INSPECTION_LINES.tyreFrontLeft, bill.condition ? INSPECTION_LINES.bonnetCost : INSPECTION_LINES.bonnetFree,
        INSPECTION_LINES.tyreFrontRight, bill.fuel ? INSPECTION_LINES.fuelCost : INSPECTION_LINES.fuelFree,
        bill.condition ? INSPECTION_LINES.bootCost : INSPECTION_LINES.bootFree, INSPECTION_LINES.scratch, INSPECTION_LINES[result],
      ];
      expect(said).toHaveLength(sets.length);
      said.forEach((text, i) => expect(sets[i]).toContain(text));
    }
  });

  it('picks the line by the seed', () => {
    const greetings = new Set(Array.from({ length: 40 }, (_, seed) => of(run(1, 1, 1, ALL, seed).effects, 'line')[0]!.text));
    expect(greetings.size).toBe(INSPECTION_LINES.greet.length);
  });

  it('shows the line being said and fills the sheet as he goes', () => {
    const inspection = newInspection({ fuel: 0, health: 0.4, seed: 3 });
    const filled: string[][] = [];
    for (let i = 0; i < 450; i += 1) {
      stepInspection(inspection, 0.1, ['sounile', 'huu']);
      const view = inspectionView(inspection);
      expect(view.line === null).toBe(view.inspector.act === 'walk');
      const keys = Object.keys(view.bill);
      if (keys.length !== (filled.at(-1)?.length ?? 0)) filled.push(keys);
    }
    expect(filled).toEqual([['fuel'], ['fuel', 'condition'], ['fuel', 'condition', 'scratch'], ['fuel', 'condition', 'scratch', 'total', 'shares']]);
    expect(inspectionView(inspection).bill).toEqual({ fuel: 400, condition: 300, scratch: true, total: 700, shares: { sounile: 350, huu: 350 } });
  });

  it('needs nobody', () => {
    const { effects, seconds } = run(0, 0, 0.5, []);
    expect(seconds).toBeCloseTo(45);
    expect(of(effects, 'done')).toEqual([{ kind: 'done', bill: returnBill({ fuel: 0, health: 0 }), shares: {}, happiness: 0 }]);
    expect(of(run(1, 1, 0.5, []).effects, 'done')[0]).toMatchObject({ happiness: 5 });
  });

  it('charges only those present at the end', () => {
    const inspection = newInspection({ fuel: 0, health: 1, seed: 1 });
    stepInspection(inspection, 40, ['sounile', 'huu']);
    expect(of(stepInspection(inspection, 10, ['huu']), 'done')[0]!.shares).toEqual({ huu: 400 });
  });

  it('is plain data, and so is its view', () => {
    const inspection = newInspection({ fuel: 0.1, health: 0.1, seed: 9 });
    stepInspection(inspection, 20, ALL);
    const copy = JSON.parse(JSON.stringify(inspection)) as typeof inspection;
    expect(copy).toEqual(inspection);
    expect(stepInspection(copy, 30, ALL)).toEqual(stepInspection(inspection, 30, ALL));
    const view = inspectionView(inspection);
    expect(JSON.parse(JSON.stringify(view))).toStrictEqual(view);
  });
});
