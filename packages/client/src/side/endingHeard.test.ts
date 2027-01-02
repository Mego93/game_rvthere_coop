import { createPlayback, homeFlightView, metroView, newHomeFlight, newMetro, type FlightSideView, type MetroSideView } from '@lodgy/shared';
import { describe, expect, test } from 'vitest';
import { createFlightSounds, createMetroSounds, inTime } from './endingHeard';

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

describe('Huu’s notes after a hidden tab', () => {
  test('a strike more than half a second overdue is not sounded, and every release is', () => {
    const playback = createPlayback();
    playback.receive({ note: 60, strength: 84, at: 0 }, 0);
    playback.receive({ note: 60, strength: 0, at: 0.2 }, 0.2);
    playback.receive({ note: 62, strength: 84, at: 1 }, 1);
    playback.receive({ note: 64, strength: 84, at: 9.8 }, 9.8);
    expect(inTime(playback.due(10.2, 0.05), 10.2).map((due) => [due.note, due.strength])).toEqual([[60, 0], [64, 84]]);
  });

  test('one only a little late is still sounded', () => {
    expect(inTime([{ note: 60, strength: 84, when: 9.6 }], 10)).toHaveLength(1);
  });
});
