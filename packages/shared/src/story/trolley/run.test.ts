import { describe, expect, test } from 'vitest';
import type { CharacterId } from '../../characters';
import { TICK_DT } from '../../constants';
import { NAUSEA_START, PUSHER_BACK, STAFF_OPEN_ALONE_SECONDS, STAND_GAP, TROLLEY_END, TROLLEY_HALF_LENGTH, TROLLEY_START } from './constants';
import { LANE_BOTTLES, LANE_OBSTACLES, LANE_TOILETS, floorAt } from './lane';
import { frontStop, newRun, runView, stepRun, type Run, type RunEffect, type RunFriend } from './run';

const HUU: CharacterId = 'huu';
const NANDAN: CharacterId = 'nandan';
const RAFAEL: CharacterId = 'rafael';
const ALL: CharacterId[] = ['huu', 'nandan', 'rafael', 'alexander', 'sounile', 'luiz'];

const friend = (id: CharacterId, x: number, more: Partial<RunFriend> = {}): RunFriend => ({ id, x, y: floorAt(x), move: 0, use: false, usePressed: false, letGo: false, ...more });

interface Script {
  friends?: () => RunFriend[];
  luiz?: () => { lean: number; usePressed: boolean } | null;
  present?: CharacterId[];
  until?: (run: Run) => boolean;
}
function play(run: Run, seconds: number, script: Script = {}): RunEffect[] {
  const out: RunEffect[] = [];
  for (let t = 0; t < seconds; t += TICK_DT) {
    const friends = script.friends?.() ?? [];
    out.push(...stepRun(run, TICK_DT, { present: script.present ?? ALL, friends, luiz: script.luiz?.() ?? null }));
    if (script.until?.(run)) break;
  }
  return out;
}
const openAll = (run: Run) => LANE_OBSTACLES.forEach((o) => (run.obstacles[o.id]!.open = true));
const kinds = (effects: RunEffect[]) => effects.map((e) => e.kind);
const holding = (run: Run, ...ids: CharacterId[]) => {
  for (const id of ids) stepRun(run, TICK_DT, { present: ALL, friends: [friend(id, run.trolley.x - PUSHER_BACK, { use: true, usePressed: true })], luiz: null });
};
// Lets one press go through, then only holds what `more` says.
const pushing = (run: Run, ids: CharacterId[], move = 1) => () => ids.map((id) => friend(id, run.trolley.x - PUSHER_BACK, { move }));

describe('pushing', () => {
  test('use near the handle takes it, use again lets go', () => {
    const run = newRun({ seed: 1, present: 6 });
    stepRun(run, TICK_DT, { present: ALL, friends: [friend(HUU, run.trolley.x - 6, { usePressed: true })], luiz: null });
    expect(run.pushers).toEqual([]);
    holding(run, HUU);
    expect(run.pushers).toEqual([HUU]);
    holding(run, HUU);
    expect(run.pushers).toEqual([]);
  });

  test('a jump lets go, and a friend who has left the game no longer pushes', () => {
    const run = newRun({ seed: 1, present: 6 });
    holding(run, HUU);
    play(run, 0.1, { friends: () => [friend(HUU, 6, { letGo: true })] });
    expect(run.pushers).toEqual([]);
    holding(run, NANDAN);
    play(run, 0.1);
    expect(run.pushers).toEqual([]);
  });

  test('one goes at 2.5 m/s, two at 3.2, a third adds nothing', () => {
    const speedOf = (ids: CharacterId[]) => {
      const run = newRun({ seed: 1, present: 6 });
      openAll(run);
      run.trolley.x = 48;
      for (const id of ids) run.pushers.push(id);
      play(run, 2, { friends: pushing(run, ids) });
      return run.trolley.speed;
    };
    expect(speedOf([HUU])).toBeCloseTo(2.5);
    expect(speedOf([HUU, NANDAN])).toBeCloseTo(3.2);
    expect(speedOf([HUU, NANDAN, RAFAEL])).toBeCloseTo(3.2);
  });

  test('on a slope one goes at half speed and two at full speed', () => {
    for (const [ids, speed] of [[[HUU], 1.25], [[HUU, NANDAN], 3.2]] as const) {
      const run = newRun({ seed: 1, present: 6 });
      openAll(run);
      run.trolley.x = 255;
      run.pushers.push(...ids);
      play(run, 2, { friends: pushing(run, [...ids]) });
      expect(run.trolley.speed).toBeCloseTo(speed);
    }
  });

  test('friends who pull against each other go nowhere; one alone can pull back', () => {
    const run = newRun({ seed: 1, present: 6 });
    run.trolley.x = 60;
    openAll(run);
    run.pushers.push(HUU, NANDAN);
    play(run, 1, { friends: () => [friend(HUU, 58, { move: 1 }), friend(NANDAN, 58, { move: -1 })] });
    expect(run.trolley.x).toBeCloseTo(60);
    play(run, 2, { friends: () => [friend(HUU, 58, { move: -1 }), friend(NANDAN, 58)] });
    expect(run.trolley.speed).toBeCloseTo(-2.5);
  });

  test('a trolley nobody holds stays where it is, on a slope too', () => {
    const run = newRun({ seed: 1, present: 6 });
    openAll(run);
    run.trolley.x = 270;
    play(run, 10);
    expect(run.trolley.x).toBe(270);
  });

  test('belts turned round and walkways carry a trolley that is pushed', () => {
    for (const [x, speed] of [[128, 4.5], [185, 3.5]] as const) {
      const run = newRun({ seed: 1, present: 6 });
      openAll(run);
      run.trolley.x = x;
      run.pushers.push(HUU);
      play(run, 1.6, { friends: pushing(run, [HUU]) });
      expect(run.trolley.speed).toBeCloseTo(speed);
    }
  });
});

