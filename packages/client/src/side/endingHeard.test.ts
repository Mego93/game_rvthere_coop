import { homeFlightView, metroView, newHomeFlight, newMetro, type FlightSideView, type MetroSideView } from '@lodgy/shared';
import { describe, expect, test } from 'vitest';
import { createFlightSounds, createMetroSounds } from './endingHeard';

const flight = () => homeFlightView(newHomeFlight({ seed: 1, moments: [], present: ['huu'] })) as FlightSideView['flight'];
const metro = () => metroView(newMetro({ seed: 1, present: ['huu', 'luiz'] })) as MetroSideView['metro'];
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
