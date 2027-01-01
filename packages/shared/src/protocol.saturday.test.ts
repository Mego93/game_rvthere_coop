import { expect, test } from 'vitest';
import { parseServerMessage } from './protocol';

const state = (saturday: unknown) => JSON.stringify({ type: 'storyState', day: 7, clock: 0, dayLength: 600, night: false, goals: [{ id: 'pack', label: 'Pack the suitcases', status: 'pending' }], friends: {}, saturday });

test('Saturday\'s part of the story state is read, and a bad one refused', () => {
  for (const good of [{ cases: { huu: 'bed', luiz: 'hand', rafael: 'car' } }, { cases: {}, soon: true }]) expect(parseServerMessage(state(good))).toMatchObject({ saturday: good });
  for (const bad of [null, {}, { cases: { huu: 'floor' } }, { cases: { nobody: 'bed' } }, { cases: {}, soon: false }]) expect(parseServerMessage(state(bad))).toBeNull();
});
