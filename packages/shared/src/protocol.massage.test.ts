import { describe, expect, test } from 'vitest';
import { parseClientMessage, parseServerMessage } from './protocol';
import { joinMassage, massageView, newMassage } from './story/massage';
import { newWindscreen, windscreenView } from './story/windscreen';

const client = (message: object) => parseClientMessage(JSON.stringify(message));
const state = (extra: object) => parseServerMessage(JSON.stringify({ type: 'storyState', day: 4, clock: 240, dayLength: 600, night: false, goals: [], friends: {}, ...extra }));

describe('a press of the massage', () => {
  test('passes with its lane, beat and error', () => {
    expect(client({ type: 'massagePress', lane: 3, beat: 383, off: -0.2, extra: 1 })).toEqual({ type: 'massagePress', lane: 3, beat: 383, off: -0.2 });
  });

  test.each([{ lane: 4 }, { lane: -1 }, { lane: 1.5 }, { lane: '0' }, { beat: -1 }, { beat: 384 }, { beat: 2.5 }, { off: 2 }, { off: 'x' }])('is refused with %j', (bad) => {
    expect(client({ type: 'massagePress', lane: 0, beat: 4, off: 0, ...bad })).toBeNull();
  });
});

describe('the massage and the storm in the story state', () => {
  const massage = (() => {
    const m = newMassage(true);
    joinMassage(m, 'huu', 90);
    return massageView(m);
  })();
  const storm = windscreenView(newWindscreen());

  test('pass as the rules give them', () => {
    expect(state({ massage })).not.toBeNull();
    expect(state({ massage: { ...massage, part: 'tea', rescue: { out: ['huu'], good: 1, asked: 2, left: 3 }, result: { score: 0.5, friends: { huu: { longest: 3, yells: 1, faints: 0 } }, relaxed: 'huu', loudest: null } } })).not.toBeNull();
    expect(state({ storm: { steam: 40, wiping: ['huu'], tired: ['luiz'] } })).not.toBeNull();
  });

  test.each([{ part: 'nap' }, { left: 'x' }, { time: null }, { late: 1 }, { calms: 'x' }, { friends: { bob: {} } }, { friends: { huu: { table: 0 } } }, { rescue: { out: ['bob'], good: 0, asked: 0, left: 0 } }, { result: { score: 'x' } }])('a massage of the wrong shape is refused: %j', (bad) => {
    expect(state({ massage: { ...massage, ...bad } })).toBeNull();
  });

  test.each([{ steam: 'x' }, { wiping: ['bob'] }, { tired: undefined }])('a windscreen of the wrong shape is refused: %j', (bad) => {
    expect(state({ storm: { ...storm, ...bad } })).toBeNull();
  });
});
