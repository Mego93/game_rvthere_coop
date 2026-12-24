import type { LobbyMessage } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { createPauseClock, pauseView } from './pauseView';

const lobby = (extra: Partial<LobbyMessage> = {}) =>
  ({ type: 'lobby', phase: 'playing', adminId: 'p1', players: [{ playerId: 'p1', name: 'Amal' }, { playerId: 'p2', name: 'Bea' }], ...extra }) as LobbyMessage;

describe('createPauseClock', () => {
  it('runs until the lobby says paused', () => {
    const clock = createPauseClock();
    clock.set(lobby(), 10);
    expect(clock.state(10)).toEqual({ halted: false, secondsLeft: null });
    clock.set(lobby({ paused: true }), 11);
    expect(clock.state(100)).toEqual({ halted: true, secondsLeft: null });
  });

  it('counts the resume down by itself, never below 1, until the lobby says running', () => {
    const clock = createPauseClock();
    clock.set(lobby({ paused: true, resumeIn: 3 }), 10);
    expect(clock.state(10).secondsLeft).toBe(3);
    expect(clock.state(11.2).secondsLeft).toBe(2);
    expect(clock.state(12.5).secondsLeft).toBe(1);
    expect(clock.state(20)).toEqual({ halted: true, secondsLeft: 1 });
    clock.set(lobby(), 20);
    expect(clock.state(20).halted).toBe(false);
  });

  it('starts the countdown once, however often the lobby is sent again', () => {
    const clock = createPauseClock();
    clock.set(lobby({ paused: true, resumeIn: 3 }), 10);
    // A friend joins a second later and the lobby is told with what is left.
    clock.set(lobby({ paused: true, resumeIn: 2 }), 11);
    expect(clock.state(11).secondsLeft).toBe(2);
    clock.set(lobby({ paused: true }), 11.5);
    expect(clock.state(30)).toEqual({ halted: true, secondsLeft: null });
  });

  it('does not take a run outside play as paused', () => {
    const clock = createPauseClock();
    clock.set(lobby({ paused: true, phase: 'results' }), 1);
    expect(clock.state(1).halted).toBe(false);
  });
});

describe('pauseView', () => {
  it('is nothing while the world runs', () => {
    expect(pauseView(lobby(), 'p1', { halted: false, secondsLeft: null })).toBeNull();
  });

  it('names the admin and gives only the admin Resume', () => {
    const state = { halted: true, secondsLeft: null };
    expect(pauseView(lobby(), 'p1', state)).toEqual({ title: 'Paused by Amal', note: null, resume: true, again: false });
    expect(pauseView(lobby(), 'p2', state)).toEqual({ title: 'Paused by Amal', note: 'Waiting for Amal to resume', resume: false, again: false });
  });

  it('shows everyone the countdown, and the admin may pause again', () => {
    const state = { halted: true, secondsLeft: 2 };
    expect(pauseView(lobby(), 'p1', state)).toEqual({ title: 'Resuming in 2', note: null, resume: false, again: true });
    expect(pauseView(lobby(), 'p2', state)).toEqual({ title: 'Resuming in 2', note: null, resume: false, again: false });
  });
});
