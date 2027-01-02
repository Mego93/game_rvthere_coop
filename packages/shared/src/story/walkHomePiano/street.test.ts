import { describe, expect, test } from 'vitest';
import { CHARACTER_IDS, type CharacterId } from '../../characters';
import { DOOR_AHEAD, LATE_PACE, PACE, PIANO_X } from './constants';
import { closeMetro, enterStreet, hearsHuu, leaveStreet, newWalkHome, pianist, stepWalkHome, walkView, type WalkHomeState, type StreetInput, type WalkEffect } from './street';

const STILL: StreetInput = { move: 0, use: false, played: false };
const go = (move: number): StreetInput => ({ move, use: false, played: false });
const USE: StreetInput = { move: 0, use: true, played: false };

function run(w: WalkHomeState, seconds: number, input: Partial<Record<CharacterId, StreetInput>> = {}, dt = 1 / 60): WalkEffect[] {
  const out: WalkEffect[] = [];
  for (let n = Math.round(seconds / dt); n > 0; n--) out.push(...stepWalkHome(w, dt, input));
  return out;
}
const street = (...ids: CharacterId[]): WalkHomeState => {
  const w = newWalkHome();
  for (const id of ids) enterStreet(w, id);
  return w;
};
const view = (w: WalkHomeState, id: CharacterId) => walkView(w, id)!;
// Huu walked to the piano and sat down.
function seatedHuu(...others: CharacterId[]): WalkHomeState {
  const w = street('huu', ...others);
  run(w, 10, { huu: go(1) }, 0.5);
  stepWalkHome(w, 1 / 60, { huu: USE });
  return w;
}

describe('walking', () => {
  test('1: 1.4 m/s times move, clamped, never below 0, facing kept', () => {
    const w = street('luiz');
    run(w, 2, { luiz: go(5) });
    expect(view(w, 'luiz').x).toBeCloseTo(2 * PACE, 6);
    run(w, 1, { luiz: go(Number.NaN) });
    expect(view(w, 'luiz')).toMatchObject({ speed: 0, facing: 1 });
    run(w, 10, { luiz: go(-0.5) });
    expect(view(w, 'luiz')).toMatchObject({ x: 0, speed: 0, facing: -1 });
  });

  test('2: walks on alone after 20 s until there is input again', () => {
    const w = street('luiz');
    run(w, 19.9);
    expect(view(w, 'luiz')).toMatchObject({ x: 0, auto: false });
    run(w, 1.1);
    expect(view(w, 'luiz').auto).toBe(true);
    expect(view(w, 'luiz').x).toBeCloseTo(PACE, 1);
    stepWalkHome(w, 1 / 60, { luiz: USE });
    expect(view(w, 'luiz')).toMatchObject({ auto: false, speed: 0 });
    run(w, 19, { luiz: USE });
    expect(view(w, 'luiz').auto).toBe(false);
    run(w, 2, { luiz: USE });
    expect(view(w, 'luiz').auto).toBe(true);
  });

  test('2: gets up at once when he walks on alone', () => {
    const w = seatedHuu();
    const fx = run(w, 20.5);
    expect(fx).toContainEqual({ kind: 'rise', id: 'huu' });
    expect(view(w, 'huu')).toMatchObject({ seated: false, auto: true });
  });
});

