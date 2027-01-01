import { describe, expect, it } from 'vitest';
import { LANES_VEHICLES, type DemoView, type SearchView, type StoryStateMessage, type Thing } from '@lodgy/shared';
import { bugClock, fridayCues, fridayHud, fridayKey, fridayModel, heardLine, nearestVehicle, shuttleMark, spotsShut, takesSpot, boardPrompt } from './fridayModel';

const state = (more: Partial<StoryStateMessage>): StoryStateMessage =>
  ({ day: 6, clock: 0, dayLength: 600, night: false, friends: {}, goals: [{ id: 'nap', label: 'Take a nap', status: 'pending' }, { id: 'ownGame', label: 'Vibecode your own game', status: 'pending' }, { id: 'demo', label: 'Demo night', status: 'pending' }], ...more }) as StoryStateMessage;
const thing = (owner: Thing['owner'], kind: Thing['kind'], at: Thing['at']): Thing => ({ owner, kind, at });
const search = (more: Partial<SearchView> = {}): SearchView => ({ dawn: 0, vehicles: ['bakery', 'shuttle', 'chickens', 'tourists', 'tourists', 'taxi'] as SearchView['vehicles'], called: false, bread: [], ...more });
const demo = (more: Partial<DemoView> = {}): DemoView => ({ phase: 'show', presenter: 'sounile', t: 4, order: ['sounile', 'rafael', 'huu'], bug: null, frozen: false, scores: {}, claps: {}, boos: {}, votes: {}, winners: [], ...more });
const model = (more: Partial<StoryStateMessage>, me: 'sounile' | 'rafael' | 'huu' = 'rafael', touch = false) => fridayModel(state(more), me, ['sounile', 'rafael', 'huu'], touch);

describe('outside Friday', () => {
  it('has nothing to show', () => expect(model({ goals: [] })).toBeNull());
});

describe('dressing', () => {
  const things = [thing('rafael', 'top', { place: 0 }), thing('rafael', 'shoeLeft', { held: 'sounile' }), thing('rafael', 'jacket', { worn: 'rafael' }), thing('huu', 'jacket', { held: 'rafael' })];
  const shown = model({ dressing: { left: 40, waiting: false, things } });

  it('shows 5:00, the seconds left and what I still miss', () => {
    expect(shown?.head).toMatchObject({ title: '5:00 · 40 s', urgent: false });
    expect(shown?.head?.line).toBe('Missing: top, left shoe (Sounile has it)');
  });
  it('tells what I hold and how to pass it on', () => {
    expect(shown?.note).toBe('Holding Huu’s jacket — G throws it, F puts it on');
    expect(model({ dressing: { left: 40, waiting: false, things } }, 'rafael', true)?.note).toBe('Holding Huu’s jacket — Drop throws it, Use puts it on');
    expect(shown?.drop).toBe(true);
    expect(model({ dressing: { left: 40, waiting: false, things } }, 'huu')?.drop).toBe(false);
  });
  it('says when I have everything and when somebody is still loading', () => {
    expect(model({ dressing: { left: 40, waiting: false, things: [thing('rafael', 'top', { worn: 'rafael' })] } })?.head?.line).toBe('You have all your clothes');
    expect(model({ dressing: { left: 60, waiting: true, things } })?.head?.title).toBe('5:00 · Waiting for the others');
  });
  it('is urgent in the last 10 s', () => expect(model({ dressing: { left: 10, waiting: false, things } })?.head?.urgent).toBe(true));
});

describe('the search', () => {
  it('has no number until the last 30 s', () => {
    expect(model({ search: search() })?.head).toEqual({ title: '5:20', line: 'Find your shuttle', urgent: false });
    expect(model({ search: search({ left: 25 }) })?.head).toEqual({ title: '5:20 · Sunrise in 25 s', line: 'Find your shuttle', urgent: true });
  });
  it('points to the mark after the call, and says when it is late', () => {
    expect(model({ search: search({ called: true }) })?.head?.line).toBe('Shuttle found — everyone to the gold mark');
    expect(model({ search: search({ late: true, left: 0 }) })?.head?.line).toBe('The driver gives up waiting and comes for you');
  });
  it('marks the shuttle only once called', () => {
    expect(shuttleMark(state({ search: search() }))).toBeNull();
    expect(shuttleMark(state({ search: search({ called: true }) }))).toEqual({ x: LANES_VEHICLES[1]!.x, z: LANES_VEHICLES[1]!.z });
  });
  it('keeps the radar from leading anywhere before the call, and leads to the shuttle after', () => {
    const hud = { goal: { bearing: 1, distance: 9 }, mapEntities: [{ id: 'cp', kind: 'checkpoint' as const, x: 0, z: 0 }, { id: 'vehicle', kind: 'vehicle' as const, x: 1, z: 1 }, { id: 'a', kind: 'self' as const, x: 2, z: 2 }] };
    const before = fridayHud(hud, { mark: null, from: { x: 0, y: 0, z: 0 } });
    expect(before.goal).toBeNull();
    expect(before.mapEntities.map((e) => e.id)).toEqual(['a']);
    const after = fridayHud(hud, { mark: { x: 0, z: -10 }, from: { x: 0, y: 0, z: 0 } });
    expect(after.goal?.distance).toBe(10);
    expect(after.mapEntities).toContainEqual({ id: 'shuttle', kind: 'restaurant', x: 0, z: -10 });
  });
  it('finds the nearest engine', () => expect(nearestVehicle({ x: 61, y: 2, z: 9 })).toMatchObject({ x: LANES_VEHICLES[5]!.x, z: LANES_VEHICLES[5]!.z }));
});

