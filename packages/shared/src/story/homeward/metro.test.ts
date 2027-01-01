import { describe, expect, it } from 'vitest';
import { CHARACTER_IDS, type CharacterId } from '../../characters';
import { METRO_GRACE_SECONDS } from './constants';
import { canMeet, joinMetro, LAST_PHRASES, lastWord, leaveTrain, metroView, newMetro, quitMetro, stepMetro, type Metro } from './metro';
import type { MetroEffect } from './types';

const all = [...CHARACTER_IDS];
const DT = 0.1;
function ride(metro: Metro, goes = false) {
  const effects: (MetroEffect & { at: number })[] = [];
  for (let i = 0; i < 3000 && metroView(metro).phase !== 'done'; i++) {
    const current = metroView(metro).current;
    if (goes && current) leaveTrain(metro, current);
    for (const e of stepMetro(metro, DT)) effects.push({ ...e, at: (i + 1) * DT });
  }
  const of = <K extends MetroEffect['kind']>(kind: K) => effects.filter((e): e is Extract<MetroEffect, { kind: K }> & { at: number } => e.kind === kind);
  return { effects, of, order: of('arrive').map((e) => e.id) };
}
const current = (metro: Metro) => metroView(metro).current!;
const start = (present: CharacterId[] = all, seed = 1) => newMetro({ seed, present });

