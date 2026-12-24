import { describe, expect, it } from 'vitest';
import type { CharacterId } from '../characters';
import { CHARACTER_IDS } from '../characters';
import { answerInvite, chooseGesture, clapBeat, danceBeat, dinnerScore, dinnerSeat, dinnerTimeline, dinnerView, finaleBeat, newDinner, stepDinner, type Dinner, type DinnerEffect } from './dinner';

const DT = 1 / 60;
const rand = () => 0.3;

function play(present: CharacterId[] = [...CHARACTER_IDS]) {
  const dinner = newDinner(rand);
  const effects: DinnerEffect[] = [];
  let here = present;
  const tick = () => effects.push(...stepDinner(dinner, DT, here));
  const view = () => dinnerView(dinner, here);
  // Steps until the test holds; false after ten minutes.
  const until = (test: () => boolean) => {
    for (let i = 0; i < 36000 && !test(); i++) tick();
    return test();
  };
  const toPart = (part: string) => expect(until(() => view().part === part)).toBe(true);
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds / DT); i++) tick();
  };
  const of = (kind: DinnerEffect['kind']) => effects.filter((e) => e.kind === kind) as { kind: string; id: CharacterId; amount?: number }[];
  return { dinner, effects, of, view, until, toPart, run, tick, set: (ids: CharacterId[]) => (here = ids) };
}
type Play = ReturnType<typeof play>;

// Presses every beat of the running dance or finale on time.
function press(p: Play, kind: 'dance' | 'clap' | 'finale', ids: CharacterId[], count: number) {
  const info = () => (kind === 'finale' ? p.view().finale! : p.view().wave!);
  const sent = new Set<number>();
  p.until(() => {
    const running = info();
    if (!running) return true;
    const beat = Math.round(-running.beatStartIn / running.period);
    if (beat >= 0 && beat < count && !sent.has(beat) && Math.abs(-running.beatStartIn - beat * running.period) < DT) {
      sent.add(beat);
      const by = kind === 'finale' ? finaleBeat : kind === 'dance' ? danceBeat : clapBeat;
      for (const id of ids) by(p.dinner, id, { beat, off: 0 });
    }
    return sent.size >= count;
  });
}