describe('the end of the street', () => {
  test('3: 45 s, 90 s for Huu alone, and only the first call counts', () => {
    const w = street('luiz', 'huu');
    expect(view(w, 'luiz').left).toBeNull();
    closeMetro(w);
    run(w, 5);
    closeMetro(w);
    expect(view(w, 'luiz').left).toBeCloseTo(40, 6);
    const alone = street('huu');
    closeMetro(alone);
    expect(view(alone, 'huu').left).toBe(90);
    const other = street('luiz');
    closeMetro(other);
    expect(view(other, 'luiz').left).toBe(45);
  });

  test('4: the lamp gives a door ahead, no way back, and all are at it at 0', () => {
    const w = street('luiz', 'rafael');
    closeMetro(w);
    const early = run(w, 33, { luiz: go(1), rafael: go(1) }, 0.5);
    expect(early).toEqual([{ kind: 'lamp' }]);
    expect(view(w, 'luiz').doorX).toBeCloseTo(33 * PACE + DOOR_AHEAD, 6);
    const x = view(w, 'rafael').x;
    run(w, 6, { luiz: go(-1), rafael: go(1) });
    expect(view(w, 'luiz').x).toBeGreaterThan(x);
    expect(view(w, 'luiz').facing).toBe(1);
    const fx = run(w, 6.5, { luiz: go(-1), rafael: go(1) });
    expect(fx).toEqual([{ kind: 'door' }]);
    for (const id of ['luiz', 'rafael'] as const) expect(view(w, id).x).toBe(view(w, id).doorX);
  });

  test('4: one very large step gives what small steps give', () => {
    const make = () => {
      const w = seatedHuu('luiz');
      closeMetro(w);
      return w;
    };
    const small = make();
    const big = make();
    const a = run(small, 100, {}, 1 / 60);
    const b = stepWalkHome(big, 100, {});
    expect(b).toEqual(a);
    for (const id of ['huu', 'luiz'] as const) {
      expect(view(big, id).x).toBeCloseTo(view(small, id).x, 6);
      expect(view(big, id).doorX).toBeCloseTo(view(small, id).doorX!, 6);
      expect(view(big, id).stage).toBe(view(small, id).stage);
    }
  });

  test('steps of 1/60 and 0.5 s agree', () => {
    const make = () => {
      const w = street('luiz', 'huu');
      closeMetro(w);
      return w;
    };
    const a = make();
    const b = make();
    const input = { luiz: go(0.4), huu: go(-1) };
    for (const t of [10, 20, 5, 9]) {
      expect(run(b, t, input, 0.5)).toEqual(run(a, t, input, 1 / 60));
      for (const id of ['luiz', 'huu'] as const) expect(view(b, id).x).toBeCloseTo(view(a, id).x, 6);
    }
  });

  test('5: a late friend gets a door he can make, and after the door he is at it', () => {
    const w = street('luiz');
    closeMetro(w);
    run(w, 39, {}, 0.5);
    enterStreet(w, 'nandan');
    expect(view(w, 'nandan').doorX).toBeCloseTo(LATE_PACE * 6, 6);
    run(w, 6);
    expect(view(w, 'nandan').x).toBe(view(w, 'nandan').doorX);
    enterStreet(w, 'sounile');
    expect(view(w, 'sounile').x).toBe(view(w, 'sounile').doorX);
    expect(view(w, 'sounile').speed).toBe(0);
  });

  test('joins at any moment end at a door', () => {
    for (const at of [0, 1, 20, 32.999, 33, 33.001, 40, 44.99, 45, 46, 60, 68, 200]) {
      const w = street('luiz');
      closeMetro(w);
      stepWalkHome(w, at, {});
      enterStreet(w, 'alexander');
      stepWalkHome(w, 100, {});
      const v = view(w, 'alexander');
      expect(v.x).toBe(v.doorX);
      expect(v.stage).toBe('done');
    }
  });

  test('6: leaving keeps the place, never seated, and blocks nothing', () => {
    const w = seatedHuu('luiz');
    leaveStreet(w, 'huu');
    expect(walkView(w, 'huu')).toBeNull();
    expect(walkView(w, 'nandan')).toBeNull();
    expect(pianist(w)).toBe('game');
    run(w, 30, {}, 0.5);
    enterStreet(w, 'huu');
    expect(view(w, 'huu')).toMatchObject({ x: PIANO_X, seated: false, auto: false });
    leaveStreet(w, 'huu');
    closeMetro(w);
    expect(view(w, 'luiz').left).toBe(45);
    const fx = stepWalkHome(w, 100, {});
    expect(fx.filter((e) => e.kind === 'door')).toHaveLength(1);
    enterStreet(w, 'huu');
    expect(view(w, 'huu').x).toBe(view(w, 'huu').doorX);
  });

  test('6: one who comes back near the end does not have to fly', () => {
    const w = street('luiz');
    closeMetro(w);
    run(w, 34, {}, 0.5);
    leaveStreet(w, 'luiz');
    const x = w.friends.luiz!.x;
    run(w, 10.5, {}, 0.5);
    enterStreet(w, 'luiz');
    expect(view(w, 'luiz').x).toBe(x);
    expect(view(w, 'luiz').doorX).toBeCloseTo(x + LATE_PACE * 0.5, 6);
  });

  test('7: the ending runs its stages and says done once', () => {
    const w = street('luiz');
    closeMetro(w);
    stepWalkHome(w, 45, {});
    const seen: string[] = [view(w, 'luiz').stage];
    const fx: WalkEffect[] = [];
    for (let i = 0; i < 60; i++) {
      fx.push(...stepWalkHome(w, 0.5, { luiz: go(1) }));
      const s = view(w, 'luiz').stage;
      if (s !== seen.at(-1)) seen.push(s);
    }
    expect(seen).toEqual(['buzz', 'photo', 'inside', 'light', 'dark', 'words', 'done']);
    expect(fx).toEqual([{ kind: 'done' }]);
  });

  test('4: one who hurries and one who dawdles are at their doors in the same step', () => {
    const w = street('luiz', 'rafael', 'nandan');
    closeMetro(w);
    run(w, 33, {}, 0.5);
    for (let t = 0; t < 11.9; t += 0.1) {
      stepWalkHome(w, 0.1, { luiz: go(1), rafael: { move: 0, use: Math.round(t * 10) % 2 === 0, played: false }, nandan: go(-1) });
      const gaps = (['luiz', 'rafael', 'nandan'] as const).map((id) => view(w, id).doorX! - view(w, id).x);
      if (view(w, 'luiz').left! > 1e-6) for (const gap of gaps) expect(gap).toBeGreaterThan(0);
      expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(1e-6);
    }
  });

  test('six friends who leave the metro 24 s apart all reach their door in the same step', () => {
    let seed = 7;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const w = newWalkHome();
    const reached: Partial<Record<CharacterId, number>> = {};
    const dt = 0.1;
    for (let step = 0; step < 2000; step++) {
      if (step % 240 === 0 && step / 240 < 6) enterStreet(w, CHARACTER_IDS[step / 240]!);
      if (step === 1200) closeMetro(w);
      const inputs: Partial<Record<CharacterId, StreetInput>> = {};
      for (const id of CHARACTER_IDS) inputs[id] = { move: random() * 1.8 - 1, use: random() < 0.1, played: false };
      stepWalkHome(w, dt, inputs);
      for (const id of CHARACTER_IDS) {
        const v = walkView(w, id);
        if (v?.doorX != null && v.doorX - v.x < 1e-6) reached[id] ??= step;
      }
    }
    expect(Object.keys(reached)).toHaveLength(6);
    expect(new Set(Object.values(reached)).size).toBe(1);
    expect(JSON.parse(JSON.stringify(w))).toEqual(w);
  });
});