describe('line 14', () => {
  it('lets Luiz out first, then Huu, and the others by the seed, telling nobody', () => {
    const orders = [1, 2, 3, 4].map((seed) => ride(start(all, seed)).order);
    for (const order of orders) {
      expect(order.slice(0, 2)).toEqual(['luiz', 'huu']);
      expect([...order].sort()).toEqual([...all].sort());
    }
    expect(new Set(orders.map(String)).size).toBeGreaterThan(1);
    expect(ride(start(all, 2)).order).toEqual(orders[1]);
    const view = JSON.stringify(metroView(start()));
    for (const key of ['seed', 'queue', 'order']) expect(view).not.toContain(key);
  });

  it('opens at 10 s and every 24 s, and walks out who does not go', () => {
    const run = ride(start());
    run.of('arrive').forEach((e, i) => expect(e.at).toBeCloseTo(10 + 24 * i, 0));
    expect(run.of('out').every((e) => e.walked)).toBe(true);
    expect(run.of('out')[0]!.at).toBeCloseTo(27, 0);
    expect(run.of('cut')[0]!.at).toBeCloseTo(28, 0);
    expect(run.of('done')).toHaveLength(1);
    expect(run.of('instruments').map((e) => e.left)).toEqual([4, 3, 2, 1, 0, 0]);
  });

  it('lets only the lit friend go, and keeps the next stop on time', () => {
    const metro = start();
    expect(leaveTrain(metro, 'luiz')).toBe(false);
    stepMetro(metro, 10);
    expect(current(metro)).toBe('luiz');
    expect(leaveTrain(metro, 'huu')).toBe(false);
    stepMetro(metro, 1);
    expect(leaveTrain(metro, 'luiz')).toBe(true);
    expect(leaveTrain(metro, 'luiz')).toBe(false);
    expect(metroView(metro)).toMatchObject({ phase: 'walking', current: 'luiz', left: 0 });
    expect(metroView(metro).aboard).toContain('luiz');
    expect(stepMetro(metro, 2)).toEqual([{ kind: 'out', id: 'luiz', walked: false }]);
    expect(metroView(metro).aboard).not.toContain('luiz');
    expect(stepMetro(metro, 1).map((e) => e.kind)).toEqual(['cut', 'instruments']);
    expect(stepMetro(metro, 19.9)).toEqual([]);
    expect(stepMetro(metro, 0.1)).toMatchObject([{ kind: 'arrive' }]);
  });

  it('cuts him off once the doors have closed, for good', () => {
    const metro = start(['luiz', 'huu', 'nandan']);
    expect(canMeet(metro, 'luiz', 'huu')).toBe(true);
    expect(canMeet(metro, 'huu', 'huu')).toBe(true);
    expect(canMeet(metro, 'huu', 'rafael')).toBe(false);
    stepMetro(metro, 27.5);
    expect(metroView(metro).phase).toBe('closing');
    expect(canMeet(metro, 'luiz', 'huu')).toBe(true);
    stepMetro(metro, 0.5);
    expect(canMeet(metro, 'luiz', 'huu')).toBe(false);
    expect(canMeet(metro, 'huu', 'luiz')).toBe(false);
    expect(canMeet(metro, 'luiz', 'luiz')).toBe(false);
    expect(canMeet(metro, 'huu', 'nandan')).toBe(true);
    expect(joinMetro(metro, 'luiz')).toBe('street');
    quitMetro(metro, 'luiz');
    expect(joinMetro(metro, 'luiz')).toBe('street');
    expect(canMeet(metro, 'luiz', 'huu')).toBe(false);
  });

  it('keeps the last word of the lit friend while the doors are open', () => {
    const metro = start(['luiz', 'huu']);
    expect(lastWord(metro, 'luiz', { kind: 'emote', emote: 'wave' })).toBe(false);
    stepMetro(metro, 10);
    expect(lastWord(metro, 'huu', { kind: 'emote', emote: 'wave' })).toBe(false);
    for (const bad of [{ kind: 'emote', emote: 'moon' }, { kind: 'chat', text: '   ' }, { kind: 'chat', text: 'x'.repeat(121) }, { kind: 'shout', text: 'a' }, { kind: 'phrase', text: 5 }, null]) {
      expect(lastWord(metro, 'luiz', bad as never)).toBe(false);
    }
    expect(lastWord(metro, 'luiz', { kind: 'emote', emote: 'wave' })).toBe(true);
    expect(lastWord(metro, 'luiz', { kind: 'chat', text: `  ${'x'.repeat(120)} ` })).toBe(true);
    expect(metroView(metro).lastWord).toEqual({ kind: 'chat', text: 'x'.repeat(120) });
    leaveTrain(metro, 'luiz');
    expect(lastWord(metro, 'luiz', { kind: 'phrase', text: LAST_PHRASES.luiz })).toBe(true);
    stepMetro(metro, 2);
    expect(lastWord(metro, 'luiz', { kind: 'emote', emote: 'dab' })).toBe(false);
    expect(metroView(metro).lastWord).toEqual({ kind: 'phrase', text: LAST_PHRASES.luiz });
    stepMetro(metro, 1);
    expect(metroView(metro).lastWord).toBeNull();
  });

  it('has a warm goodbye for each', () => {
    for (const id of all) expect(LAST_PHRASES[id].length).toBeGreaterThan(0);
    expect(LAST_PHRASES.huu).toBe('Le mal est fait.');
  });

  it('plays one instrument fewer than the friends aboard, five at most', () => {
    expect(metroView(start()).instruments).toBe(5);
    expect(metroView(start(['huu', 'luiz'])).instruments).toBe(1);
    expect(metroView(start(['huu'])).instruments).toBe(0);
    expect(metroView(start([])).instruments).toBe(0);
  });

  it('drops the stop of who disconnects before it', () => {
    const metro = start(['luiz', 'huu', 'nandan']);
    quitMetro(metro, 'huu');
    expect(metroView(metro).stopsTotal).toBe(2);
    expect(canMeet(metro, 'huu', 'luiz')).toBe(false);
    expect(ride(metro).order).toEqual(['luiz', 'nandan']);
  });

  it('closes at once on who disconnects at their stop', () => {
    for (const before of [0, 1]) {
      const metro = start(['luiz', 'huu']);
      stepMetro(metro, 10);
      if (before) leaveTrain(metro, 'luiz');
      quitMetro(metro, 'luiz');
      expect(canMeet(metro, 'luiz', 'huu')).toBe(false);
      expect(joinMetro(metro, 'luiz')).toBe('street');
      expect(stepMetro(metro, 0)).toEqual([]);
      expect(stepMetro(metro, DT).map((e) => e.kind)).toEqual(['cut', 'instruments']);
      expect(metroView(metro)).toMatchObject({ phase: 'ride', current: null, stopsDone: 1, stopsTotal: 2 });
      expect(ride(metro).order).toEqual(['huu']);
    }
  });

  it('keeps the place of who comes back before the stop', () => {
    const plain = ride(start(all, 4)).order;
    const metro = start(all, 4);
    stepMetro(metro, 10);
    for (const id of plain.slice(1)) quitMetro(metro, id);
    quitMetro(metro, 'sounile');
    expect(metroView(metro).stopsTotal).toBe(1);
    for (const id of plain.slice(1)) expect(joinMetro(metro, id)).toBe('train');
    expect(metroView(metro).stopsTotal).toBe(6);
    expect(ride(metro).order).toEqual(plain.slice(1));
  });

  it('gives the stop of who is away to the next one aboard, and a new place afterwards', () => {
    const places = new Set<number>();
    for (let seed = 0; seed < 40; seed++) {
      const metro = start(all, seed);
      const plain = ride(start(all, seed)).order;
      const gone = plain[2]!;
      stepMetro(metro, 40);
      quitMetro(metro, gone);
      expect(stepMetro(metro, 18).filter((e) => e.kind === 'arrive')).toEqual([{ kind: 'arrive', id: plain[3] }]);
      expect(joinMetro(metro, gone)).toBe('train');
      const rest = ride(metro).order;
      expect([...rest].sort()).toEqual([gone, ...plain.slice(4)].sort());
      places.add(rest.indexOf(gone));
    }
    expect(places.size).toBe(3);
  });

  it('seats a newcomer: Luiz first, Huu first after Luiz, others never before them', () => {
    const luiz = start(['huu', 'nandan', 'rafael']);
    joinMetro(luiz, 'luiz');
    expect(ride(luiz).order.slice(0, 2)).toEqual(['luiz', 'huu']);
    const huu = start(['luiz', 'nandan', 'rafael']);
    joinMetro(huu, 'huu');
    expect(ride(huu).order.slice(0, 2)).toEqual(['luiz', 'huu']);
    const late = start(['luiz', 'nandan', 'rafael']);
    stepMetro(late, 10);
    joinMetro(late, 'huu');
    expect(ride(late).order[0]).toBe('huu');
    for (let seed = 0; seed < 40; seed++) {
      const metro = start(['luiz', 'huu', 'nandan'], seed);
      joinMetro(metro, 'rafael');
      expect(ride(metro).order.slice(0, 2)).toEqual(['luiz', 'huu']);
    }
  });

  it('waits 30 s for the last ones who disconnect, and 10 s after a return before the next stop', () => {
    expect(METRO_GRACE_SECONDS).toBe(30);
    const metro = start(['luiz', 'huu']);
    stepMetro(metro, 5);
    quitMetro(metro, 'luiz');
    quitMetro(metro, 'huu');
    expect(stepMetro(metro, 29.9)).toEqual([]);
    expect(metroView(metro)).toMatchObject({ phase: 'ride', aboard: [], stopsTotal: 0 });
    expect(joinMetro(metro, 'nandan')).toBe('street');
    expect(joinMetro(metro, 'huu')).toBe('train');
    expect(stepMetro(metro, 9.9)).toEqual([]);
    expect(stepMetro(metro, 0.1)).toEqual([{ kind: 'arrive', id: 'huu' }]);
    const lost = start(['luiz', 'huu']);
    quitMetro(lost, 'luiz');
    quitMetro(lost, 'huu');
    expect(stepMetro(lost, 29.9)).toEqual([]);
    expect(stepMetro(lost, 0.1)).toEqual([{ kind: 'done' }]);
    expect(joinMetro(lost, 'huu')).toBe('street');
  });

  it('waits when the one at the doors disconnects and only the away are left', () => {
    const metro = start(['luiz', 'huu']);
    stepMetro(metro, 10);
    quitMetro(metro, 'huu');
    quitMetro(metro, 'luiz');
    expect(stepMetro(metro, DT).map((e) => e.kind)).toEqual(['cut', 'instruments']);
    expect(joinMetro(metro, 'luiz')).toBe('street');
    expect(joinMetro(metro, 'huu')).toBe('train');
    expect(ride(metro).order).toEqual(['huu']);
  });

  it('waits for those away when the last one aboard gets off, and gives a returner the stop', () => {
    const back = () => {
      const metro = start(['luiz', 'huu']);
      stepMetro(metro, 10);
      quitMetro(metro, 'huu');
      stepMetro(metro, 17.5);
      expect(metroView(metro).phase).toBe('closing');
      return metro;
    };
    const early = back();
    expect(joinMetro(early, 'huu')).toBe('train');
    expect(ride(early).order).toEqual(['huu']);
    const later = back();
    expect(stepMetro(later, 0.5).map((e) => e.kind)).toEqual(['cut', 'instruments']);
    stepMetro(later, 20);
    expect(joinMetro(later, 'nandan')).toBe('street');
    expect(joinMetro(later, 'huu')).toBe('train');
    expect(ride(later).order).toEqual(['huu']);
    const never = back();
    stepMetro(never, 0.5);
    expect(stepMetro(never, 28.9)).toEqual([]);
    expect(stepMetro(never, 0.1)).toEqual([{ kind: 'done' }]);
    expect(joinMetro(never, 'huu')).toBe('street');
  });

  it('agrees between large and small steps with friends away', () => {
    for (const present of [all, ['luiz', 'huu'] as CharacterId[]]) {
      const make = () => {
        const metro = start(present, 8);
        stepMetro(metro, 12);
        quitMetro(metro, 'huu');
        return metro;
      };
      expect(stepMetro(make(), 1000)).toEqual(ride(make()).effects.map(({ at, ...e }) => (void at, e)));
      const empty = () => {
        const metro = make();
        for (const id of present) if (id !== 'luiz') quitMetro(metro, id);
        quitMetro(metro, 'luiz');
        return metro;
      };
      expect(stepMetro(empty(), 1000)).toEqual(ride(empty()).effects.map(({ at, ...e }) => (void at, e)));
    }
  });

  it('says "street" once the carriage is empty, even while the last one is closing out', () => {
    const open = start(['huu']);
    stepMetro(open, 10);
    expect(joinMetro(open, 'luiz')).toBe('train');
    expect(ride(open).order).toEqual(['luiz']);
    const closing = start(['huu']);
    stepMetro(closing, 27.5);
    expect(joinMetro(closing, 'luiz')).toBe('street');
    const done = ride(start(['huu']));
    expect(done.of('done')).toHaveLength(1);
    const over = start([]);
    expect(joinMetro(over, 'huu')).toBe('street');
  });

  it('never lets back who has walked out, even before the doors close', () => {
    const metro = start(['luiz', 'huu']);
    stepMetro(metro, 27.5);
    expect(metroView(metro).phase).toBe('closing');
    expect(joinMetro(metro, 'luiz')).toBe('street');
    expect(metroView(metro).aboard).toEqual(['huu']);
  });

  it('tells the taxi line without Luiz, one stop when alone', () => {
    expect(metroView(start(['huu'])).taxi).toBe(true);
    expect(metroView(start()).taxi).toBe(false);
    const late = start(['huu', 'nandan']);
    joinMetro(late, 'luiz');
    expect(metroView(late).taxi).toBe(false);
    for (const alone of ['huu', 'luiz'] as const) {
      const run = ride(start([alone]));
      expect(run.order).toEqual([alone]);
      expect(run.effects.map((e) => e.kind)).toEqual(['arrive', 'out', 'cut', 'instruments', 'done']);
    }
  });

  it('is done once, at once with nobody, and when everyone leaves mid-stop', () => {
    const empty = start([]);
    expect(stepMetro(empty, DT)).toEqual([{ kind: 'done' }]);
    expect(stepMetro(empty, 100)).toEqual([]);
    const metro = start(['luiz', 'huu']);
    stepMetro(metro, 12);
    quitMetro(metro, 'huu');
    quitMetro(metro, 'luiz');
    expect(stepMetro(metro, DT).map((e) => e.kind)).toEqual(['cut', 'instruments']);
    expect(stepMetro(metro, 100)).toEqual([{ kind: 'done' }]);
    expect(stepMetro(metro, 100)).toEqual([]);
  });

  it('passes every event in order in a large step, nothing in a step of 0', () => {
    const big = start(all, 5);
    const before = JSON.stringify(big);
    expect(stepMetro(big, 0)).toEqual([]);
    expect(JSON.stringify(big)).toBe(before);
    expect(stepMetro(big, 1000)).toEqual(ride(start(all, 5)).effects.map(({ at, ...e }) => (void at, e)));
  });

  it('is plain JSON', () => {
    const metro = start(all, 3);
    stepMetro(metro, 40);
    const copy = JSON.parse(JSON.stringify(metro)) as Metro;
    expect(copy).toEqual(metro);
    expect(stepMetro(copy, 500)).toEqual(stepMetro(metro, 500));
  });

  it('eases the speed and the doors', () => {
    const metro = start(['luiz', 'huu']);
    expect(metroView(metro).speed).toBe(1);
    stepMetro(metro, 8.5);
    expect(metroView(metro).speed).toBeGreaterThan(0);
    expect(metroView(metro).speed).toBeLessThan(1);
    stepMetro(metro, 1.8);
    expect(metroView(metro)).toMatchObject({ phase: 'open', speed: 0, left: expect.closeTo(14.7) });
    expect(metroView(metro).doors).toBeCloseTo(0.5);
    stepMetro(metro, 0.3);
    expect(metroView(metro).doors).toBe(1);
    stepMetro(metro, 17.4 + 1.5);
    expect(metroView(metro).phase).toBe('ride');
    expect(metroView(metro).speed).toBeCloseTo(0.5);
    stepMetro(metro, 22.5);
    expect(metroView(metro)).toMatchObject({ phase: 'done', speed: 0, doors: 0 });
    stepMetro(metro, 3);
    expect(metroView(metro).speed).toBe(1);
  });
});
