import { homeFlightView, metroView, newHomeFlight, newMetro, type FlightSideView, type MetroSideView, type WalkView } from '@lodgy/shared';
import { describe, expect, test } from 'vitest';
import { createFlightSounds, createMetroSounds, createStreetSounds } from './endingHeard';

const flight = () => homeFlightView(newHomeFlight({ seed: 1, moments: [], present: ['huu'] })) as FlightSideView['flight'];
const metro = () => metroView(newMetro({ seed: 1, present: ['huu', 'luiz'] })) as MetroSideView['metro'];
const walk: WalkView = { x: 0, speed: 0, facing: 1, alone: false, door: null, phase: 'street', phaseSeconds: 0, left: null, seed: 1 };
const on = (loops: Partial<Record<string, { on: boolean }>>) => Object.keys(loops).filter((name) => loops[name]!.on).sort();

describe('the flight', () => {
  test('the engines, and a tick as each beat passes', () => {
    const heard = createFlightSounds();
    const view = flight();
    expect(heard(view).once).toEqual([]);
    expect(on(heard(view).loops)).toEqual(['jetHum']);
    expect(heard({ ...view, beat: { ...view.beat!, index: view.beat!.index + 1 } }).once).toEqual(['beat']);
    expect(on(heard({ ...view, part: 'landing', done: true }).loops)).toEqual([]);
  });
});

describe('line 14', () => {
  test('the music loses one instrument at each stop, and the last rides in silence', () => {
    const heard = createMetroSounds();
    const view = metro();
    expect(on(heard({ ...view, instruments: 3, speed: 1 }, false, []).loops)).toEqual(['metro1', 'metro2', 'metro3', 'trainRoll']);
    expect(on(heard({ ...view, instruments: 0, speed: 1 }, false, []).loops)).toEqual(['trainRoll']);
  });

  test('the doors are heard, and nothing of the train once he is off it', () => {
    const heard = createMetroSounds();
    const view = metro();
    expect(heard(view, false, [{ kind: 'arrive', id: 'huu' }]).once).toEqual(['trainDoors']);
    expect(on(heard({ ...view, instruments: 5, speed: 1 }, true, []).loops)).toEqual([]);
  });
});

describe('the walk', () => {
  test('the wheels while he walks, the piano until the black, and the phone buzzes once', () => {
    const heard = createStreetSounds();
    expect(on(heard(walk).loops)).toEqual(['streetPiano']);
    expect(on(heard({ ...walk, speed: 1.3 }).loops)).toEqual(['streetPiano', 'suitcaseWheels']);
    expect(heard({ ...walk, phase: 'buzz' }).once).toEqual(['phoneBuzz']);
    expect(heard({ ...walk, phase: 'buzz', phaseSeconds: 1 }).once).toEqual([]);
    for (const phase of ['dark', 'words', 'done'] as const) expect(on(heard({ ...walk, phase }).loops)).toEqual([]);
  });
});
