import { describe, expect, test } from 'vitest';
import * as shared from '../index';
import { courseIds, getCourse } from '../courses/index';
import { EVENT_KINDS, parseClientMessage, parseServerMessage } from '../protocol';
import { resumeGoals, STORY_DAYS } from './days';
import { CLOTHES, SMALL_THINGS, missingAfter } from './dressing';
import { flightMissing, GARMENT_OF } from './flightMissing';
import { GARMENTS } from './flightConstants';
import { RIDE_SECONDS } from './constants';

const client = (value: unknown) => parseClientMessage(JSON.stringify(value));

describe('the flight joined to Friday', () => {
  test('every kind of clothing has its own garment', () => {
    const kinds = [...CLOTHES, ...SMALL_THINGS];
    expect(Object.keys(GARMENT_OF).sort()).toEqual([...kinds].sort());
    expect(kinds.map((kind) => GARMENT_OF[kind]).sort()).toEqual([...GARMENTS].sort());
  });
  test('what the morning lost becomes the flight’s things, and a friend alone has four or more', () => {
    const missing = missingAfter([], ['huu']);
    const things = flightMissing(missing);
    expect(things.map((thing) => thing.garment)).toEqual(['sock', 'scarf', 'glove', 'secondSock']);
    expect(new Set(things.map((thing) => thing.id)).size).toBe(things.length);
    const both = flightMissing({ huu: ['shoeLeft'], luiz: ['shoeLeft'] });
    expect(both).toHaveLength(2);
    expect(both).toContainEqual({ id: 'huu-leftShoe', owner: 'huu', garment: 'leftShoe' });
    expect(both).toContainEqual({ id: 'luiz-leftShoe', owner: 'luiz', garment: 'leftShoe' });
  });
  test('the goal follows the shuttle', () => {
    const goals = STORY_DAYS[6]!.goals;
    expect(goals[1]).toEqual({ id: 'flight', label: 'Get your clothes back from the sky', kind: 'flight', venue: 'balloon', after: 'shuttle' });
  });
  test('a Friday afternoon saved before the flight existed has flown', () => {
    const day = STORY_DAYS[6]!;
    const saved = [{ id: 'shuttle', status: 'done' as const }, { id: 'nap', status: 'pending' as const }];
    expect(resumeGoals(day, saved, ['huu']).find((goal) => goal.id === 'flight')?.status).toBe('done');
    const flown = [...saved, { id: 'flight', status: 'pending' as const }];
    expect(resumeGoals(day, flown, ['huu']).find((goal) => goal.id === 'flight')?.status).toBe('pending');
    const early = [{ id: 'shuttle', status: 'pending' as const }];
    expect(resumeGoals(day, early, ['huu']).find((goal) => goal.id === 'flight')?.status).toBe('pending');
  });
  test('the sky is a course of the story only', () => {
    expect(getCourse('balloon').id).toBe('balloon');
    expect(courseIds()).not.toContain('balloon');
  });
  test('the package gives out the flight, each ride under its own name', () => {
    expect(shared.RIDE_SECONDS).toBe(RIDE_SECONDS);
    expect(shared.FLIGHT_RIDE_SECONDS).toBe(15);
    for (const name of ['FLIGHT_STOPS', 'flightView', 'newFlight', 'parachuteAt', 'createBalloonBodies', 'skyHeight', 'GARMENTS', 'BASKET'] as const) expect(shared[name]).toBeDefined();
  });
});

