import { newInspection, inspectionView, stepInspection, type CarReturnSideView, type InspectionEffect } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { WAITING } from '../render/carReturn/returnPeople';
import { blendReturn, createReturnSounds, returnControls, returnFigures } from './carReturnModel';

const view = (t: number): CarReturnSideView => {
  const inspection = newInspection({ fuel: 0.4, health: 0.5, seed: 1 });
  stepInspection(inspection, t, ['huu', 'luiz']);
  return { kind: 'carReturn', inspection: inspectionView(inspection), friends: [{ id: 'huu', place: 2 }, { id: 'luiz', place: 0 }] };
};

describe('the car return', () => {
  it('moves the man and the dark between two views', () => {
    const [a, b] = [view(3.6), view(4)];
    const mid = blendReturn(a, b, 0.5).inspection;
    expect(mid.inspector.x).toBeCloseTo((a.inspection.inspector.x + b.inspection.inspector.x) / 2, 5);
    expect(mid.inspector.z).toBeCloseTo((a.inspection.inspector.z + b.inspection.inspector.z) / 2, 5);
    expect(mid.line).toBe(b.inspection.line);
    expect(blendReturn(view(42), view(44), 0.5).inspection.fade).toBeCloseTo((view(42).inspection.fade + view(44).inspection.fade) / 2, 5);
  });

  it('turns the shorter way round', () => {
    const [a, b] = [view(1), view(1)];
    a.inspection.inspector.yaw = 3.1;
    b.inspection.inspector.yaw = -3.1;
    expect(Math.abs(blendReturn(a, b, 0.5).inspection.inspector.yaw)).toBeCloseTo(Math.PI, 5);
  });

  it('stands each friend on the place given, turned to the man', () => {
    const now = view(10);
    const figures = returnFigures(now, 0);
    expect(figures.map((f) => [f.id, f.x, f.z])).toEqual([['huu', ...WAITING[2]!], ['luiz', ...WAITING[0]!]]);
    const him = now.inspection.inspector;
    expect(Math.abs(figures[1]!.yaw - Math.atan2(figures[1]!.x - him.x, figures[1]!.z - him.z))).toBeLessThan(0.13);
  });

  it('has no buttons but Luiz’s for moaning', () => {
    expect(returnControls('huu')).toEqual({ jump: false, crouch: false, use: null, moan: false });
    expect(returnControls('luiz')).toEqual({ jump: false, crouch: false, use: null, moan: true });
  });

  it('is heard: taps, sighs, notes, and the bill', () => {
    const sounds = createReturnSounds();
    const bill = { fuel: 10, condition: 0, total: 10, free: false };
    const effects: InspectionEffect[] = [{ kind: 'tap', stop: 'fuel' }, { kind: 'sigh', stop: 'fuel' }, { kind: 'note', stop: 'fuel' }, { kind: 'bill', bill }];
    expect(sounds(effects, 1)).toEqual(['impact', 'whoosh', 'click', 'purchase']);
    expect(sounds([{ kind: 'bill', bill: { fuel: 0, condition: 0, total: 0, free: true } }], 2)).toEqual(['fanfare']);
  });

  it('plays at most one of each kind in 0.15 s', () => {
    const sounds = createReturnSounds();
    expect(sounds([{ kind: 'sigh', stop: 'fuel' }, { kind: 'sigh', stop: 'fuel' }], 1)).toEqual(['whoosh']);
    expect(sounds([{ kind: 'sigh', stop: 'fuel' }], 1.1)).toEqual([]);
    expect(sounds([{ kind: 'sigh', stop: 'fuel' }], 1.16)).toEqual(['whoosh']);
  });
});