describe('the dinner', () => {
  it('has the parts in order with their lengths, waves by how many are there', () => {
    const six = dinnerTimeline([...CHARACTER_IDS]);
    expect(six.map((p) => [p.part, p.seconds])).toEqual([['arrival', 20], ['meal', 20], ['dances1', 60], ['fire', 25], ['photo', 15], ['dances2', 60], ['candles', 25], ['waiter', 15], ['finale', 40], ['board', 12]]);
    expect(dinnerTimeline(['huu'])[2]!.seconds).toBe(20);
    expect(dinnerTimeline(['huu', 'luiz', 'rafael'])[2]!.seconds).toBe(40);
  });

  it('runs by itself to the end, serving one free meal', () => {
    const p = play();
    expect(p.until(() => p.of('done').length > 0)).toBe(true);
    expect(p.of('meal')).toHaveLength(1);
    expect(p.of('flash')).toHaveLength(1);
    expect(p.of('cake')).toHaveLength(1);
    expect(p.of('board')).toHaveLength(1);
  });

  it('invites everyone once in each dances part, two to a wave', () => {
    for (const n of [1, 3, 6]) {
      const present = CHARACTER_IDS.slice(0, n);
      const p = play([...present]);
      p.until(() => p.view().part === 'fire');
      expect(p.of('invited').map((e) => e.id).sort()).toEqual([...present].sort());
      p.until(() => p.view().part === 'candles');
      expect(p.of('invited')).toHaveLength(2 * n);
    }
  });

  it('takes no answer as a polite refusal: nothing gained, nothing asked', () => {
    const p = play(['huu', 'luiz']);
    p.toPart('dances1');
    p.toPart('fire');
    expect(p.of('happiness')).toEqual([]);
    expect(p.of('tipPaid')).toEqual([]);
    expect(p.view().friends.huu).toMatchObject({ dances: 0, good: 0 });
  });

  it('accepts only an invited friend within 5 s', () => {
    const p = play(['huu', 'luiz', 'rafael']);
    p.toPart('dances1');
    const invited = p.view().wave!.invited;
    const other = (['huu', 'luiz', 'rafael'] as const).find((id) => !invited.includes(id))!;
    answerInvite(p.dinner, other, true);
    p.run(5.1);
    answerInvite(p.dinner, invited[0]!, true);
    expect(p.view().wave!.accepted).toEqual([]);
  });

  it('gives +8, +4 or +1 by the good beats of the dance', () => {
    for (const [hits, gain, good] of [[12, 8, 12], [9, 8, 9], [8, 4, 8], [5, 4, 5], [4, 1, 4], [0, 1, 0]] as const) {
      const p = play(['huu']);
      p.toPart('dances1');
      answerInvite(p.dinner, 'huu', true);
      if (hits) press(p, 'dance', ['huu'], hits);
      p.toPart('fire');
      expect(p.of('happiness'), `${hits}`).toEqual([{ kind: 'happiness', id: 'huu', amount: gain }]);
      expect(p.view().friends.huu).toMatchObject({ dances: 1, good });
    }
  });

  it('adds a good beat for each clapper with 8, at most 3 and never above 12', () => {
    const ids = CHARACTER_IDS.slice(0, 6) as CharacterId[];
    for (const [clappers, hits, clapped, good] of [[1, 4, 8, 5], [4, 4, 12, 7], [4, 11, 12, 12], [2, 4, 7, 4]] as const) {
      const p = play([...ids]);
      p.toPart('dances1');
      const dancer = p.view().wave!.invited[0]!;
      answerInvite(p.dinner, dancer, true);
      const clap = ids.filter((id) => id !== dancer).slice(0, clappers);
      const sent = new Set<string>();
      p.until(() => {
        const wave = p.view().wave!;
        const beat = Math.round(-wave.beatStartIn);
        if (beat >= 0 && beat < 12 && !sent.has(`${beat}`) && Math.abs(-wave.beatStartIn - beat) < DT) {
          sent.add(`${beat}`);
          if (beat < hits) danceBeat(p.dinner, dancer, { beat, off: 0 });
          if (beat < clapped) for (const id of clap) clapBeat(p.dinner, id, { beat, off: 0 });
        }
        return p.of('happiness').length > 0;
      });
      expect(p.view().friends[dancer]!.good, `${clappers} ${hits} ${clapped}`).toBe(good);
    }
  });

  it('counts one hit per beat and believes none that is out of time', () => {
    const p = play(['huu']);
    p.toPart('dances1');
    answerInvite(p.dinner, 'huu', true);
    danceBeat(p.dinner, 'huu', { beat: 11, off: 0 });
    p.run(5.5);
    danceBeat(p.dinner, 'huu', { beat: 0, off: 0 });
    danceBeat(p.dinner, 'huu', { beat: 0, off: 0.1 });
    danceBeat(p.dinner, 'huu', { beat: 1, off: 0.3 });
    danceBeat(p.dinner, 'huu', { beat: 12, off: 0 });
    p.toPart('fire');
    expect(p.view().friends.huu!.good).toBe(1);
  });

  // The first tip window that opens.
  const atTip = (p: Play) => expect(p.until(() => p.view().tip !== undefined)).toBe(true);
  const wrong = (gesture: string) => (gesture === 'menu' ? 'phone' : 'menu');

  it('asks the partner after an accepted dance, and dodges only the right gesture in time', () => {
    for (const [right, took, delay, paid] of [[true, 1.5, 0, false], [true, 1.6, 0, true], [false, 1, 0, true], [true, 1, 2.6, true], [true, 1, 2.4, false]] as const) {
      const p = play(['huu', 'luiz']);
      p.toPart('dances1');
      answerInvite(p.dinner, 'huu', true);
      atTip(p);
      expect(p.view().tip!.asked).toEqual(['huu']);
      p.run(delay);
      const gesture = p.view().tip?.gesture ?? 'menu';
      chooseGesture(p.dinner, 'huu', right ? gesture : wrong(gesture), took);
      p.toPart('fire');
      expect(p.of(paid ? 'tipPaid' : 'tipDodged'), `${right} ${took} ${delay}`).toEqual([{ kind: paid ? 'tipPaid' : 'tipDodged', id: 'huu' }]);
      expect(p.view().friends.huu).toMatchObject(paid ? { paid: 50, dodged: 0 } : { paid: 0, dodged: 1 });
    }
  });

  it('asks everyone after each table act, and laughs at a lone payer', () => {
    const p = play(['huu', 'luiz', 'rafael']);
    p.toPart('fire');
    atTip(p);
    expect(p.view().tip!.asked).toEqual(['huu', 'luiz', 'rafael']);
    const { gesture } = p.view().tip!;
    chooseGesture(p.dinner, 'luiz', gesture, 1);
    chooseGesture(p.dinner, 'rafael', gesture, 1);
    expect(p.view().friends.luiz!.gesture).toBe(gesture);
    p.toPart('photo');
    expect(p.of('tipPaid').map((e) => e.id)).toEqual(['huu']);
    expect(p.of('laugh')).toEqual([{ kind: 'laugh', id: 'huu' }]);
    expect(p.view().friends.luiz!.gesture).toBeUndefined();
    p.toPart('candles');
    p.toPart('waiter');
    p.toPart('finale');
    // Huu pays the other three acts; the others too, so nobody laughs again.
    expect(p.of('tipPaid')).toHaveLength(10);
    expect(p.of('laugh')).toHaveLength(1);
  });

  it('gives +5 and +15 to Luiz at the finale, whose level rises with the group\'s runs of four', () => {
    const p = play(['huu', 'luiz']);
    p.toPart('finale');
    expect(p.view().finale).toMatchObject({ beats: 20, period: 1, level: 0 });
    const before = p.effects.length;
    press(p, 'finale', ['huu'], 9);
    p.run(1.5);
    expect(p.view().finale!.level).toBe(2);
    p.toPart('board');
    const after = p.effects.slice(before);
    expect(after.filter((e) => e.kind === 'complain')).toHaveLength(2);
    expect(after.filter((e) => e.kind === 'happiness').slice(0, 2)).toEqual([{ kind: 'happiness', id: 'huu', amount: 5 }, { kind: 'happiness', id: 'luiz', amount: 15 }]);
  });

  it('scores half for the party and half for the purse, counting only what a friend was there for', () => {
    const p = play(['huu']);
    p.toPart('dances1');
    answerInvite(p.dinner, 'huu', true);
    press(p, 'dance', ['huu'], 12);
    // No dance in the second part, so 12 of 24; the dance's tip and four acts paid.
    p.toPart('board');
    expect(dinnerScore(p.dinner)).toEqual({ party: 0.5, purse: 0, bonus: 0 });
    expect(p.view().score).toEqual({ party: 0.5, purse: 0, bonus: 0 });

    const q = play(['huu']);
    q.toPart('dances1');
    answerInvite(q.dinner, 'huu', true);
    press(q, 'dance', ['huu'], 12);
    q.set([]);
    q.run(0);
    expect(dinnerScore(q.dinner).purse).toBe(1);
  });

  it('gives 10 from 80 %, 5 from 50 %, to everyone', () => {
    const all = (dodge: boolean) => {
      const p = play(['huu']);
      let answered = '';
      const pressed = new Set<string>();
      p.until(() => {
        const view = p.view();
        if (view.wave) {
          answerInvite(p.dinner, 'huu', true);
          const beat = Math.round(-view.wave.beatStartIn);
          if (beat >= 0 && beat < 12 && !pressed.has(`${view.part}${beat}`) && Math.abs(-view.wave.beatStartIn - beat) < DT) {
            pressed.add(`${view.part}${beat}`);
            danceBeat(p.dinner, 'huu', { beat, off: 0 });
          }
        }
        const key = `${view.part}`;
        if (dodge && view.tip && answered !== key) {
          answered = key;
          chooseGesture(p.dinner, 'huu', view.tip.gesture, 1);
        }
        return view.part === 'board';
      });
      return p;
    };
    const best = all(true);
    expect(dinnerScore(best.dinner)).toEqual({ party: 1, purse: 1, bonus: 10 });
    expect(best.of('happiness').at(-1)).toEqual({ kind: 'happiness', id: 'huu', amount: 10 });
    expect(dinnerScore(all(false).dinner)).toEqual({ party: 1, purse: 0, bonus: 5 });
  });

  it('keeps Luiz a figure when nobody plays him', () => {
    const p = play(['huu', 'rafael']);
    expect(p.view().luizGuest).toBe(true);
    p.toPart('finale');
    press(p, 'finale', ['huu', 'rafael'], 8);
    p.run(1.5);
    expect(p.view().finale!.level).toBe(2);
    p.until(() => p.of('done').length > 0);
    expect(p.effects.some((e) => 'id' in e && e.id === 'luiz')).toBe(false);
    expect(p.of('complain').length).toBe(0);
    expect(play().view().luizGuest).toBe(false);
  });

  it('lets a wave go on without a friend who leaves, and does not ask a returner twice in a part', () => {
    const p = play(['huu', 'luiz', 'rafael']);
    p.toPart('dances1');
    const first = p.view().wave!.invited;
    answerInvite(p.dinner, first[0]!, true);
    const rest = (['huu', 'luiz', 'rafael'] as CharacterId[]).filter((id) => id !== first[0]);
    p.run(8);
    p.set(rest);
    p.run(13);
    p.set(['huu', 'luiz', 'rafael']);
    p.toPart('fire');
    expect(p.of('invited').filter((e) => e.id === first[0])).toHaveLength(1);
    expect(p.of('happiness').some((e) => e.id === first[0])).toBe(false);
    expect(p.of('invited')).toHaveLength(3);
  });

  it('gives a joiner the parts still to come', () => {
    const p = play(['huu']);
    p.toPart('dances1');
    p.set(['huu', 'luiz']);
    p.toPart('fire');
    expect(p.of('invited').map((e) => e.id)).toEqual(['huu', 'luiz']);
  });

  it('gives each friend a chair of his own, Luiz his marked one', () => {
    expect(dinnerSeat('luiz')).toBe('seat-1');
    expect(new Set(CHARACTER_IDS.map(dinnerSeat)).size).toBe(6);
  });
});
export type { Dinner };