describe('the flight’s messages', () => {
  test('burner, burn, grab and help', () => {
    expect(client({ type: 'flightBurner', take: true, x: 1 })).toEqual({ type: 'flightBurner', take: true });
    expect(client({ type: 'flightBurn', way: -1 })).toEqual({ type: 'flightBurn', way: -1 });
    expect(client({ type: 'flightGrab', what: 'gas' })).toEqual({ type: 'flightGrab', what: 'gas' });
    expect(client({ type: 'flightHelp', id: 'huu' })).toEqual({ type: 'flightHelp', id: 'huu' });
    expect(client({ type: 'flightHelp', id: null })).toEqual({ type: 'flightHelp', id: null });
    const bad = [
      { type: 'flightBurner' }, { type: 'flightBurner', take: 1 }, { type: 'flightBurn', way: 2 }, { type: 'flightBurn', way: '1' }, { type: 'flightGrab' },
      { type: 'flightGrab', what: '' }, { type: 'flightGrab', what: 'x'.repeat(41) }, { type: 'flightHelp' }, { type: 'flightHelp', id: 'nobody' },
    ];
    for (const value of bad) expect(client(value)).toBeNull();
  });

  const view = {
    part: 'stop1', left: 41.5, stop: 1, level: 0, basketY: 0, burn: { way: 1, by: 'pilot', warn: true }, burner: null,
    friends: { huu: { state: 'up', left: 0, help: 0.5, health: 60, falls: 1, missing: ['sock'], bag: ['gas', { id: 'huu-sock', owner: 'huu', garment: 'sock' }] } },
    things: [{ id: 'huu-sock', owner: 'huu', garment: 'sock', place: 'b', level: 0 }], gas: [{ place: 'g', level: 0 }], absent: ['a'], drift: { part: 'stop1', t: 3.2 },
  };
  const state = (flight: unknown) => parseServerMessage(JSON.stringify({ type: 'storyState', day: 6, clock: 0, dayLength: 600, night: false, goals: [], friends: {}, flight }));

  test('the flight’s view, with the board at the end', () => {
    expect(state(view)).toMatchObject({ flight: view });
    const board = { friends: { huu: { fetched: 1, falls: 0, missing: [] } }, bestDressed: ['huu'], mostAir: [] };
    expect(state({ ...view, part: 'board', burn: null, board })).toMatchObject({ flight: { board } });
    for (const over of [{ part: 'nowhere' }, { left: 'x' }, { friends: { huu: { state: 'up' } } }, { things: [{}] }, { burn: { way: 2 } }, { board: {} }]) expect(state({ ...view, ...over })).toBeNull();
  });
  test('a snapshot may carry the sky', () => {
    const vehicle = { pos: { x: 0, y: 0, z: 0 }, rot: { x: 0, y: 0, z: 0, w: 1 }, linvel: { x: 0, y: 0, z: 0 }, throttle: 0, steer: 0, fuel: 1, health: 1 };
    const cable = { state: 'attached', holderId: null, anchorId: 'a', hookPos: { x: 0, y: 0, z: 0 }, length: 1, reel: 0 };
    const snapshot = (sky: unknown) => parseServerMessage(JSON.stringify({ type: 'snapshot', tick: 30, ackSeq: 7, full: false, vehicle, players: [], props: [], cable, elapsed: 0.5, checkpoint: 0, checkpointCount: 1, restarts: 0, respawns: 0, won: false, coinsLeft: [], wallet: 0, coinsCollected: 0, coinsTotal: 0, assisted: false, sky }));
    expect(snapshot(undefined)).not.toBeNull();
    const sky = { from: 0, to: 2.5, t: 1.5, wait: 1, move: 3, stop: 2, lift: true };
    expect(snapshot(sky)).toMatchObject({ sky });
    for (const over of [{ from: 'x' }, { move: 0 }, { stop: 4 }, { shut: 1 }]) expect(snapshot({ ...sky, ...over })).toBeNull();
  });
  test('the day’s summary may tell the flight’s moments', () => {
    const summary = (flight: unknown) => parseServerMessage(JSON.stringify({ type: 'daySummary', day: 6, done: [], missed: [], skipped: [], flight }));
    const moments = { late: true, photo: true, falls: { huu: 2 }, back: [{ by: 'luiz', owner: 'huu', garment: 'sock' }] };
    expect(summary(moments)).toMatchObject({ flight: moments });
    expect(summary(undefined)).not.toBeNull();
    expect(summary({ late: 1 })).toBeNull();
  });
  test('the flight’s sounds are events', () => {
    for (const kind of ['burner', 'horn', 'cloth', 'flash']) expect(EVENT_KINDS).toContain(kind);
  });
});
