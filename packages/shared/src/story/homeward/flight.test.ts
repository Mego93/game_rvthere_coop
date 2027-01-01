import { describe, expect, it } from 'vitest';
import { CHARACTER_IDS, type CharacterId } from '../../characters';
import { COFFEE_LINES, flightBeat, flightView, newFlight, stepFlight, type Flight } from './flight';
import type { FlightEffect, WeekMoment } from './types';

const DT = 1 / 30;
const all = [...CHARACTER_IDS];
const golf: WeekMoment = { day: 'sunday', kind: 'golfBest', friends: ['huu'], numbers: { points: 3 } };

// Plays to the end; `presses` says who hits which beat.
function play(present: CharacterId[], presses: (beat: number, id: CharacterId) => boolean = () => false, flight: Flight = newFlight({ seed: 7, moments: [golf], present })) {
  const effects: FlightEffect[] = [];
  const sent = new Set<number>();
  let time = 0;
  while (!flightView(flight).done && time < 200) {
    effects.push(...stepFlight(flight, DT, present));
    time += DT;
    const beat = flightView(flight).beat;
    if (beat && beat.in < DT && !sent.has(beat.index)) {
      sent.add(beat.index);
      for (const id of present) if (presses(beat.index, id)) flightBeat(flight, id, { beat: beat.index, off: 0 });
    }
  }
  return { flight, effects, time, of: <K extends FlightEffect['kind']>(kind: K) => effects.filter((e): e is Extract<FlightEffect, { kind: K }> => e.kind === kind) };
}
const to = (flight: Flight, seconds: number, present: CharacterId[] = all) => stepFlight(flight, seconds, present);