describe('the obstacles', () => {
  test('the trolley stops before the first closed one and leaves room for a friend', () => {
    const run = newRun({ seed: 1, present: 6 });
    run.trolley.x = 30;
    run.pushers.push(HUU);
    play(run, 8, { friends: pushing(run, [HUU]) });
    expect(run.trolley.x).toBeCloseTo(36 - STAND_GAP - TROLLEY_HALF_LENGTH);
    expect(run.trolley.speed).toBe(0);
  });

  test('a lever, a switch and a button take one press from beside them', () => {
    for (const id of ['ramp', 'belts', 'shutter-1', 'shutter-2', 'shutter-3']) {
      const run = newRun({ seed: 1, present: 6 });
      const o = LANE_OBSTACLES.find((v) => v.id === id)!;
      run.trolley.x = o.x0 - 10;
      play(run, 0.05, { friends: () => [friend(HUU, o.control - 3, { usePressed: true })] });
      expect(run.obstacles[id]!.open).toBe(false);
      const effects = play(run, 0.01, { friends: () => [friend(HUU, o.control, { usePressed: true })] });
      expect(run.obstacles[id]!.open).toBe(true);
      expect(effects).toContainEqual({ kind: 'opened', obstacle: id, by: HUU });
    }
  });

  test('a tower takes 1.5 s of pushing, from its far side only', () => {
    const run = newRun({ seed: 1, present: 6 });
    run.trolley.x = 60;
    play(run, 3, { friends: () => [friend(HUU, 64.4, { use: true })] });
    expect(run.obstacles['tower-1']!.open).toBe(false);
    play(run, 1.4, { friends: () => [friend(HUU, 69.7, { use: true })] });
    expect(run.obstacles['tower-1']!.open).toBe(false);
    play(run, 0.2, { friends: () => [friend(HUU, 69.7, { use: true })] });
    expect(run.obstacles['tower-1']!.open).toBe(true);
  });

  test('a push that is broken off starts again', () => {
    const run = newRun({ seed: 1, present: 6 });
    run.trolley.x = 60;
    play(run, 1.2, { friends: () => [friend(HUU, 69.7, { use: true })] });
    play(run, 2, { friends: () => [friend(HUU, 69.7)] });
    play(run, 0.6, { friends: () => [friend(HUU, 69.7, { use: true })] });
    expect(run.obstacles['tower-1']!.open).toBe(false);
  });

  test('the suitcases roll down when somebody enters the bridge, and are pushed aside from either side', () => {
    const run = newRun({ seed: 1, present: 6 });
    openAll(run);
    for (const o of LANE_OBSTACLES) if (o.kind === 'case') run.obstacles[o.id]!.open = false;
    run.trolley.x = 200;
    play(run, 5, { friends: () => [friend(HUU, 240)] });
    expect(run.cases['case-1']!.x).toBe(292);
    play(run, 1, { friends: () => [friend(HUU, 246)] });
    expect(run.cases['case-1']!.x).toBeLessThan(292);
    play(run, 30, { friends: () => [friend(HUU, 246)] });
    expect(['case-1', 'case-2', 'case-3', 'case-4'].map((id) => run.cases[id]!.x)).toEqual([258, 265, 272, 279]);
    play(run, 0.7, { friends: () => [friend(HUU, 257.2, { use: true })] });
    expect(run.obstacles['case-1']!.open).toBe(true);
    play(run, 0.7, { friends: () => [friend(HUU, 265.8, { use: true })] });
    expect(run.obstacles['case-2']!.open).toBe(true);
  });

  test('a suitcase that rolls into the trolley is one bump and stops there', () => {
    const run = newRun({ seed: 1, present: 6 });
    openAll(run);
    run.obstacles['case-1']!.open = false;
    run.trolley.x = 262;
    const effects = play(run, 30, { friends: () => [friend(HUU, 246)] });
    expect(kinds(effects).filter((k) => k === 'bump')).toHaveLength(1);
    expect(run.cases['case-1']!.x).toBeCloseTo(262 + TROLLEY_HALF_LENGTH + STAND_GAP + 0.2);
    expect(run.trolley.x).toBeLessThanOrEqual(frontStop(run) - TROLLEY_HALF_LENGTH + 1e-9);
  });

  test('a trolley pushed into suitcases still rolling: one bump for the first, the others stop one behind the other', () => {
    const FLOOR_BUMP = 250;
    for (let start = 238; start < 242; start += 0.21) {
      const run = newRun({ seed: 1, present: 6 });
      openAll(run);
      for (const id of ['case-1', 'case-2', 'case-3', 'case-4']) run.obstacles[id]!.open = false;
      run.trolley.x = start;
      run.pushers.push(HUU, NANDAN);
      const effects = play(run, 30, { friends: pushing(run, [HUU, NANDAN]) });
      expect(kinds(effects).filter((k) => k === 'bump' || k === 'hardStop'), `from ${start}`).toEqual(run.trolley.x > FLOOR_BUMP ? ['bump', 'bump'] : ['bump']);
      const at = ['case-1', 'case-2', 'case-3', 'case-4'].map((id) => run.cases[id]!.x);
      for (let i = 1; i < 4; i++) expect(at[i]! - at[i - 1]!).toBeGreaterThanOrEqual(1.5);
    }
  });

  test('a suitcase that hits the trolley and a hard stop both shake Luiz', () => {
    const rolled = newRun({ seed: 1, present: 6 });
    openAll(rolled);
    rolled.obstacles['case-1']!.open = false;
    rolled.trolley.x = 262;
    play(rolled, 30, { friends: () => [friend(HUU, 246)], until: (run) => !run.cases['case-1']!.rolling });
    expect(Math.abs(rolled.balance.rate)).toBeGreaterThan(0.3);

    const stopped = newRun({ seed: 1, present: 6 });
    stopped.trolley.x = 30;
    stopped.pushers.push(HUU, NANDAN);
    let before = 0;
    play(stopped, 10, {
      friends: () => {
        before = stopped.balance.rate;
        return pushing(stopped, [HUU, NANDAN])();
      },
      until: (run) => run.trolley.x > 34.4 && run.trolley.speed === 0,
    });
    expect(Math.abs(stopped.balance.rate - before)).toBeGreaterThan(0.5);
  });

  test('the 45 s go on when the trolley backs off', () => {
    const run = newRun({ seed: 1, present: 6 });
    run.trolley.x = 36 - STAND_GAP - TROLLEY_HALF_LENGTH;
    play(run, 30);
    run.trolley.x = 25;
    expect(play(run, 14)).not.toContainEqual({ kind: 'opened', obstacle: 'ramp', by: 'staff' });
    expect(play(run, 1.2)).toContainEqual({ kind: 'opened', obstacle: 'ramp', by: 'staff' });
  });

  test('a trolley still held slows down as gently as it speeds up', () => {
    const run = newRun({ seed: 1, present: 6 });
    openAll(run);
    run.trolley.x = 48;
    run.trolley.speed = 2.5;
    run.pushers.push(HUU);
    play(run, 0.5, { friends: pushing(run, [HUU], 0) });
    expect(run.trolley.speed).toBeCloseTo(1, 1);
  });

  test('the trolley lies on the side it fell to', () => {
    for (const side of [-1, 1]) {
      const run = newRun({ seed: 1, present: 6 });
      run.balance = { tilt: 0.99 * side, rate: 2 * side };
      play(run, 0.5, { luiz: () => ({ lean: side, usePressed: false }) });
      expect(runView(run)).toMatchObject({ tipped: true, tilt: side });
      play(run, 3);
      expect(runView(run)).toMatchObject({ tipped: false });
      expect(Math.abs(runView(run).tilt)).toBeLessThan(0.5);
    }
  });

  test('the staff open what is still closed 45 s after the trolley got there', () => {
    const run = newRun({ seed: 1, present: 6 });
    run.trolley.x = 36 - STAND_GAP - TROLLEY_HALF_LENGTH;
    expect(play(run, 44)).not.toContainEqual({ kind: 'opened', obstacle: 'ramp', by: 'staff' });
    expect(play(run, 1.2)).toContainEqual({ kind: 'opened', obstacle: 'ramp', by: 'staff' });
  });
});

