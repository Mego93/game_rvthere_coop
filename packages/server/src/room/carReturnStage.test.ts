import { CHARACTER_IDS, INSPECTION_SECONDS, NEUTRAL_INPUT, TICK_DT, returnBill, splitBill, type CharacterId, type SideEffect } from '@lodgy/shared';
import { describe, expect, test } from 'vitest';
import { createCarReturnStage } from './carReturnStage';

const friends = (...ids: CharacterId[]) => ids.map((characterId, i) => ({ playerId: `p${i + 1}`, characterId }));
const make = (...ids: CharacterId[]) => createCarReturnStage({ seed: 1, fuel: 0.35, condition: 0.4, friends: friends(...ids) });
type Stage = ReturnType<typeof make>;
const go = (stage: Stage, seconds: number) => {
  const effects: SideEffect[] = [];
  for (let i = 0; i < Math.round(seconds / TICK_DT); i++) {
    stage.step(TICK_DT, new Map([['p1', { ...NEUTRAL_INPUT, moveX: 1, use: true }]]));
    effects.push(...stage.effects());
  }
  return effects;
};
const places = (stage: Stage, playerId: string) => Object.fromEntries(stage.viewFor(playerId)!.friends.map((friend) => [friend.id, friend.place]));

describe('the car return as a side stage', () => {
  test('waits for the games, and has no pose', () => {
    const stage = make('huu');
    expect(stage.kind).toBe('carReturn');
    expect(stage.waits).toBe(true);
    expect(stage.pose).toBeUndefined();
  });

  test('a friend stands at the lowest free place and frees it when he leaves', () => {
    const stage = make('huu', 'luiz', 'nandan');
    expect(places(stage, 'p1')).toEqual({ huu: 0, luiz: 1, nandan: 2 });
    stage.leave('p2');
    expect(stage.viewFor('p2')).toBeNull();
    expect(places(stage, 'p1')).toEqual({ huu: 0, nandan: 2 });
    stage.join('p4', 'sounile');
    stage.join('p5', 'luiz');
    expect(places(stage, 'p1')).toEqual({ huu: 0, nandan: 2, sounile: 1, luiz: 3 });
    stage.join('p5', 'luiz');
    expect(places(stage, 'p5').luiz).toBe(3);
  });

  test('everyone in it may emote, and nobody else', () => {
    const stage = make('huu', 'luiz');
    expect([stage.canEmote('p1'), stage.canEmote('p2'), stage.canEmote('p9')]).toEqual([true, true, false]);
    stage.leave('p1');
    expect(stage.canEmote('p1')).toBe(false);
  });

  test('is shown to 0.01, and ends with the bill shared in the order of the characters', () => {
    const stage = make('huu', 'sounile', 'luiz');
    go(stage, 1.234);
    const view = stage.viewFor('p1')!;
    expect(view.kind).toBe('carReturn');
    expect(view.inspection.t).toBe(Math.round(view.inspection.t * 100) / 100);
    const done = go(stage, INSPECTION_SECONDS).find((effect) => effect.kind === 'done')!;
    const order = CHARACTER_IDS.filter((id) => ['huu', 'sounile', 'luiz'].includes(id));
    const shares = splitBill(returnBill({ fuel: 0.35, health: 0.4 }).total, order);
    expect(done).toMatchObject({ shares });
    expect(Object.keys((done as { shares: object }).shares)).toEqual(order);
    expect(stage.viewFor('p1')!.inspection.bill.shares).toEqual(shares);
    expect(go(stage, 1)).toEqual([]);
  });
});
