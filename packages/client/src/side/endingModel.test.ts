import { NEUTRAL_INPUT, homeFlightView, metroView, newHomeFlight, newMetro, type FlightSideView, type MetroSideView, type StreetSideView } from '@lodgy/shared';
import { describe, expect, test } from 'vitest';
import { blendFlight, blendMetro, blendStreet, carriageFigures, createQuietMenu, cutOff, myStop, offTrain } from './endingModel';

const flight = (): FlightSideView => ({ kind: 'flight', present: ['huu'], flight: homeFlightView(newHomeFlight({ seed: 1, moments: [], present: ['huu'] })) });
const metro = (): MetroSideView => ({
  kind: 'metro', metro: metroView(newMetro({ seed: 1, present: ['huu', 'luiz'] })),
  figures: [{ id: 'huu', x: 1, yaw: 0, moving: true }, { id: 'luiz', x: -1, yaw: 0, moving: false }],
});
const street = (x: number): StreetSideView => ({ kind: 'street', idle: 0, seed: 1, walk: { x, speed: 1, facing: 1, auto: false, seated: false, canSit: false, canPlay: false, left: null, doorX: null, stage: 'street', into: 0, length: 0, pianist: 'game' } });

describe('between two views', () => {
  test('the flight runs smoothly within a part and jumps at its end', () => {
    const a = flight();
    const b = { ...a, flight: { ...a.flight, t: a.flight.t + 1, beat: { ...a.flight.beat!, in: a.flight.beat!.in - 1 } } };
    const half = blendFlight(a, b, 0.5).flight;
    expect(half.t).toBeCloseTo(a.flight.t + 0.5);
    expect(half.beat!.in).toBeCloseTo(a.flight.beat!.in - 0.5);
    const next = { ...b, flight: { ...b.flight, part: 'lookback' as const, t: 0 } };
    expect(blendFlight(a, next, 0.5).flight.t).toBe(0);
  });

  test('friends walk smoothly down the carriage', () => {
    const a = metro();
    const b = { ...a, figures: [{ ...a.figures[0]!, x: 2 }, { id: 'rafael' as const, x: 3, yaw: 0, moving: false }] };
    expect(blendMetro(a, b, 0.5).figures.map((f) => [f.id, f.x])).toEqual([['huu', 1.5], ['rafael', 3]]);
  });

  test('the walk too', () => {
    expect(blendStreet(street(1), street(2), 0.25).walk.x).toBeCloseTo(1.25);
    const at = (into: number) => ({ ...street(1), walk: { ...street(1).walk, stage: 'photo' as const, into, length: 8 } });
    expect(blendStreet(at(1), at(2), 0.5).walk.into).toBeCloseTo(1.5);
    expect(blendStreet(street(1), at(0), 0.5).walk).toEqual(at(0).walk);
    const seated = { ...street(2), walk: { ...street(2).walk, seated: true } };
    expect(blendStreet(street(1), seated, 0.5).walk.x).toBe(2);
  });
});

describe('the carriage', () => {
  test('my stop is while my colour is lit and the doors are open', () => {
    const view = metro().metro;
    expect(myStop({ ...view, phase: 'open', current: 'huu' }, 'huu')).toBe(true);
    expect(myStop({ ...view, phase: 'walking', current: 'huu' }, 'huu')).toBe(false);
    expect(myStop({ ...view, phase: 'open', current: 'luiz' }, 'huu')).toBe(false);
  });

  test('I am cut off once I am neither aboard nor on my way out, or once told', () => {
    const view = metro().metro;
    expect(cutOff(view, 'huu', false)).toBe(false);
    expect(cutOff({ ...view, phase: 'walking', current: 'huu', aboard: ['luiz'] }, 'huu', false)).toBe(false);
    expect(cutOff({ ...view, phase: 'ride', current: null, aboard: ['luiz'] }, 'huu', false)).toBe(true);
    expect(cutOff(view, 'huu', true)).toBe(true);
  });

  test('once cut off only my own figure is left, where it last stood', () => {
    const figures = metro().figures;
    expect(carriageFigures(figures, 'huu', false, null)).toEqual(figures);
    expect(carriageFigures(figures, 'huu', true, null)).toEqual([figures[0]]);
    expect(carriageFigures([figures[1]!], 'huu', true, figures[0]!)).toEqual([figures[0]]);
  });
});


describe('the menu button on the street', () => {
  test('is there while walking, and gone over the group photo and the last words', () => {
    const menu = createQuietMenu();
    expect(menu.hidden('street', 0)).toBe(false);
    expect(menu.hidden('buzz', 1)).toBe(false);
    for (const phase of ['photo', 'dark', 'words', 'done'] as const) expect(menu.hidden(phase, 10)).toBe(true);
  });

  test('comes back for 3 s on a touch or a key, and then goes again', () => {
    const menu = createQuietMenu();
    menu.touch();
    expect(menu.hidden('words', 20)).toBe(false);
    expect(menu.hidden('words', 22.9)).toBe(false);
    expect(menu.hidden('words', 23)).toBe(true);
    menu.touch();
    expect(menu.hidden('done', 30)).toBe(false);
  });
});

describe('who has got off line 14', () => {
  const view = { aboard: ['huu', 'luiz'], current: 'nandan' } as Parameters<typeof offTrain>[0];

  test('is everybody who is neither aboard nor at their own stop', () => {
    expect(offTrain(view, new Set())).toEqual(['sounile', 'rafael', 'alexander']);
  });

  test('and whoever is cut, even while their stop is still named', () => {
    expect(offTrain(view, new Set(['nandan']))).toContain('nandan');
  });
});
