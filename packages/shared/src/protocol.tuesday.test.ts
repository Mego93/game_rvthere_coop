import { describe, expect, it } from 'vitest';
import { parseClientMessage, parseServerMessage, EVENT_KINDS } from './protocol';

const client = (m: object) => parseClientMessage(JSON.stringify(m));
const server = (m: object) => parseServerMessage(JSON.stringify(m));
const state = (extra: object) => ({ type: 'storyState', day: 3, clock: 1, dayLength: 600, night: false, goals: [], friends: {}, ...extra });
const drive = { help: false, parked: false, clock: null, knocks: 0, offer: false, signal: null, atDoor: [], ending: false };

describe('Tuesday messages', () => {
  it('reads beat, float and attendantParks', () => {
    expect(client({ type: 'beat', place: 'gym-0' })).toEqual({ type: 'beat', place: 'gym-0' });
    expect(client({ type: 'beat', place: '' })).toBeNull();
    expect(client({ type: 'beat', place: 'x'.repeat(40) })).toBeNull();
    expect(client({ type: 'beat' })).toBeNull();
    expect(client({ type: 'float', on: true })).toEqual({ type: 'float', on: true });
    expect(client({ type: 'float', on: 1 })).toBeNull();
    expect(client({ type: 'attendantParks', x: 1 })).toEqual({ type: 'attendantParks' });
  });

  it('accepts splash, knock and honk', () => {
    expect(server({ type: 'splash', playerId: 'p1', pos: { x: 1, y: 2, z: 3 } })).not.toBeNull();
    expect(server({ type: 'splash', playerId: 'p1' })).toBeNull();
    expect(EVENT_KINDS).toContain('knock');
    expect(EVENT_KINDS).toContain('honk');
  });

  it('checks the time and weather of a stage', () => {
    const stage = { type: 'stage', courseId: 'quarter', index: 0, of: 1 };
    expect(server({ ...stage, timeOfDay: 'night', weather: 'clear' })).not.toBeNull();
    expect(server(stage)).not.toBeNull();
    expect(server({ ...stage, timeOfDay: 'noon' })).toBeNull();
    expect(server({ ...stage, weather: 'snow' })).toBeNull();
  });

  it('checks the Tuesday fields of the story state', () => {
    expect(server(state({ gym: { done: 1, goal: 120, mine: { luiz: 1 } }, pool: { stayed: ['luiz'] }, sunset: true, gateOpen: true, leavingIn: 4, drive }))).not.toBeNull();
    expect(server(state({ drive: { ...drive, clock: 3, signal: 'stop', atDoor: ['huu'] } }))).not.toBeNull();
    for (const bad of [{ gym: { done: 1 } }, { pool: { stayed: ['bob'] } }, { sunset: false }, { gateOpen: 1 }, { leavingIn: 'x' }, { drive: { ...drive, signal: 'up' } }, { drive: { ...drive, atDoor: ['bob'] } }, { drive: { ...drive, clock: 'x' } }]) expect(server(state(bad)), JSON.stringify(bad)).toBeNull();
  });

  it('checks the traffic of a snapshot', () => {
    const car = { id: 't1', kind: 'car', x: 0, y: 0, z: 0, yaw: 0, speed: 9 };
    const snap = (traffic: unknown) => ({
      type: 'snapshot', tick: 1, ackSeq: 0, elapsed: 0, checkpoint: 0, checkpointCount: 1, restarts: 0, respawns: 0, coinsLeft: [], wallet: 0, coinsCollected: 0, coinsTotal: 0, won: false, assisted: false, full: true,
      vehicle: { pos: { x: 0, y: 0, z: 0 }, rot: { x: 0, y: 0, z: 0, w: 1 }, linvel: { x: 0, y: 0, z: 0 }, throttle: 0, steer: 0, fuel: 1, health: 1 },
      players: [], props: [], cable: { state: 'stowed', holderId: null, anchorId: null, hookPos: { x: 0, y: 0, z: 0 }, length: 0, reel: 0 }, traffic,
    });
    expect(server(snap([car, { ...car, honk: true, hit: true }]))).not.toBeNull();
    expect(server(snap([{ ...car, kind: 'tank' }]))).toBeNull();
    expect(server(snap([{ ...car, speed: undefined }]))).toBeNull();
    expect(server(snap('x'))).toBeNull();
  });
});
