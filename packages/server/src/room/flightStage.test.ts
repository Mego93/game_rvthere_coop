import { FLIGHT_PART_SECONDS, NEUTRAL_INPUT, TICK_DT, TURBULENCE_LEAD, type FlightSideView, type SideEffect } from '@lodgy/shared';
import { describe, expect, test } from 'vitest';
import { createFlightStage } from './flightStage';

const moment = { day: 'sunday' as const, kind: 'coffeePaid' as const, friends: ['huu' as const], numbers: { dh: 40 } };

function fly() {
  const stage = createFlightStage(3, [{ playerId: 'p1', characterId: 'luiz' }, { playerId: 'p2', characterId: 'huu' }], [moment]);
  const effects: SideEffect[] = [];
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds / TICK_DT); i++) {
      stage.step(TICK_DT, new Map([['p1', NEUTRAL_INPUT]]));
      effects.push(...stage.effects());
    }
  };
  const view = () => stage.viewFor('p2') as FlightSideView;
  return { stage, effects, run, view };
}

describe('the flight home as a side stage', () => {
  test('a beat in time counts, one at another time or from a stranger does not', () => {
    const { stage, run, view } = fly();
    run(TURBULENCE_LEAD);
    stage.beat!('p9', { beat: 0, off: 0 });
    stage.beat!('p1', { beat: 30, off: 0 });
    stage.beat!('p1', { beat: 0, off: 0 });
    stage.beat!('p2', { beat: 0, off: 0 });
    run(1);
    expect(Object.values(view().flight.held)).toEqual([true, true, true]);
    expect(view().flight.flying).toBe(0);
    run(5);
    expect(view().flight.flying).toBeGreaterThan(0);
  });

  test('the look back shows the week, emotes and talk go to all, and it ends by itself', () => {
    const { stage, effects, run, view } = fly();
    run(FLIGHT_PART_SECONDS.turbulence + 1);
    expect(view().flight.part).toBe('lookback');
    expect(view().flight.pictures.map((picture) => picture.picture)).toContain('coffee');
    expect(stage.canEmote('p1')).toBe(true);
    expect(stage.hears).toBeUndefined();
    run(FLIGHT_PART_SECONDS.lookback + FLIGHT_PART_SECONDS.landing);
    expect(effects.filter((effect) => effect.kind === 'done')).toHaveLength(1);
  });

  test('who leaves is gone from his seat and who joins sits down', () => {
    const { stage, run, view } = fly();
    stage.leave('p1');
    stage.join('p3', 'rafael');
    run(0.1);
    expect(view().present).toEqual(['rafael', 'huu']);
    expect(stage.viewFor('p1')).toBeNull();
  });
});
