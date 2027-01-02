import { LOUNGE_ASK_EVERY, LOUNGE_FIRST_ASK, LOUNGE_INTRO_SECONDS, NEUTRAL_INPUT, TICK_DT, type CharacterId, type InputFields } from '@lodgy/shared';
import { describe, expect, test } from 'vitest';
import { createLoungeStage } from './loungeStage';

const friends = (...ids: CharacterId[]) => ids.map((characterId, i) => ({ playerId: `p${i + 1}`, characterId }));
const make = (...ids: CharacterId[]) => createLoungeStage({ seed: 1, friends: friends(...ids), suits: ['nandan'] });
type Stage = ReturnType<typeof make>;
const go = (stage: Stage, seconds: number, inputs: Record<string, Partial<InputFields>> = {}) => {
  for (let i = 0; i < Math.round(seconds / TICK_DT); i++) stage.step(TICK_DT, new Map(Object.entries(inputs).map(([id, input]) => [id, { ...NEUTRAL_INPUT, ...input }])));
};
const toFirstAsk = (stage: Stage) => go(stage, LOUNGE_INTRO_SECONDS + LOUNGE_FIRST_ASK + 0.1);
const friend = (stage: Stage, id: CharacterId) => stage.viewFor('p1')!.lounge.friends.find((entry) => entry.id === id);

describe('the lounge as a side stage', () => {
  test('waits for the games; moveX walks him and the view is to 0.01', () => {
    const stage = make('huu', 'nandan');
    expect(stage.kind).toBe('lounge');
    expect(stage.waits).toBe(true);
    const from = friend(stage, 'huu')!.x;
    go(stage, 1, { p1: { moveX: -1 } });
    const { x } = friend(stage, 'huu')!;
    expect(x).toBeCloseTo(from - 2.6, 1);
    expect(x).toBe(Math.round(x * 100) / 100);
    expect(stage.viewFor('p9')).toBeNull();
  });

  test('a pose is kept until the next step, used once, the latest wins', () => {
    const stage = make('huu', 'nandan');
    toFirstAsk(stage);
    const lounge = stage.debugLounge();
    const right = lounge.video!.asks[0]!;
    const wrong = ((right + 1) % 3) as 0 | 1 | 2;
    stage.pose!('p2', wrong, 0.1);
    stage.pose!('p2', right, 0.1);
    expect(lounge.good).toBe(0);
    go(stage, TICK_DT);
    expect(lounge.good).toBe(1);
    go(stage, LOUNGE_ASK_EVERY);
    expect(lounge.good).toBe(1);
    expect(stage.viewFor('p1')!.lounge.asked?.n).toBe(1);
  });

  test("a pose from one who is not the star does not count", () => {
    const stage = make('huu', 'nandan');
    toFirstAsk(stage);
    const lounge = stage.debugLounge();
    stage.pose!('p1', lounge.video!.asks[0]!, 0.1);
    stage.pose!('p9', lounge.video!.asks[0]!, 0.1);
    go(stage, TICK_DT);
    expect(lounge.good).toBe(0);
    expect(lounge.open).toBe(0);
  });

  test('emotes are for the free, and for Luiz while not leaning, outside the slide', () => {
    const stage = make('huu', 'nandan', 'luiz');
    expect([stage.canEmote('p1'), stage.canEmote('p2'), stage.canEmote('p3'), stage.canEmote('p9')]).toEqual([true, true, true, false]);
    go(stage, LOUNGE_INTRO_SECONDS + 0.1);
    expect([stage.canEmote('p1'), stage.canEmote('p2')]).toEqual([true, false]);
    go(stage, TICK_DT, { p3: { use: true } });
    expect(stage.canEmote('p3')).toBe(false);
    go(stage, 4);
    expect(stage.canEmote('p3')).toBe(true);
    stage.debugLounge().phase = 'slide';
    expect([stage.canEmote('p1'), stage.canEmote('p3')]).toEqual([false, false]);
  });

  test('who leaves and returns is where he was; who joins anew as another character is that one', () => {
    const stage = make('huu', 'nandan');
    go(stage, 1, { p1: { moveX: -1 } });
    const at = friend(stage, 'huu')!.x;
    stage.leave('p1');
    expect(stage.viewFor('p1')).toBeNull();
    go(stage, 1);
    expect(stage.viewFor('p2')!.lounge.friends.map((entry) => entry.id)).toEqual(['nandan']);
    stage.join('p1', 'huu');
    go(stage, TICK_DT);
    expect(friend(stage, 'huu')!.x).toBeCloseTo(at, 1);
    stage.leave('p1');
    stage.join('p1', 'sounile');
    go(stage, TICK_DT);
    expect(stage.viewFor('p1')!.lounge.friends.map((entry) => entry.id)).toEqual(['nandan', 'sounile']);
  });

  test('a star who leaves ends his video; the last friend leaving changes nothing', () => {
    const stage = make('huu', 'nandan');
    go(stage, LOUNGE_INTRO_SECONDS + 2);
    stage.leave('p2');
    go(stage, TICK_DT);
    expect(stage.debugLounge().results.map((result) => result.star)).toEqual(['nandan']);
    stage.leave('p1');
    const before = JSON.stringify(stage.debugLounge().results);
    go(stage, 5);
    expect(JSON.stringify(stage.debugLounge().results)).toBe(before);
    expect(stage.debugLounge().phase).toBe('likes');
  });
});