describe('the piano in the street', () => {
  test('8: only Huu, in reach, sits with use and gets up by moving', () => {
    const w = street('huu', 'luiz');
    run(w, 10, { huu: go(1), luiz: go(1) }, 0.5);
    expect(view(w, 'huu').canSit).toBe(true);
    expect(view(w, 'luiz').canSit).toBe(false);
    stepWalkHome(w, 1 / 60, { luiz: USE });
    expect(view(w, 'luiz').seated).toBe(false);
    expect(stepWalkHome(w, 1 / 60, { huu: USE })).toEqual([{ kind: 'sit', id: 'huu' }]);
    expect(view(w, 'huu')).toMatchObject({ x: PIANO_X, facing: 1, seated: true, canPlay: true, canSit: false });
    run(w, 1, { huu: USE });
    stepWalkHome(w, 1 / 60, {});
    stepWalkHome(w, 1 / 60, { huu: USE });
    expect(view(w, 'huu').seated).toBe(true);
    expect(stepWalkHome(w, 1 / 60, { huu: go(-1) })).toEqual([{ kind: 'rise', id: 'huu' }]);
    expect(view(w, 'huu').seated).toBe(false);
    run(w, 3, { huu: go(1) });
    stepWalkHome(w, 1 / 60, { huu: USE });
    expect(view(w, 'huu').seated).toBe(false);
  });

  test('8: a direction still held when he sits does not get him up', () => {
    const w = street('huu');
    run(w, 10, { huu: go(1) }, 0.5);
    stepWalkHome(w, 1 / 60, { huu: { move: 1, use: true, played: false } });
    run(w, 1, { huu: go(1) });
    expect(view(w, 'huu').seated).toBe(true);
    stepWalkHome(w, 1 / 60, {});
    stepWalkHome(w, 1 / 60, { huu: go(1) });
    expect(view(w, 'huu').seated).toBe(false);
  });

  test('9: at the lamp he stops playing, rises 3 s later and walks home', () => {
    const w = seatedHuu('luiz');
    closeMetro(w);
    run(w, 33, { huu: { ...STILL, played: true }, luiz: go(1) }, 0.5);
    expect(view(w, 'huu')).toMatchObject({ seated: true, canPlay: false, canSit: false });
    expect(run(w, 2.5)).toEqual([]);
    expect(run(w, 1)).toEqual([{ kind: 'rise', id: 'huu' }]);
    stepWalkHome(w, 1 / 60, { huu: USE });
    expect(view(w, 'huu').seated).toBe(false);
    run(w, 9);
    expect(view(w, 'huu').x).toBeCloseTo(PIANO_X + DOOR_AHEAD, 6);
  });

  test('10: Huu plays for 10 s after he sat or last played, and to the end at the lamp', () => {
    const w = street('huu', 'luiz');
    expect(pianist(w)).toBe('game');
    const s = seatedHuu('luiz');
    expect(pianist(s)).toBe('huu');
    run(s, 9.5);
    expect(view(s, 'luiz').pianist).toBe('huu');
    run(s, 1);
    expect(pianist(s)).toBe('game');
    stepWalkHome(s, 1 / 60, { huu: { ...STILL, played: true } });
    expect(pianist(s)).toBe('huu');
    const t = seatedHuu('luiz');
    closeMetro(t);
    for (const seconds of [12, 13]) {
      stepWalkHome(t, seconds, {});
      stepWalkHome(t, 0, { huu: { ...STILL, played: true } });
    }
    stepWalkHome(t, 10.5, {});
    expect(view(t, 'huu')).toMatchObject({ seated: true, pianist: 'huu' });
    stepWalkHome(t, 1, {});
    expect(pianist(t)).toBe('game');
  });

  test('11: every friend in the street but Huu hears him', () => {
    const w = street('huu', 'luiz', 'rafael');
    leaveStreet(w, 'rafael');
    expect(CHARACTER_IDS.filter((id) => hearsHuu(w, id))).toEqual(['luiz']);
  });
});