describe('Luiz', () => {
  test('a bump makes him 10 greener, once each time it is crossed', () => {
    const run = newRun({ seed: 1, present: 6 });
    run.trolley.x = 29;
    run.pushers.push(HUU);
    const effects = play(run, 1.5, { friends: pushing(run, [HUU]) });
    expect(kinds(effects)).toEqual(['bump']);
    expect(run.nausea).toBe(NAUSEA_START + 10);
  });

  test('5 s of smooth pushing take 5 away', () => {
    const run = newRun({ seed: 1, present: 6 });
    openAll(run);
    run.trolley.x = 60;
    run.pushers.push(HUU);
    play(run, 5.2, { friends: pushing(run, [HUU]) });
    expect(run.nausea).toBe(NAUSEA_START - 5);
  });

  test('letting go at full speed, or running into something closed, is a hard stop', () => {
    const run = newRun({ seed: 1, present: 6 });
    run.trolley.x = 15;
    run.pushers.push(HUU);
    play(run, 2, { friends: pushing(run, [HUU]) });
    expect(kinds(play(run, 1, { friends: () => [friend(HUU, 13, { letGo: true })] }))).toEqual(['hardStop']);
    expect(run.nausea).toBe(NAUSEA_START + 10);
    run.obstacles.ramp!.open = true;
    run.trolley.x = 56;
    run.pushers.push(HUU, NANDAN);
    expect(kinds(play(run, 4, { friends: pushing(run, [HUU, NANDAN]) }))).toEqual(['bump', 'hardStop']);
  });

  test('walking on slowly to a stop is not a hard stop', () => {
    const run = newRun({ seed: 1, present: 6 });
    run.trolley.x = 15;
    run.pushers.push(HUU);
    play(run, 2, { friends: pushing(run, [HUU]) });
    expect(play(run, 3, { friends: () => [friend(HUU, 13)] })).toEqual([]);
    expect(run.trolley.speed).toBe(0);
  });

  test('a trolley that tips over costs 30 and 3 s, in which nobody can push', () => {
    const run = newRun({ seed: 1, present: 6 });
    openAll(run);
    run.trolley.x = 60;
    run.pushers.push(HUU);
    const wild = () => ({ lean: 1, usePressed: false });
    const tipped = play(run, 10, { friends: pushing(run, [HUU]), luiz: wild, until: (r) => r.tipped > 0 });
    expect(kinds(tipped)).toContain('tip');
    expect(run.nausea).toBe(NAUSEA_START + 30);
    const at = run.trolley.x;
    play(run, 2.9, { friends: pushing(run, [HUU]), luiz: wild });
    expect(run.trolley.x).toBe(at);
    expect(kinds(play(run, 0.3, { friends: pushing(run, [HUU]), luiz: wild }))).toContain('upright');
  });

  test('a friend picks up one bottle by touching it and hands it over', () => {
    const run = newRun({ seed: 1, present: 6 });
    const [low, high] = [LANE_BOTTLES[0]!, LANE_BOTTLES[1]!];
    play(run, 0.1, { friends: () => [friend(HUU, low.x, { y: low.y })] });
    expect(run.carrying[HUU]).toBe(low.id);
    play(run, 0.1, { friends: () => [friend(HUU, high.x, { y: high.y })] });
    expect(run.bottles).toContain(high.id);
    const effects = play(run, 0.01, { friends: () => [friend(HUU, run.trolley.x - 1.2, { usePressed: true })] });
    expect(effects).toEqual([{ kind: 'drink', by: HUU }]);
    expect(run.nausea).toBe(NAUSEA_START - 25);
    expect(run.carrying[HUU]).toBeUndefined();
    expect(run.pushers).toEqual([]);
  });

  test('a bottle passed under is not picked up, and one carried by somebody who leaves is back in its place', () => {
    const run = newRun({ seed: 1, present: 6 });
    const high = LANE_BOTTLES[1]!;
    play(run, 0.1, { friends: () => [friend(HUU, high.x)] });
    expect(run.carrying[HUU]).toBeUndefined();
    play(run, 0.1, { friends: () => [friend(HUU, high.x, { y: high.y })] });
    play(run, 0.1);
    expect(run.bottles).toContain(high.id);
  });

  test("Luiz's player takes the bottle he passes; his figure does not", () => {
    const run = newRun({ seed: 1, present: 6 });
    run.trolley.x = LANE_BOTTLES[0]!.x;
    play(run, 1);
    expect(run.nausea).toBe(NAUSEA_START);
    expect(play(run, 0.01, { luiz: () => ({ lean: 0, usePressed: true }) })).toEqual([{ kind: 'drink', by: 'luiz' }]);
    expect(run.bottles).not.toContain(LANE_BOTTLES[0]!.id);
  });
});

