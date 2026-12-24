import { describe, expect, it } from 'vitest';
import { EVENT_KINDS, parseClientMessage, parseServerMessage } from './protocol';

const client = (m: object) => parseClientMessage(JSON.stringify(m));
const server = (m: object) => parseServerMessage(JSON.stringify(m));
const friend = { dances: 1, good: 9, paid: 50, dodged: 0, gesture: 'menu' };
const dinner = {
  part: 'dances1', left: 40, luizGuest: false, friends: { huu: friend },
  wave: { invited: ['huu'], accepted: [], beatStartIn: 5.5, period: 1, beats: 12 },
  tip: { asked: ['huu'], gesture: 'ceiling', left: 2 },
  finale: { beatStartIn: -1, period: 1, beats: 20, level: 2 },
  score: { party: 0.5, purse: 1, bonus: 5 },
};
const casino = { spin: 1, phase: 'bets', left: 15, bets: { huu: { kind: 'number', number: 0, amount: 20 } }, ready: ['huu'], chips: { huu: 200 }, results: { huu: { net: -20, capped: true } }, table: -20 };
const story = (extra: object) => ({ type: 'storyState', day: 3, clock: 1, dayLength: 600, night: false, goals: [], friends: {}, ...extra });

describe("the birthday night's messages", () => {
  it('reads the five client messages, strictly', () => {
    for (const good of [
      { type: 'dinnerAnswer', accept: true },
      { type: 'dinnerBeat', beat: 0, off: -0.2 },
      { type: 'gesture', choice: 'phone', took: 1.2 },
      { type: 'bet', bet: { kind: 'red', amount: 100 } },
      { type: 'bet', bet: { kind: 'number', number: 36, amount: 10 } },
      { type: 'bet', bet: null },
      { type: 'betReady', on: false },
    ]) expect(client(good), JSON.stringify(good)).toEqual(good);
    for (const bad of [
      { type: 'dinnerAnswer' },
      { type: 'dinnerBeat', beat: 1.5, off: 0 },
      { type: 'dinnerBeat', beat: -1, off: 0 },
      { type: 'dinnerBeat', beat: 64, off: 0 },
      { type: 'dinnerBeat', beat: 1, off: 2 },
      { type: 'gesture', choice: 'napkin', took: 1 },
      { type: 'gesture', choice: 'menu', took: -1 },
      { type: 'bet' },
      { type: 'bet', bet: { kind: 'green', amount: 10 } },
      { type: 'bet', bet: { kind: 'red', amount: 15 } },
      { type: 'bet', bet: { kind: 'red', amount: 110 } },
      { type: 'bet', bet: { kind: 'red', number: 1, amount: 10 } },
      { type: 'bet', bet: { kind: 'number', amount: 10 } },
      { type: 'bet', bet: { kind: 'number', number: 37, amount: 10 } },
      { type: 'bet', bet: { kind: 'number', number: 5, amount: 30 } },
      { type: 'betReady', on: 1 },
    ]) expect(client(bad), JSON.stringify(bad)).toBeNull();
    expect(client({ type: 'bet', bet: { kind: 'red', amount: 10, x: 1 } })).toEqual({ type: 'bet', bet: { kind: 'red', amount: 10 } });
  });

  it('checks the dinner and the casino of the story state', () => {
    expect(server(story({ dinner }))).not.toBeNull();
    expect(server(story({ casino }))).not.toBeNull();
    expect(server(story({ casino: { ...casino, phase: 'wheel', drawn: 0 } }))).not.toBeNull();
    for (const bad of [{ part: 'soup' }, { left: 'x' }, { friends: [] }, { wave: {} }, { tip: { asked: [], gesture: 'nap', left: 1 } }, { luizGuest: 1 }]) expect(server(story({ dinner: { ...dinner, ...bad } })), JSON.stringify(bad)).toBeNull();
    for (const bad of [{ spin: 'x' }, { phase: 'deal' }, { drawn: 37 }, { bets: { huu: { kind: 'red' } } }, { ready: 1 }, { results: { huu: {} } }, { table: null }]) expect(server(story({ casino: { ...casino, ...bad } })), JSON.stringify(bad)).toBeNull();
  });

  it('knows the new events', () => {
    for (const kind of ['invited', 'tipPaid', 'tipDodged', 'laugh', 'flash', 'cake', 'ballDrop', 'win']) {
      expect(EVENT_KINDS).toContain(kind);
      expect(server({ type: 'event', kind, tick: 1, playerId: 'p1' })).not.toBeNull();
    }
  });
});
