import { CHARACTER_IDS, DANCE_LEAD, type DinnerView } from '@lodgy/shared';
import { describe, expect, test } from 'vitest';
import { beatPress, createBeatAnchor, createGestureClock, createViewAge, dinnerBoard, dinnerModel, tipResult, type DinnerModelInput } from './dinnerModel';

const view = (over: Partial<DinnerView> = {}): DinnerView => ({ part: 'dances1', left: 40, friends: {}, luizGuest: false, ...over });
const wave = (over: Partial<NonNullable<DinnerView['wave']>> = {}) => ({ invited: ['huu', 'rafael'] as const, accepted: [] as const, beatStartIn: 4.5, period: 1, beats: 12, ...over }) as NonNullable<DinnerView['wave']>;
const model = (v: DinnerView, over: Partial<DinnerModelInput> = {}) => dinnerModel({ view: v, me: 'huu', since: 0, start: 100, now: 100 - (v.wave?.beatStartIn ?? v.finale?.beatStartIn ?? 0), answered: false, chosen: false, ...over });

describe('the invite', () => {
  test('is mine while the answer is open, with the time left and who else is asked', () => {
    expect(model(view({ wave: wave() })).invite).toEqual({ left: 4, partner: 'rafael' });
    expect(model(view({ wave: wave() }), { since: 1.5 }).invite!.left).toBeCloseTo(2.5);
  });
  test('goes once answered, once accepted, when the time is out, and for who is not invited', () => {
    expect(model(view({ wave: wave() }), { answered: true }).invite).toBeNull();
    expect(model(view({ wave: wave({ accepted: ['huu'] }) })).invite).toBeNull();
    expect(model(view({ wave: wave({ beatStartIn: DANCE_LEAD }) })).invite).toBeNull();
    expect(model(view({ wave: wave() }), { me: 'luiz' }).invite).toBeNull();
  });
});

describe('the beat', () => {
  test('is a dance for who accepted and a clap for the others, once the answers are in', () => {
    const v = view({ wave: wave({ accepted: ['huu'], beatStartIn: 0.4 }) });
    expect(model(v).beat).toMatchObject({ role: 'dance', period: 1, beats: 12, start: 100 });
    expect(model(v, { me: 'luiz' }).beat).toMatchObject({ role: 'clap' });
    expect(model(view({ wave: wave({ accepted: ['rafael'], beatStartIn: 3 }) })).beat).toBeNull();
  });
  test('is nothing when nobody dances, and nothing after the last beat', () => {
    expect(model(view({ wave: wave({ beatStartIn: -1 }) })).beat).toBeNull();
    expect(model(view({ wave: wave({ accepted: ['huu'], beatStartIn: -11 }) })).beat).not.toBeNull();
    expect(model(view({ wave: wave({ accepted: ['huu'], beatStartIn: -11.5 }) })).beat).toBeNull();
  });
  test('is everybody’s in the finale, with a countdown before it', () => {
    const finale = (beatStartIn: number) => view({ part: 'finale', finale: { beatStartIn, period: 1, beats: 20, level: 2 } });
    expect(model(finale(10))).toMatchObject({ beat: null, countdown: 10, level: 2 });
    expect(model(finale(2))).toMatchObject({ beat: { role: 'finale', beats: 20 }, countdown: 2 });
    expect(model(finale(-5)).countdown).toBeNull();
    expect(model(finale(-19.5)).beat).toBeNull();
  });
  test('a press names the beat and how much it was off', () => {
    const beat = { start: 100, period: 1, beats: 12 };
    expect(beatPress(beat, 100.05)).toEqual({ beat: 0, off: expect.closeTo(0.05) });
    expect(beatPress(beat, 102.85)).toEqual({ beat: 3, off: expect.closeTo(-0.15) });
    expect(beatPress(beat, 100.5)).toBeNull();
    expect(beatPress(beat, 99)).toBeNull();
    expect(beatPress(beat, 112)).toBeNull();
  });
  test('the first word sets the beats, a steadier or much different one moves them', () => {
    const anchor = createBeatAnchor();
    expect(anchor('w1', 4, 10)).toBe(14);
    // Later by the network's jitter: the beats stay.
    expect(anchor('w1', 3, 11.1)).toBe(14);
    // Earlier is the truer one.
    expect(anchor('w1', 2, 11.9)).toBeCloseTo(13.9);
    // A pause moved them.
    expect(anchor('w1', 2, 30)).toBe(32);
    expect(anchor('w2', 5, 40)).toBe(45);
  });
  test.each([0.25, 11])('the beats stand with the game through a pause of %s s', (paused) => {
    const anchor = createBeatAnchor();
    expect(anchor('w1', 4, 10)).toBe(14);
    anchor.hold(paused);
    // The view's time of arrival has moved on by the same pause.
    expect(anchor('w1', 4, 10 + paused)).toBeCloseTo(14 + paused, 6);
  });
});