describe('the toilet', () => {
  const urgent = (x: number) => {
    const run = newRun({ seed: 1, present: 6 });
    run.trolley.x = x;
    run.nausea = 95;
    run.pushers.push(HUU);
    return run;
  };

  test('at 100 the nearest door lights up, behind the trolley too', () => {
    const run = urgent(29);
    const effects = play(run, 1, { friends: pushing(run, [HUU]) });
    expect(effects).toContainEqual({ kind: 'urgent', toilet: LANE_TOILETS[0]!.id });
    expect(runView(run).toilet).toBe(LANE_TOILETS[0]!.id);
  });

  test('a door cut off by something closed is not the one', () => {
    const run = urgent(110);
    run.nausea = 100;
    for (const id of ['ramp', 'tower-1', 'tower-2']) run.obstacles[id]!.open = true;
    play(run, 0.1);
    expect(runView(run).toilet).toBe('toilet-3');
    run.trolley.x = 88;
    run.obstacles['tower-2']!.open = false;
    play(run, 0.1);
    expect(runView(run).toilet).toBe('toilet-2');
  });

  test('he goes in for 8 s, is back at 30 and complains about the paper', () => {
    const run = urgent(29);
    play(run, 1, { friends: pushing(run, [HUU]) });
    const way = { friends: pushing(run, [HUU], -1) };
    expect(kinds(play(run, 8, { ...way, until: (r) => r.inside > 0 }))).toContain('inside');
    const at = run.trolley.x;
    expect(Math.abs(at - LANE_TOILETS[0]!.x)).toBeLessThanOrEqual(1.5);
    expect(kinds(play(run, 7.9, way))).toEqual([]);
    expect(run.trolley.x).toBe(at);
    expect(play(run, 0.2)).toContainEqual({ kind: 'paper' });
    expect(run.nausea).toBe(NAUSEA_START);
    expect(runView(run).toilet).toBeNull();
  });

  test('water no longer helps once he must go', () => {
    const run = urgent(29);
    play(run, 1, { friends: pushing(run, [HUU]) });
    run.carrying[NANDAN] = LANE_BOTTLES[0]!.id;
    run.bottles = run.bottles.filter((b) => b !== LANE_BOTTLES[0]!.id);
    play(run, 0.01, { friends: () => [friend(NANDAN, run.trolley.x, { usePressed: true })] });
    expect(run.nausea).toBe(100);
    expect(run.carrying[NANDAN]).toBe(LANE_BOTTLES[0]!.id);
  });
});

