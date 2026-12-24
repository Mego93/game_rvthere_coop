import { describe, expect, test } from 'vitest';
import { parseServerMessage } from './protocol';
import { jamView, newJam } from './story/jam';

const state = (extra: object) => parseServerMessage(JSON.stringify({ type: 'storyState', day: 4, clock: 240, dayLength: 600, night: false, goals: [], friends: {}, ...extra }));

describe('the jam in the story state', () => {
  test('passes as the rules give it, with a reached blockage and friends at the door', () => {
    expect(state({ jam: jamView(newJam(3)) })).not.toBeNull();
    expect(state({ jam: { ...jamView(newJam(1)), reached: [3, null, null], atDoor: ['huu'] } })).not.toBeNull();
  });

  test('is refused when it is not of that shape', () => {
    const jam = jamView(newJam(1));
    for (const bad of [{ left: 'x' }, { late: 1 }, { open: [1] }, { reached: ['a'] }, { calm: [1] }, { atDoor: ['bob'] }, { stopped: undefined }, { ending: 'no' }]) expect(state({ jam: { ...jam, ...bad } }), JSON.stringify(bad)).toBeNull();
  });
});