describe('the tip', () => {
  const tip = { asked: ['huu'] as const, gesture: 'phone' as const, left: 2.4 };
  test('shows the gesture to copy to who is asked, until it is chosen or over', () => {
    const v = view({ part: 'fire', tip: { ...tip, asked: ['huu'] } });
    expect(model(v).tip).toMatchObject({ gesture: 'phone', from: 'The fire-eater' });
    expect(model(v, { chosen: true }).tip).toBeNull();
    expect(model(v, { me: 'rafael' }).tip).toBeNull();
    expect(model(v, { since: 2.5 }).tip).toBeNull();
    expect(model(view({ part: 'dances1', tip: { ...tip, asked: ['huu'] } })).tip!.from).toBe('Your dancer');
  });
  test('measures from when it is shown, chooses once and not after the time', () => {
    const clock = createGestureClock();
    clock.show('fire:phone', 2.4, 50);
    clock.show('fire:phone', 1.4, 51);
    expect(clock.choose('phone', 51.2)).toEqual({ choice: 'phone', took: expect.closeTo(1.2) });
    expect(clock.choose('menu', 51.3)).toBeNull();
    expect(clock.chosen()).toBe(true);
    clock.show('photo:menu', 2.4, 60);
    expect(clock.chosen()).toBe(false);
    expect(clock.choose('menu', 62.5)).toBeNull();
    clock.show(null, 0, 63);
    expect(clock.choose('menu', 63)).toBeNull();
  });
  test('says paid or dodged from the event that is mine', () => {
    expect(tipResult('tipPaid')).toEqual({ text: 'You paid 50 dh', good: false });
    expect(tipResult('tipDodged')).toEqual({ text: 'Dodged!', good: true });
  });
});

describe('the cards', () => {
  test('name the part and count its time down', () => {
    expect(model(view({ part: 'meal', left: 20 }), { since: 3.2 })).toMatchObject({ title: 'Dinner is served', left: 17 });
  });
  test('the board has the team score and every friend’s dances and tips', () => {
    const friends = Object.fromEntries(CHARACTER_IDS.slice(0, 2).map((id, i) => [id, { dances: 2, good: 18 - i, paid: 50 * i, dodged: 3 - i }]));
    const board = dinnerBoard(view({ part: 'board', friends, score: { party: 0.75, purse: 0.833, bonus: 5 } }))!;
    expect(board).toMatchObject({ party: '75 %', purse: '83 %', bonus: 'Everyone +5 happiness' });
    expect(board.rows).toEqual([
      { id: 'sounile', name: 'Sounile', dances: 2, good: '18 / 24', paid: '0 dh', dodged: 3 },
      { id: 'rafael', name: 'Rafael', dances: 2, good: '17 / 24', paid: '50 dh', dodged: 2 },
    ]);
    expect(dinnerBoard(view())).toBeNull();
    expect(dinnerBoard(view({ score: { party: 0, purse: 0, bonus: 0 } }))!.bonus).toBe('No bonus this time');
  });
});

describe('a paused game', () => {
  test('the view does not age while the world stands still', () => {
    const received = createViewAge();
    const [a, b] = [{}, {}];
    expect(received(a, 10, false)).toBe(10);
    expect(received(a, 11, false)).toBe(10);
    expect(received(a, 15, true)).toBe(14);
    expect(received(a, 20, true)).toBe(19);
    expect(received(a, 21, false)).toBe(19);
    expect(received(b, 22, true)).toBe(22);
    expect(received(b, 30, true)).toBe(30);
  });
  test('the pause is no part of the time a gesture took', () => {
    const clock = createGestureClock();
    clock.show('fire:menu', 2, 50);
    clock.hold(10);
    expect(clock.choose('menu', 61)).toEqual({ choice: 'menu', took: 1 });
  });
});

describe('Luiz’s bars', () => {
  test('are not there before the first one is filled', () => {
    const finale = (level: number) => view({ part: 'finale', finale: { beatStartIn: 2, period: 1, beats: 20, level } });
    expect(model(finale(0)).level).toBeNull();
    expect(model(finale(1)).level).toBe(1);
  });
});