describe('the clock and the end', () => {
  const arrived = (run: Run, ids: CharacterId[]) => () => ids.map((id) => friend(id, 292));

  test('ends when the trolley and every present friend are at the door, on time or late', () => {
    for (const [time, onTime] of [[100, true], [239, true], [250, false]] as const) {
      const run = newRun({ seed: 1, present: 6 });
      openAll(run);
      run.time = time;
      run.trolley.x = TROLLEY_END;
      const others = ALL.filter((id) => id !== 'luiz');
      expect(play(run, 0.2, { friends: () => [...arrived(run, others.slice(1))(), friend(others[0]!, 270)] }).filter((e) => e.kind === 'done')).toEqual([]);
      expect(play(run, 0.2, { friends: arrived(run, others) }).filter((e) => e.kind === 'done')).toEqual([{ kind: 'done', onTime, happiness: onTime ? 5 : 0 }]);
      expect(play(run, 5, { friends: arrived(run, others) })).toEqual([]);
    }
  });

  test('a group that shrinks to two gets the 5 minutes and keeps them', () => {
    const run = newRun({ seed: 1, present: 6 });
    expect(run.limit).toBe(240);
    play(run, 0.1, { present: ['huu', 'luiz'] });
    expect(run.limit).toBe(300);
    play(run, 0.1);
    expect(run.limit).toBe(300);
  });

  test('three minutes after departure the staff open everything and push to the plane, whoever is there', () => {
    const run = newRun({ seed: 1, present: 6 });
    const effects = play(run, 600, { friends: () => [friend(HUU, 20)], until: (r) => r.done });
    expect(run.done).toBe(true);
    expect(run.time).toBeGreaterThan(420);
    expect(run.time).toBeLessThan(530);
    expect(effects.filter((e) => e.kind === 'staffPush')).toHaveLength(1);
    expect(effects.at(-1)).toEqual({ kind: 'done', onTime: false, happiness: 0 });
    expect(effects.filter((e) => e.kind === 'call').map((e) => (e as { left: number }).left).slice(0, 5)).toEqual([120, 60, 30, 0, -30]);
  });

  test('a friend far from the trolley, or fallen, is back beside it after 2 s', () => {
    const run = newRun({ seed: 1, present: 6 });
    expect(play(run, 1.9, { friends: () => [friend(HUU, TROLLEY_START + 61)] })).toEqual([]);
    const [back] = play(run, 0.2, { friends: () => [friend(HUU, TROLLEY_START + 61)] });
    expect(back).toMatchObject({ kind: 'return', id: HUU });
    expect(Math.abs((back as { x: number }).x - run.trolley.x)).toBeLessThan(3);
    expect(kinds(play(run, 2.1, { friends: () => [friend(NANDAN, 10, { y: -4 })] }))).toEqual(['return']);
  });
});

