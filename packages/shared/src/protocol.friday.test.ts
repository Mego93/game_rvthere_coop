import { describe, expect, test } from 'vitest';
import { EVENT_KINDS, parseClientMessage, parseServerMessage } from './protocol';
import { SPOT_KINDS } from './story/days';

const client = (value: unknown) => parseClientMessage(JSON.stringify(value));
const state = (over: object) => ({ type: 'storyState', day: 6, clock: 0, dayLength: 600, night: true, goals: [], friends: {}, ...over });
const server = (over: object) => parseServerMessage(JSON.stringify(state(over)));

const dressing = { left: 42, waiting: false, things: [{ owner: 'huu', kind: 'top', at: { place: 3 } }, { owner: 'luiz', kind: 'shoeLeft', at: { floor: { x: 1, y: 0, z: 2 } } }, { owner: 'huu', kind: 'jacket', at: { held: 'luiz' } }, { owner: 'huu', kind: 'trousers', at: { worn: 'huu' } }] };
const search = { dawn: 40, vehicles: ['bakery', 'shuttle', 'chickens', 'tourists', 'tourists', 'taxi'], called: false, bread: ['huu'] };
const demo = { phase: 'show', presenter: 'luiz', t: 3, order: ['luiz', 'huu'], bug: { id: 1, excuse: 'phone' }, frozen: false, scores: { luiz: 70 }, claps: { luiz: 2 }, boos: {}, votes: { huu: 'luiz' }, winners: [] };

describe('Friday’s messages from a client', () => {
  test('an excuse is a gesture with the time taken', () => {
    expect(client({ type: 'excuse', choice: 'menu', took: 1.2 })).toEqual({ type: 'excuse', choice: 'menu', took: 1.2 });
    for (const bad of [{ choice: 'menu' }, { choice: 'shrug', took: 1 }, { choice: 'menu', took: -1 }, { choice: 'menu', took: '1' }]) expect(client({ type: 'excuse', ...bad })).toBeNull();
  });
  test('a clap, a boo and a vote', () => {
    expect(client({ type: 'clap', extra: 1 })).toEqual({ type: 'clap' });
    expect(client({ type: 'boo' })).toEqual({ type: 'boo' });
    expect(client({ type: 'demoVote', for: 'huu' })).toEqual({ type: 'demoVote', for: 'huu' });
    expect(client({ type: 'demoVote', for: 'nobody' })).toBeNull();
    expect(client({ type: 'demoVote' })).toBeNull();
  });
});

describe('Friday’s story state', () => {
  test('every view passes', () => {
    const views = { dressing, search: { ...search, left: 12 }, ride: { left: 8, ending: false }, ownGames: { progress: { huu: 55 }, helping: { luiz: 'huu' } }, lying: ['huu'], napped: [], demo, cup: ['huu'] };
    expect(server(views)).toEqual(state(views));
    expect(server({ search: { ...search, late: true } })).not.toBeNull();
    expect(server({ demo: { ...demo, presenter: null, bug: null } })).not.toBeNull();
  });
  test.each([
    ['a thing nowhere', { dressing: { ...dressing, things: [{ owner: 'huu', kind: 'top', at: {} }] } }],
    ['a thing of no kind', { dressing: { ...dressing, things: [{ owner: 'huu', kind: 'hat', at: { place: 1 } }] } }],
    ['five vehicles and a number', { search: { ...search, vehicles: [1] } }],
    ['no dawn', { search: { ...search, dawn: undefined } }],
    ['a ride without a time', { ride: { ending: true } }],
    ['a game of a stranger', { ownGames: { progress: { bob: 1 }, helping: {} } }],
    ['lying as a number', { lying: 2 }],
    ['an unknown phase', { demo: { ...demo, phase: 'encore' } }],
    ['a bug with no excuse', { demo: { ...demo, bug: { id: 1 } } }],
    ['a vote for a stranger', { demo: { ...demo, votes: { huu: 'bob' } } }],
  ])('%s is refused', (_, over) => {
    expect(server(over)).toBeNull();
  });
  test('the lounger is a spot and the new sounds are events', () => {
    expect(SPOT_KINDS).toContain('lounger');
    for (const kind of ['bread', 'chickens', 'tourists', 'taxi', 'clap', 'boo']) expect(EVENT_KINDS).toContain(kind);
  });
});
