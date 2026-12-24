import { describe, expect, it } from 'vitest';
import { RESUME_SECONDS } from './constants';
import { parseClientMessage, parseServerMessage } from './protocol';

const client = (m: object) => parseClientMessage(JSON.stringify(m));
const lobby = (extra: object) =>
  parseServerMessage(JSON.stringify({ type: 'lobby', room: 'a', phase: 'playing', players: [], adminId: null, courseId: 'desert', vehicleId: 'lodgy', timeOfDay: 'midday', weather: 'clear', chain: false, mode: 'story', ...extra }));

describe('pause messages', () => {
  it('reads pause on and off', () => {
    expect(client({ type: 'pause', on: true, x: 1 })).toEqual({ type: 'pause', on: true });
    expect(client({ type: 'pause', on: false })).toEqual({ type: 'pause', on: false });
    expect(client({ type: 'pause' })).toBeNull();
    expect(RESUME_SECONDS).toBe(3);
  });

  it('checks the paused state and the saved moment of a lobby', () => {
    expect(lobby({ paused: true, resumeIn: 2.5, story: { day: 2, finishedDays: [1], clock: 260 } })).not.toBeNull();
    for (const bad of [{ paused: false }, { resumeIn: 'x' }, { resumeIn: -1 }, { story: { day: 2, finishedDays: [], clock: 'noon' } }]) expect(lobby(bad), JSON.stringify(bad)).toBeNull();
  });
});
