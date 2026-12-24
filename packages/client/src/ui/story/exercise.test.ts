import { describe, expect, it } from 'vitest';
import { GYM_PLACES, createRepTracker, exercisePose, gymPlaceAt } from './exercise';

const spots = [
  { id: 'gym-0', kind: 'gym' as const, pos: { x: 22.5, y: 0.05, z: 13.35 }, radius: 0.8 },
  { id: 'pool', kind: 'pool' as const, pos: { x: 17, y: -1, z: 3 }, radius: 3 },
];

describe('gymPlaceAt', () => {
  it('is the exercise place the feet stand in', () => {
    expect(gymPlaceAt(spots, { x: 22.9, y: 0.05, z: 13.35 })).toBe('gym-0');
    expect(gymPlaceAt(spots, { x: 24, y: 0.05, z: 13.35 })).toBeNull();
    expect(gymPlaceAt(spots, { x: 17, y: -1, z: 3 })).toBeNull();
  });
});

describe('createRepTracker', () => {
  it('knows how long ago each friend made a rep', () => {
    const reps = createRepTracker();
    reps.update({ huu: 4 }, 10);
    // What was already there when the page first looked is not a fresh rep.
    expect(reps.since('huu', 10)).toBeNull();
    reps.update({ huu: 5, luiz: 1 }, 11);
    expect(reps.since('huu', 11.5)).toBeCloseTo(0.5, 9);
    expect(reps.since('luiz', 11.5)).toBeCloseTo(0.5, 9);
    reps.update({ huu: 5, luiz: 1 }, 12);
    expect(reps.since('huu', 12)).toBeCloseTo(1, 9);
    expect(reps.since('huu', 20)).toBeNull();
  });
});

describe('exercisePose', () => {
  it('gives each of the six places an exercise', () => {
    expect(Object.keys(GYM_PLACES)).toEqual(['gym-0', 'gym-1', 'gym-2', 'gym-3', 'gym-4', 'gym-5']);
    expect([...new Set(Object.values(GYM_PLACES).map((p) => p.kind))].sort()).toEqual(['bench', 'mat', 'run', 'squat']);
  });

  it('moves through one rep and comes back', () => {
    for (const kind of ['bench', 'mat', 'squat'] as const) {
      const start = exercisePose(kind, 0);
      const middle = exercisePose(kind, 0.55);
      const end = exercisePose(kind, 1.3);
      expect(middle, kind).not.toEqual(start);
      expect(end, kind).toEqual(start);
    }
  });

  it('runs on the treadmill, squats at the rack and lies on the bench and the mat', () => {
    expect(exercisePose('run', 0.5).base).toBe('jog');
    expect(exercisePose('squat', 0.55).base).toBe('crouchIdle');
    expect(exercisePose('squat', 0).base).toBe('idle');
    expect(exercisePose('bench', 0).lie).toBe(true);
    expect(exercisePose('mat', 0).lie).toBe(true);
    expect(exercisePose('mat', 0.55).spine).toBeLessThan(-0.5);
  });
});