describe('Luiz alone', () => {
  const alone = { present: ['luiz'] as CharacterId[] };

  test('a member of staff pushes him, and he opens the lever himself', () => {
    const run = newRun({ seed: 1, present: 1 });
    play(run, 20, { ...alone, luiz: () => ({ lean: 0, usePressed: false }) });
    expect(run.obstacles.ramp!.open).toBe(false);
    expect(run.trolley.x).toBeCloseTo(36 - STAND_GAP - TROLLEY_HALF_LENGTH);
    expect(play(run, 0.01, { ...alone, luiz: () => ({ lean: 0, usePressed: true }) })).toContainEqual({ kind: 'opened', obstacle: 'ramp', by: 'luiz' });
  });

  test('the staff push the towers aside after 5 s', () => {
    const run = newRun({ seed: 1, present: 1 });
    run.obstacles.ramp!.open = true;
    run.trolley.x = 63.4;
    const effects = play(run, STAFF_OPEN_ALONE_SECONDS + 1, { ...alone, luiz: () => ({ lean: 0, usePressed: true }) });
    expect(effects).toContainEqual({ kind: 'opened', obstacle: 'tower-1', by: 'staff' });
  });

  test('the staff take him to the toilet when he must go', () => {
    const run = newRun({ seed: 1, present: 1 });
    run.trolley.x = 30;
    run.nausea = 100;
    expect(kinds(play(run, 10, { ...alone, luiz: () => ({ lean: 0, usePressed: false }) }))).toContain('inside');
  });
});

test('the same seed and the same inputs give the same run', () => {
  const runs = [1, 2].map(() => {
    const run = newRun({ seed: 7, present: 6 });
    run.pushers.push(HUU);
    play(run, 20, { friends: pushing(run, [HUU]) });
    return JSON.stringify(runView(run));
  });
  expect(runs[0]).toBe(runs[1]);
});