describe('the flight', () => {
  it('shuts every spot and menu', () => {
    expect(spotsShut({ flight: {} } as never)).toBe(true);
  });
});

describe('the ride', () => {
  it('says where the group is bound, to the end', () => {
    expect(model({ ride: { left: 9, ending: false } })?.head).toMatchObject({ title: '6:30', line: 'On the way to the balloons' });
    expect(model({ ride: { left: 4, ending: true } })?.head?.line).toBe('On the way to the balloons');
  });
});

describe('the afternoon', () => {
  const day = (more: Partial<StoryStateMessage>) => model({ clock: 200, napped: [], lying: [], ownGames: { progress: { sounile: 80, rafael: 42, huu: 0 }, helping: {} }, ...more });

  it('shows the nap and every game', () => {
    expect(day({})?.head).toMatchObject({ title: 'Your game 42% · Take a nap', line: 'Sounile 80% · Huu 0%' });
    expect(day({ lying: ['rafael'] })?.head?.title).toBe('Your game 42% · Resting…');
    expect(day({ napped: ['rafael'] })?.head?.title).toBe('Your game 42% · Nap ✓');
  });
  it('tells who helps whom', () => {
    expect(day({ ownGames: { progress: { sounile: 80, rafael: 42 }, helping: { rafael: 'sounile' } } })?.note).toBe('You help Sounile');
    expect(day({ ownGames: { progress: { sounile: 80, rafael: 42 }, helping: { huu: 'rafael' } } })?.note).toBe('Huu helps you');
  });
  it('sends to the board at sunset, and is silent once the night has come', () => {
    expect(day({ sunset: true, napped: ['rafael'] })?.note).toBe('Demo night: use the board by the sofa');
    expect(day({ night: true })).toBeNull();
  });
});

describe('demo night', () => {
  it('counts the notice down', () => {
    expect(model({ demo: demo({ phase: 'notice', presenter: null, t: 7, order: [] }) })?.head).toMatchObject({ title: 'Demo night', line: 'Starts in 7 s — use the board again to cancel' });
  });
  it('gives the presenter three excuses, the wanted one lit', () => {
    const shown = model({ demo: demo({ presenter: 'rafael', bug: { id: 1, excuse: 'phone' } }) });
    expect(shown?.head?.title).toBe('Rafael: slop villa');
    expect(shown?.excuses?.map((e) => [e.text, e.lit])).toEqual([['It’s a feature', false], ['It’s the Wi-Fi', true], ['It works on my machine', false]]);
    expect(shown?.noises).toBe(false);
  });
  it('gives the audience clap and boo, and the count', () => {
    const shown = model({ demo: demo({ claps: { sounile: 3 }, boos: { sounile: 1 } }) });
    expect(shown?.excuses).toBeNull();
    expect(shown?.noises).toBe(true);
    expect(shown?.head?.line).toBe('4 / 20 s · 👏 3 · 👎 1');
  });
  it('shows the crash', () => expect(model({ demo: demo({ frozen: true }) })?.note).toBe('ERROR — the demo has crashed'));
  it('votes for anyone who showed but me', () => {
    const shown = model({ demo: demo({ phase: 'vote', presenter: null, t: 12, votes: { rafael: 'huu' } }) });
    expect(shown?.head?.line).toBe('Vote for the game of the week · 12 s');
    expect(shown?.votes?.map((v) => [v.id, v.mine])).toEqual([['sounile', false], ['huu', true]]);
  });
  it('shows the board with the winner, unanimous for one alone', () => {
    const board = model({ demo: demo({ phase: 'board', presenter: null, scores: { sounile: 90 }, votes: { rafael: 'sounile' }, winners: ['sounile'] }) })?.board;
    expect(board?.winner).toBe('Sounile wins the cup');
    expect(board?.rows[0]).toEqual({ name: 'Sounile', game: 'villa zombie', score: '90', claps: '0', boos: '0', votes: '1' });
    expect(fridayModel(state({ demo: demo({ phase: 'board', presenter: null, order: ['huu'], winners: ['huu'] }) }), 'huu', ['huu'], false)?.board?.winner).toBe('Huu wins the cup, unanimously');
    expect(model({ demo: demo({ phase: 'board', winners: ['sounile', 'huu'] }) })?.board?.winner).toBe('Sounile and Huu share the cup');
    expect(model({ demo: demo({ phase: 'board', winners: [] }) })?.board?.winner).toBe('Demo night is over');
  });
  it('reads its keys', () => {
    const presenting = model({ demo: demo({ presenter: 'rafael' }) });
    expect(fridayKey('Digit2', presenting)).toEqual({ type: 'excuse', choice: 'phone' });
    expect(fridayKey('KeyJ', presenting)).toBeNull();
    const watching = model({ demo: demo() });
    expect(fridayKey('KeyJ', watching)).toEqual({ type: 'clap' });
    expect(fridayKey('KeyK', watching)).toEqual({ type: 'boo' });
    expect(fridayKey('Digit1', model({ demo: demo({ phase: 'vote', presenter: null }) }))).toEqual({ type: 'demoVote', for: 'sounile' });
    expect(fridayKey('Digit3', model({ demo: demo({ phase: 'vote', presenter: null }) }))).toBeNull();
    expect(fridayKey('KeyJ', null)).toBeNull();
  });
});

