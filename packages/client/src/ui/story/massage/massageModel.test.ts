import type { MassageView } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { createSongClock, massageChanges, massageModel, massageMusicPlan } from './massageModel';

const friend = (table: number, over: Partial<NonNullable<MassageView['friends']['huu']>> = {}) => ({ table, health: 80, out: false, from: 0, yells: 0, ...over });
const view = (over: Partial<MassageView> = {}): MassageView => ({ part: 'song', left: 200, time: 40, late: false, calms: 1, friends: { sounile: friend(0), huu: friend(1), luiz: friend(2) }, ...over });
const present = ['sounile', 'huu', 'luiz'] as const;

describe('the panel', () => {
  it('has the friends in table order with their state, and the calm’s count', () => {
    const model = massageModel({ view: view({ friends: { huu: friend(1, { out: true, health: 0 }), sounile: friend(0), luiz: friend(2) } }), me: 'luiz', present });
    expect(model.title).toBe('Riad Aïe Aïe');
    expect(model.friends.map((row) => [row.id, row.name, row.out, row.me])).toEqual([['sounile', 'Sounile', false, false], ['huu', 'Huu', true, false], ['luiz', 'Luiz', false, true]]);
    expect(model.calm).toBe('Calm 1 / 5');
    expect(model).toMatchObject({ lanes: 'on', health: 80, rescue: null, board: null });
  });

  it('leaves out who is away', () => {
    expect(massageModel({ view: view(), me: 'luiz', present: ['sounile', 'luiz'] }).friends.map((row) => row.id)).toEqual(['sounile', 'luiz']);
  });

  it('shows no lanes before and after the song, and dark ones to a friend who is out', () => {
    expect(massageModel({ view: view({ part: 'arrival', time: 0 }), me: 'luiz', present }).lanes).toBe('hidden');
    expect(massageModel({ view: view({ part: 'tea' }), me: 'luiz', present }).lanes).toBe('hidden');
    expect(massageModel({ view: view({ friends: { luiz: friend(2, { out: true, health: 0 }) } }), me: 'luiz', present }).lanes).toBe('dark');
  });

  it('names who to wake, with the good moves of those asked', () => {
    const rescue = { out: ['huu' as const], good: 9, asked: 12, left: 6 };
    expect(massageModel({ view: view({ rescue }), me: 'luiz', present }).rescue).toEqual({ text: 'Wake Huu: 9 of 12', share: 0.75, enough: true, left: '6 s' });
    expect(massageModel({ view: view({ rescue: { out: ['huu', 'luiz'], good: 1, asked: 4, left: 0 } }), me: 'sounile', present }).rescue).toMatchObject({ text: 'Wake Huu and Luiz: 1 of 4', enough: false });
    expect(massageModel({ view: view({ rescue, friends: { huu: friend(1, { out: true }) } }), me: 'huu', present }).rescue!.text).toBe('You passed out — the others: 9 of 12');
  });

  it('is the board at the tea', () => {
    const result = { score: 0.834, friends: { sounile: { longest: 40, yells: 0, faints: 0 }, huu: { longest: 3, yells: 5, faints: 1 } }, relaxed: 'sounile' as const, loudest: 'huu' as const };
    const board = massageModel({ view: view({ part: 'tea', result }), me: 'luiz', present }).board!;
    expect(board.score).toBe('83 %');
    expect(board.rows).toEqual([{ name: 'Sounile', longest: '40', yells: '0', faints: '0' }, { name: 'Huu', longest: '3', yells: '5', faints: '1' }]);
    expect(board.titles).toEqual(['Most relaxed: Sounile', 'Loudest: Huu']);
    expect(massageModel({ view: view({ part: 'tea', result: { ...result, loudest: null } }), me: 'luiz', present }).board!.titles).toEqual(['Most relaxed: Sounile']);
  });
});

describe('what happened between two views', () => {
  it('is a yell, and whether it shakes my lanes: only a neighbour’s does', () => {
    const next = view({ friends: { sounile: friend(0, { yells: 1 }), huu: friend(1), luiz: friend(2) } });
    expect(massageChanges(view(), next, 'huu', present)).toMatchObject({ yelled: ['sounile'], shake: true });
    expect(massageChanges(view(), next, 'luiz', present)).toMatchObject({ yelled: ['sounile'], shake: false });
    // With the one between away, the ends are neighbours.
    expect(massageChanges(view(), next, 'luiz', ['sounile', 'luiz']).shake).toBe(true);
  });

  it('is a calm, a faint, and a wake by the others or by cold water', () => {
    const out = view({ friends: { huu: friend(1, { out: true, health: 0 }) } });
    expect(massageChanges(view(), out, 'luiz', present).fainted).toEqual(['huu']);
    expect(massageChanges(out, view({ friends: { huu: friend(1, { health: 25 }) } }), 'luiz', present).woken).toEqual([{ id: 'huu', cold: false }]);
    expect(massageChanges(out, view({ friends: { huu: friend(1, { health: 15 }) } }), 'luiz', present).woken).toEqual([{ id: 'huu', cold: true }]);
    expect(massageChanges(view(), view({ calms: 2 }), 'luiz', present).calm).toBe(true);
    expect(massageChanges(null, view(), 'luiz', present)).toEqual({ yelled: [], shake: false, fainted: [], woken: [], calm: false });
  });
});

describe('the song’s time on this screen', () => {
  it('runs on between the server’s words, by the earliest of them', () => {
    const clock = createSongClock();
    expect(clock(view({ time: 10 }), 100, 100.5)).toBeCloseTo(10.5);
    // A word that came late does not set it back.
    expect(clock(view({ time: 11 }), 101.2, 101.5)).toBeCloseTo(11.5);
    expect(clock(view({ part: 'tea' }), 102, 102)).toBeNull();
  });

  it('follows the server after a pause', () => {
    const clock = createSongClock();
    clock(view({ time: 10 }), 100, 100);
    expect(clock(view({ time: 10 }), 130, 130.5)).toBeCloseTo(10.5);
  });

  it.each([0.25, 11])('stands where it was after a pause of %s s', (paused) => {
    const clock = createSongClock();
    const word = view({ time: 10 });
    expect(clock(word, 100, 100.5, false)).toBeCloseTo(10.5);
    // The word does not age while the game stands, frame after frame.
    for (let i = 1; i <= 5; i++) clock(word, 100 + (paused * i) / 5, 100.5 + (paused * i) / 5, true);
    expect(clock(word, 100 + paused, 100.5 + paused, false)).toBeCloseTo(10.5, 6);
    expect(clock(view({ time: 11 }), 101.01 + paused, 101.01 + paused, false)).toBeCloseTo(11.01, 6);
  });
});

describe('the music', () => {
  it('is soft, then drums, none in the breath, then drums and soft again', () => {
    expect([0, 99, 101, 174, 176, 189, 191, 224, 226, 239].map((time) => massageMusicPlan(time)?.name ?? null)).toEqual(['massageSoft', 'massageSoft', 'massageDrums', 'massageDrums', null, null, 'massageDrums', 'massageDrums', 'massageSoft', 'massageSoft']);
    expect(massageMusicPlan(null)).toBeNull();
  });

  it('starts its loop where the song is, so that the beats fall together', () => {
    expect(massageMusicPlan(23.75)!.offset).toBeCloseTo(3.75);
  });
});