describe('the flight', () => {
  it('runs turbulence, look back and landing in 150 s, done once, even with nobody', () => {
    for (const present of [all, ['huu'] as CharacterId[], ['luiz'] as CharacterId[], [] as CharacterId[]]) {
      const run = play(present);
      expect(run.of('part').map((e) => e.part)).toEqual(['turbulence', 'lookback', 'landing']);
      expect(run.of('done')).toHaveLength(1);
      expect(run.time).toBeCloseTo(150, 0);
      expect(stepFlight(run.flight, 100, present)).toEqual([]);
    }
    expect(play([]).of('missed')).toEqual([]);
  });

  it('takes one press a beat from a present friend, near that beat, only in turbulence', () => {
    const flight = newFlight({ seed: 1, moments: [], present: ['huu'] });
    expect(flightBeat(flight, 'huu', { beat: 0, off: 0 })).toBe(false);
    to(flight, 3, ['huu']);
    expect(flightBeat(flight, 'luiz', { beat: 0, off: 0 })).toBe(false);
    expect(flightBeat(flight, 'huu', { beat: 0, off: 0.5 })).toBe(false);
    expect(flightBeat(flight, 'huu', { beat: 0.5, off: 0 })).toBe(false);
    expect(flightBeat(flight, 'huu', { beat: 5, off: 0 })).toBe(false);
    expect(flightBeat(flight, 'huu', { beat: -1, off: 0 })).toBe(false);
    expect(flightBeat(flight, 'huu', { beat: 0, off: 0.1 })).toBe(true);
    expect(flightBeat(flight, 'huu', { beat: 0, off: 0 })).toBe(false);
    to(flight, 45, ['huu']);
    expect(flightView(flight).part).toBe('lookback');
    expect(flightBeat(flight, 'huu', { beat: 39, off: 0 })).toBe(false);
  });

  it('throws more things the more beats are missed, never fewer than before', () => {
    const none = play(all);
    expect(none.of('missed')).toHaveLength(40);
    expect(none.of('missed')[0]).toEqual({ kind: 'missed', beat: 0, thing: 'water', share: 1 });
    const flight = newFlight({ seed: 1, moments: [], present: all });
    let last = 0;
    for (let i = 0; i < 45 / DT - 2; i++) {
      stepFlight(flight, DT, all);
      expect(flightView(flight).flying).toBeGreaterThanOrEqual(last);
      last = flightView(flight).flying;
    }
    expect(last).toBe(12);
    const half = newFlight({ seed: 1, moments: [], present: ['huu', 'luiz'] });
    to(half, 3, ['huu', 'luiz']);
    flightBeat(half, 'huu', { beat: 0, off: 0 });
    for (let beat = 1; beat < 6; beat++) {
      to(half, 1, ['huu', 'luiz']);
      flightBeat(half, 'huu', { beat, off: 0 });
    }
    expect(flightView(half).flying).toBe(Math.floor(5 * 0.5 * 0.4));
    expect(play(all, () => true).of('missed')).toEqual([]);
  });

  it('lets a thing slip below half and brings it back at its next good beat', () => {
    const run = play(all, (beat, id) => beat !== 1 && all.indexOf(id) < 3);
    expect(run.of('slipped')).toEqual([{ kind: 'slipped', thing: 'blanket' }]);
    expect(run.of('caught')).toEqual([{ kind: 'caught', thing: 'blanket' }]);
    expect(run.effects.findIndex((e) => e.kind === 'slipped')).toBeLessThan(run.effects.findIndex((e) => e.kind === 'caught'));
    const two = play(all, (_, id) => all.indexOf(id) < 2);
    expect(two.of('slipped').map((e) => e.thing)).toEqual(['water', 'blanket', 'bag']);
  });

  it('counts only who is there when a beat is settled', () => {
    const flight = newFlight({ seed: 1, moments: [], present: all });
    to(flight, 3);
    flightBeat(flight, 'huu', { beat: 0, off: 0 });
    const effects = to(flight, 1.01, ['huu']);
    expect(effects.filter((e) => e.kind === 'missed' || e.kind === 'slipped')).toEqual([]);
  });

  it('shows the week in equal shares of 75 s while Luiz sleeps', () => {
    const moments = Array.from({ length: 10 }, (_, n): WeekMoment => ({ ...golf, numbers: { points: n + 1 } }));
    for (const [list, n] of [[[golf], 6], [moments, 10]] as const) {
      const flight = newFlight({ seed: 1, moments: list, present: all });
      expect(flightView(flight).pictures).toEqual([]);
      to(flight, 45);
      expect(flightView(flight)).toMatchObject({ part: 'lookback', picture: 0, luiz: 'ill' });
      expect(flightView(flight).pictures).toHaveLength(n);
      to(flight, 2);
      expect(flightView(flight).luiz).toBe('asleep');
      to(flight, 75 / n - 2 + 75 / n / 2);
      expect(flightView(flight).picture).toBe(1);
      expect(flightView(flight).through).toBeCloseTo(0.5);
    }
    expect(play(all).of('picture').map((e) => e.index)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(play(all).of('asleep')).toHaveLength(1);
  });

  it('wakes, complains and lands, each told once', () => {
    const flight = newFlight({ seed: 3, moments: [], present: all });
    to(flight, 120);
    expect(flightView(flight)).toMatchObject({ part: 'landing', luiz: 'asleep', landed: false, picture: null, beat: null });
    expect(to(flight, 4.9)).toEqual([]);
    expect(to(flight, 0.1)).toEqual([{ kind: 'woke' }]);
    const coffee = to(flight, 6);
    expect(coffee).toHaveLength(1);
    expect(coffee[0]).toMatchObject({ kind: 'coffee' });
    expect(COFFEE_LINES).toContain((coffee[0] as { line: string }).line);
    expect(to(flight, 9)).toEqual([{ kind: 'touchdown' }]);
    expect(flightView(flight)).toMatchObject({ luiz: 'cured', landed: true, done: false });
    expect(to(flight, 10)).toEqual([{ kind: 'done' }]);
    expect(flightView(flight)).toMatchObject({ done: true, landed: true, left: 0 });
  });

  it('passes every event in order in one large step, and nothing in a step of 0', () => {
    const big = newFlight({ seed: 7, moments: [golf], present: all });
    const before = JSON.stringify(big);
    expect(stepFlight(big, 0, ['huu'])).toEqual([]);
    expect(JSON.stringify(big)).toBe(before);
    expect(stepFlight(big, 1000, all)).toEqual(play(all).effects);
  });

  it('is plain JSON and the same for the same seed', () => {
    const flight = newFlight({ seed: 9, moments: [golf, null], present: all });
    to(flight, 60);
    const copy = JSON.parse(JSON.stringify(flight)) as Flight;
    expect(copy).toEqual(flight);
    expect(to(copy, 100)).toEqual(to(flight, 100));
  });

  it('counts the beat ahead', () => {
    const flight = newFlight({ seed: 1, moments: [], present: all });
    expect(flightView(flight).beat).toEqual({ index: 0, thing: 'water', in: 3 });
    to(flight, 4.5);
    expect(flightView(flight).beat).toEqual({ index: 2, thing: 'bag', in: 0.5 });
    to(flight, 38);
    expect(flightView(flight).beat).toBeNull();
  });
});
