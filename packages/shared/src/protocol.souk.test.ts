import { describe, expect, test } from 'vitest';
import { defaultAppearance } from './characters';
import { parseClientMessage, parseServerMessage } from './protocol';

const client = (message: object) => parseClientMessage(JSON.stringify(message));
const server = (message: object) => parseServerMessage(JSON.stringify(message));
const pick = { jacket: 'blazer', shirt: 'linen', trousers: 'chinos', colour: 'navy' };

describe('souk messages', () => {
  test('haggle takes a seller, an action and for a counter a whole amount', () => {
    expect(client({ type: 'haggle', sellerId: 's3', action: 'refuse', extra: 1 })).toEqual({ type: 'haggle', sellerId: 's3', action: 'refuse' });
    expect(client({ type: 'haggle', sellerId: 's3', action: 'accept', amount: 5 })).toEqual({ type: 'haggle', sellerId: 's3', action: 'accept' });
    expect(client({ type: 'haggle', sellerId: 's3', action: 'counter', amount: 450 })).toEqual({ type: 'haggle', sellerId: 's3', action: 'counter', amount: 450 });
    for (const bad of [
      { sellerId: 's3', action: 'counter' },
      { sellerId: 's3', action: 'counter', amount: 0 },
      { sellerId: 's3', action: 'counter', amount: 1.5 },
      { sellerId: 's3', action: 'counter', amount: 1_000_000 },
      { sellerId: 's3', action: 'steal' },
      { sellerId: 3, action: 'accept' },
      { sellerId: 'x'.repeat(40), action: 'accept' },
      { action: 'accept' },
    ]) expect(client({ type: 'haggle', ...bad }), JSON.stringify(bad)).toBeNull();
  });

  test('outfit takes a whole pick or a decline', () => {
    expect(client({ type: 'outfit', pick: { ...pick, extra: 1 } })).toEqual({ type: 'outfit', pick });
    expect(client({ type: 'outfit', decline: true })).toEqual({ type: 'outfit', decline: true });
    for (const bad of [{}, { decline: false }, { pick: { ...pick, jacket: 'cape' } }, { pick: null }]) expect(client({ type: 'outfit', ...bad }), JSON.stringify(bad)).toBeNull();
  });

  test('an appearance from a client never carries an outfit', () => {
    expect(client({ type: 'appearance', ...defaultAppearance('nandan'), outfit: pick })).toEqual({ type: 'appearance', ...defaultAppearance('nandan') });
  });

  test('the client accepts offers and results, and refuses broken ones', () => {
    const offer = { type: 'offer', sellerId: 's1', itemId: 'rolax', name: 'Rolax', kind: 'watches', price: 3000, rounds: 3 };
    expect(server(offer)).toEqual(offer);
    expect(server({ ...offer, price: 'x' })).toBeNull();
    expect(server({ ...offer, kind: 'cars' })).toBeNull();
    const result = { type: 'haggleResult', sellerId: 's1', outcome: 'bought', price: 900, itemId: 'rolax', fake: true, fakeText: 'no' };
    expect(server(result)).toEqual(result);
    expect(server({ type: 'haggleResult', sellerId: 's1', outcome: 'left' })).not.toBeNull();
    expect(server({ ...result, outcome: 'gone' })).toBeNull();
    expect(server({ ...result, price: null })).toBeNull();
  });

  test('the story state takes areas and souvenirs, and the lobby an outfit', () => {
    const friend = { health: 100, food: 80, happiness: 60, tiredness: 0, cash: 0, bank: 0, items: [], caffeine: { fast: 0, slow: 0 } };
    const state = { type: 'storyState', day: 2, clock: 1, dayLength: 600, night: false, goals: [], friends: { luiz: { ...friend, souvenirs: ['rolax'] } }, areas: ['spice'] };
    expect(server(state)).not.toBeNull();
    expect(server({ ...state, areas: [1] })).toBeNull();
    expect(server({ ...state, friends: { luiz: { ...friend, souvenirs: 'rolax' } } })).toBeNull();
    const lobby = (outfit: unknown) => ({
      type: 'lobby', room: 'r', phase: 'lobby', adminId: null, courseId: 'desert', vehicleId: 'lodgy', timeOfDay: 'midday', weather: 'clear', chain: false, mode: 'story',
      players: [{ playerId: 'p', name: 'n', colour: '#aabbcc', ready: false, connected: true, appearance: { ...defaultAppearance('nandan'), outfit } }],
    });
    expect(server(lobby(pick))).not.toBeNull();
    expect(server(lobby({ ...pick, colour: 'plaid' }))).toBeNull();
  });
});
