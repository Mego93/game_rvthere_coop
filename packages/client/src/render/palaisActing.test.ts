import { DINNER_PARTS, PALAIS_ASK, PALAIS_DANCES, PALAIS_LUIZ, PALAIS_PEOPLE, PALAIS_SEATS, PALAIS_TABLE, dinnerSeat, type DinnerView } from '@lodgy/shared';
import { describe, expect, test } from 'vitest';
import { actOfPart, cakeShown, dancerGoal, foodAt, lightOfPart, way, type ActFriend } from './palaisActing';

const view = (over: Partial<DinnerView> = {}): DinnerView => ({ part: 'dances1', left: 40, friends: {}, luizGuest: true, ...over });
const wave = (accepted: ('rafael' | 'huu')[], beatStartIn: number) => ({ invited: ['rafael', 'huu'] as ('rafael' | 'huu')[], accepted, beatStartIn, period: 1, beats: 12 });
const home = (i: number) => PALAIS_PEOPLE.find((p) => p.id === `dancer-${i}`)!.at;
const seatOf = (id: 'rafael' | 'huu') => PALAIS_SEATS.find((s) => s.id === dinnerSeat(id))!;
const atChair = (id: 'rafael' | 'huu'): ActFriend => ({ id, x: seatOf(id).seat.x, z: seatOf(id).seat.z });

describe('what the parts of the evening call for', () => {
  test('every part has its act, its light and a cake only at the end', () => {
    for (const part of DINNER_PARTS) expect(actOfPart(part)).toBeTruthy();
    expect(DINNER_PARTS.map(actOfPart)).toEqual(['evening', 'evening', 'dances', 'fire', 'photo', 'dances', 'candles', 'waiter', 'finale', 'evening']);
    expect(DINNER_PARTS.filter((p) => lightOfPart(p) < 0.6)).toEqual(['finale']);
    expect(DINNER_PARTS.filter(cakeShown)).toEqual(['finale']);
  });

  test('a dancer holds out her hand behind the invited friend\'s chair while he may still answer', () => {
    const goal = dancerGoal(0, view({ wave: wave([], 4) }), [atChair('rafael'), atChair('huu')]);
    expect(goal.kind).toBe('invite');
    const chair = seatOf('rafael').seat;
    expect(Math.hypot(goal.x - chair.x, goal.z - chair.z)).toBeLessThan(1.1);
    expect(dancerGoal(1, view({ wave: wave([], 4) }), [atChair('rafael'), atChair('huu')]).kind).toBe('invite');
    expect(dancerGoal(2, view({ wave: wave([], 4) }), []).kind).toBe('home');
  });

  test('once he accepts she partners him where he stands; a refusal sends her back', () => {
    const danced: ActFriend = { id: 'rafael', x: PALAIS_DANCES[1]!.friend.x, z: PALAIS_DANCES[1]!.friend.z };
    const goal = dancerGoal(0, view({ wave: wave(['rafael'], 1) }), [danced, atChair('huu')]);
    expect(goal).toMatchObject({ kind: 'dance', x: PALAIS_DANCES[1]!.dancer.x, z: PALAIS_DANCES[1]!.dancer.z });
    // The answer closed, 5 s before the first beat less the lead.
    expect(dancerGoal(1, view({ wave: wave(['rafael'], 0.2) }), [danced, atChair('huu')])).toMatchObject({ kind: 'home', x: home(1).x, z: home(1).z });
  });

  test('two partners never take the same place', () => {
    const spot = (i: number): ActFriend => ({ id: i ? 'huu' : 'rafael', x: PALAIS_DANCES[i]!.friend.x, z: PALAIS_DANCES[i]!.friend.z });
    const goals = [0, 1].map((i) => dancerGoal(i, view({ wave: wave(['rafael', 'huu'], -2) }), [spot(1), spot(0)]));
    expect(goals[0]!.x).not.toBeCloseTo(goals[1]!.x);
  });

  test('nobody walks through the table or its chairs', () => {
    const [north, south] = [{ x: -3.3, z: -3.2 }, { x: 0.5, z: 4.9 }];
    for (const [a, b] of [[north, south], [south, north], [south, { x: -1.5, z: 4.9 }], [PALAIS_ASK.waiter, south]] as const) {
      let [x, z] = [a.x, a.z];
      for (const [tx, tz] of way(a, b)) {
        for (let k = 0; k <= 40; k++) {
          const [px, pz] = [x + ((tx - x) * k) / 40, z + ((tz - z) * k) / 40];
          const onTable = Math.abs(px - PALAIS_TABLE.x) < 2.7 && pz > 2.2 && pz < 4.3;
          expect(onTable, `${a.x},${a.z} to ${b.x},${b.z} at ${px},${pz}`).toBe(false);
        }
        [x, z] = [tx, tz];
      }
      expect([x, z]).toEqual([b.x, b.z]);
    }
  });

  test('a tajine before every friend from the meal on, pizza for Nandan, one for Luiz when he came by taxi', () => {
    const friends = [atChair('rafael'), { id: 'nandan' as const, x: 0, z: 0 }];
    expect(foodAt('arrival', friends, true)).toEqual([]);
    const food = foodAt('meal', friends, true);
    expect(food.map((f) => [f.seat, f.kind]).sort()).toEqual([[dinnerSeat('nandan'), 'pizza'], [dinnerSeat('rafael'), 'tajine'], [PALAIS_LUIZ.seat, 'tajine']].sort());
    expect(foodAt('board', friends, false)).toHaveLength(2);
  });
});