describe('the time taken to answer a bug', () => {
  it('runs from when the bug was first shown', () => {
    const clock = bugClock();
    clock.see(1, 10);
    clock.see(1, 11);
    expect(clock.took(11.5)).toBeCloseTo(1.5);
    clock.see(2, 12);
    expect(clock.took(12.25)).toBeCloseTo(0.25);
  });
  it('does not run while the game is paused', () => {
    const clock = bugClock();
    clock.see(1, 10);
    clock.see(1, 11, true);
    clock.see(1, 41, true);
    clock.see(1, 41.5);
    expect(clock.took(42)).toBeCloseTo(1.5);
  });
});

describe('sounds and what is shown with them', () => {
  const dressing = { left: 60, waiting: true, things: [] };
  it('rings the alarm while the phones ring', () => {
    expect(fridayCues(null, state({ dressing }))).toEqual(['alarm']);
    expect(fridayCues(state({ dressing }), state({ dressing: { ...dressing, waiting: false, left: 30 } }))).toEqual([]);
  });
  it('crashes when the demo freezes, and chimes at the notice', () => {
    expect(fridayCues(state({ demo: demo() }), state({ demo: demo({ frozen: true }) }))).toEqual(['crack']);
    expect(fridayCues(state({}), state({ demo: demo({ phase: 'notice' }) }))).toEqual(['chime']);
  });
  it('puts every sound into words', () => {
    expect(heardLine('honk', undefined, state({ dressing }))).toBe('The shuttle sounds its horn: hurry!');
    expect(heardLine('honk', 'Huu', state({ search: search({ called: true }) }))).toBe('Huu sounds the horn — follow the mark');
    expect(heardLine('honk', undefined, state({ search: search({ late: true }) }))).toBe('The driver is coming, horn on');
    expect(heardLine('chickens', 'Huu', state({}))).toBe('Cluck! The chickens burst out');
    expect(heardLine('tourists', 'Huu', state({}))).toBe('Sleepy tourists shout');
    expect(heardLine('taxi', 'Huu', state({}))).toBe('The taxi driver wakes: “Airport?”');
    expect(heardLine('bread', 'Huu', state({}))).toBe('The baker gives Huu warm bread');
    expect(heardLine('clap', 'Huu', state({}))).toBe('👏 Huu claps');
    expect(heardLine('boo', 'Huu', state({}))).toBe('👎 Huu boos');
    expect(heardLine('impact', 'Huu', state({}))).toBeNull();
  });
});

describe('spots', () => {
  it('are shut in the morning and in the show, and open for the notice and on other days', () => {
    expect(spotsShut(state({ dressing: { left: 60, waiting: true, things: [] } }))).toBe(true);
    expect(spotsShut(state({ search: search() }))).toBe(true);
    expect(spotsShut(state({ ride: { left: 1, ending: true } }))).toBe(true);
    expect(spotsShut(state({ demo: demo() }))).toBe(true);
    expect(spotsShut(state({ demo: demo({ phase: 'notice' }) }))).toBe(false);
    expect(spotsShut(state({}))).toBe(false);
    expect(spotsShut(null)).toBe(false);
  });
});

describe('the board at demo night', () => {
  const goals = [{ id: 'demo', label: 'Demo night', status: 'pending' as const }];
  it('starts the show instead of opening the goals', () => {
    expect(takesSpot('board', state({ sunset: true, goals }))).toBe(true);
    expect(takesSpot('board', state({ goals }))).toBe(false);
    expect(takesSpot('board', state({ sunset: true, goals: [{ ...goals[0]!, status: 'done' }] }))).toBe(false);
    expect(takesSpot('shop', state({ sunset: true, goals }))).toBe(false);
  });
  it('and nothing opens in the morning', () => {
    expect(takesSpot('shop', state({ dressing: { left: 60, waiting: true, things: [] } }))).toBe(true);
    expect(takesSpot('board', null)).toBe(false);
  });
});

it('names what the board does at demo night', () => {
  expect(boardPrompt(state({ sunset: true }))).toBe('F to start demo night');
  expect(boardPrompt(state({ demo: demo({ phase: 'notice' }) }))).toBe('F to call off demo night');
});
