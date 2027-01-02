import { LAST_PHRASES, PACE, PIANO_X, METRO_DOORS_SECONDS, METRO_FIRST_STOP_AT, METRO_STOP_EVERY, NEUTRAL_INPUT, TICK_DT, type CharacterId, type InputFields, type MetroSideView, type SideEffect, type StreetSideView, type WeekCard } from '@lodgy/shared';
import { describe, expect, test } from 'vitest';
import { createHomeStage } from './homeStage';

const IDS: CharacterId[] = ['sounile', 'rafael', 'nandan', 'alexander', 'luiz', 'huu'];
const cards: WeekCard[] = IDS.map((friend) => ({ friend, id: friend, title: friend, number: 1, unit: ['dh', 'dh'] }));

function ride(characters: CharacterId[] = IDS) {
  const stage = createHomeStage(7, characters.map((characterId) => ({ playerId: characterId, characterId })), cards, 99);
  const effects: SideEffect[] = [];
  const holding = new Map<string, InputFields>();
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds / TICK_DT); i++) {
      stage.step(TICK_DT, holding);
      effects.push(...stage.effects());
    }
  };
  const hold = (id: string, fields: Partial<InputFields>) => holding.set(id, { ...NEUTRAL_INPUT, ...fields });
  const metro = (id: string) => stage.viewFor(id) as MetroSideView;
  const street = (id: string) => stage.viewFor(id) as StreetSideView;
  // Just past the cut of the n-th stop.
  const toCuts = (n: number) => run(METRO_FIRST_STOP_AT + METRO_STOP_EVERY * (n - 1) + METRO_DOORS_SECONDS + 3.1);
  return { stage, effects, run, hold, metro, street, toCuts };
}

describe('line 14 and the walk home as one stage', () => {
  test('everybody starts in the carriage, each in his own place, and nobody is told the order', () => {
    const { stage, metro, run } = ride();
    run(1);
    const view = metro('huu');
    expect(view.kind).toBe('metro');
    expect(view.figures.map((figure) => figure.id)).toEqual(IDS);
    expect(new Set(view.figures.map((figure) => figure.x)).size).toBe(6);
    expect(view.card).toBeUndefined();
    expect(JSON.stringify(view)).not.toMatch(/queue|seed|draws/);
    expect(stage.viewFor('nobody')).toBeNull();
  });

  test('moveX walks along the carriage, no further than its ends', () => {
    const { hold, metro, run } = ride();
    const own = () => metro('huu').figures.find((figure) => figure.id === 'huu')!;
    const from = own().x;
    hold('huu', { moveX: -1 });
    run(1);
    expect(own()).toMatchObject({ moving: true, yaw: -Math.PI / 2 });
    expect(own().x).toBeCloseTo(Math.max(-5.5, from - 2.2), 3);
    run(8);
    expect(own().x).toBe(-5.5);
    hold('huu', {});
    run(0.1);
    expect(own()).toMatchObject({ moving: false, yaw: 0 });
  });

  test('the lit friend gets off with use, goes to his own street, and only the others still see the carriage', () => {
    const { stage, effects, hold, metro, street, run } = ride();
    run(METRO_FIRST_STOP_AT + 1);
    expect(metro('huu').metro.current).toBe('luiz');
    expect(metro('huu').card).toEqual(cards.find((card) => card.friend === 'luiz'));
    hold('huu', { use: true });
    run(0.2);
    expect(metro('huu').metro.phase).toBe('open');
    hold('huu', {});
    hold('luiz', { use: true });
    run(0.2);
    expect(metro('huu').metro.phase).toBe('walking');
    effects.length = 0;
    run(3.2);
    expect(street('luiz').kind).toBe('street');
    expect(street('luiz').walk).toMatchObject({ stage: 'street', doorX: null });
    expect(metro('huu').figures.map((figure) => figure.id)).not.toContain('luiz');
    expect(stage.effectsFor!('luiz', effects).map((effect) => effect.kind)).toEqual(['cut']);
    expect(stage.effectsFor!('huu', effects).map((effect) => effect.kind)).toContain('cut');
  });

  test('after the cut, what is said passes only between those who can still meet', () => {
    const { stage, run, toCuts } = ride();
    run(1);
    expect(stage.hears!('huu', 'luiz')).toBe(true);
    toCuts(2);
    expect(stage.hears!('rafael', 'nandan')).toBe(true);
    for (const [from, to] of [['rafael', 'luiz'], ['luiz', 'rafael'], ['luiz', 'huu'], ['luiz', 'luiz']] as const) expect(stage.hears!(from, to), `${from} to ${to}`).toBe(false);
    expect(stage.canEmote('luiz')).toBe(false);
    expect(stage.canEmote('rafael')).toBe(true);
  });

  test('the last word of the lit friend is an emote, his own phrase or a line', () => {
    const { stage, metro, run } = ride();
    run(METRO_FIRST_STOP_AT + 1);
    stage.speak!('huu', { kind: 'chat', text: 'not my stop' });
    expect(metro('huu').metro.lastWord).toBeNull();
    stage.speak!('luiz', { kind: 'emote', emote: 'wave' });
    expect(metro('huu').metro.lastWord).toEqual({ kind: 'emote', emote: 'wave' });
    stage.speak!('luiz', { kind: 'phrase', text: LAST_PHRASES.luiz });
    expect(metro('huu').metro.lastWord).toEqual({ kind: 'phrase', text: LAST_PHRASES.luiz });
  });

  test('the street walks on moveX, and ends with the last words for everybody', () => {
    const { stage, effects, hold, street, run, toCuts } = ride(['luiz', 'huu']);
    toCuts(1);
    hold('luiz', { moveX: 1 });
    run(3);
    expect(street('luiz').walk.x).toBeGreaterThan(2);
    expect(street('luiz').idle).toBe(0);
    expect(stage.settled!()).toBe(false);
    run(METRO_STOP_EVERY);
    expect(stage.settled!()).toBe(true);
    run(85);
    expect(street('huu').walk.stage).toBe('done');
    expect(effects.filter((effect) => effect.kind === 'over')).toHaveLength(1);
  });

  test('the street has a seed of its own', () => {
    const { street, toCuts } = ride(['huu']);
    toCuts(1);
    expect(street('huu').seed).toBe(99);
  });

  test('one who touches nothing walks on alone 20 s after he sees his street, not after the cut', () => {
    const stage = ride(['luiz', 'huu']);
    for (let i = 0; i < 20_000 && stage.stage.viewFor('luiz')?.kind !== 'street'; i++) stage.run(TICK_DT);
    stage.run(12);
    expect(stage.street('luiz').idle).toBeCloseTo(0, 1);
    stage.run(19.8);
    expect(stage.street('luiz').walk).toMatchObject({ auto: false, x: 0 });
    stage.run(1);
    expect(stage.street('luiz').walk.auto).toBe(true);
    expect(stage.street('luiz').walk.x).toBeGreaterThan(0);
  });

  test('alone: one stop, then the walk', () => {
    const { stage, street, run } = ride(['huu']);
    run(METRO_FIRST_STOP_AT + METRO_DOORS_SECONDS + 3.1);
    expect(street('huu').kind).toBe('street');
    expect(stage.settled!()).toBe(true);
  });

  test('a reload is back in the seat before his stop, and in his own street after it', () => {
    const { stage, metro, street, run, toCuts, hold } = ride();
    run(1);
    stage.leave('huu');
    expect(metro('rafael').figures.map((figure) => figure.id)).not.toContain('huu');
    stage.join('huu', 'huu');
    expect(metro('huu').metro.aboard).toContain('huu');
    toCuts(1);
    hold('luiz', { moveX: 1 });
    run(2);
    const x = street('luiz').walk.x;
    stage.leave('luiz');
    stage.join('luiz', 'luiz');
    expect(street('luiz').walk.x).toBe(x);
  });

  test('one who comes once the carriage is empty walks from the street', () => {
    const { stage, street, run } = ride(['huu']);
    run(METRO_FIRST_STOP_AT + METRO_DOORS_SECONDS + 3.1);
    stage.join('late', 'rafael');
    expect(street('late').kind).toBe('street');
  });

  test('a disconnected rider does not start the last seconds of the street', () => {
    const { stage, street, run, toCuts } = ride(['luiz', 'huu']);
    toCuts(1);
    stage.leave('huu');
    run(5);
    expect(street('luiz').walk.left).toBeNull();
    run(40);
    expect(street('luiz').walk.left).not.toBeNull();
  });

  // Runs tick by tick until the n-th friend is in the street, the last of them just cut off.
  const untilStreet = (stage: ReturnType<typeof ride>, characters: readonly CharacterId[], n: number) => {
    for (let i = 0; i < 20_000 && characters.filter((id) => stage.stage.viewFor(id)?.kind === 'street').length < n; i++) stage.run(TICK_DT);
  };

  for (const characters of [IDS, ['luiz', 'huu'], ['huu']] as CharacterId[][]) {
    test(`with ${characters.length}, the last one off has his full time once the white is over, and all reach their doors together`, () => {
      const stage = ride(characters);
      untilStreet(stage, characters, characters.length);
      // The longest the screen takes from the cut to the street.
      stage.run(12);
      const full = characters.length === 1 ? 90 : 45;
      for (const id of characters) expect(stage.street(id).walk.left).toBeCloseTo(full, 1);
      stage.run(full - 0.1);
      expect(characters.map((id) => stage.street(id).walk.stage)).toEqual(characters.map(() => 'street'));
      stage.run(0.2);
      expect(characters.map((id) => stage.street(id).walk.stage)).toEqual(characters.map(() => 'buzz'));
    });
  }

  test('a rider who drops while the screen is white does not stop the countdown', () => {
    const stage = ride(['luiz', 'huu']);
    untilStreet(stage, ['luiz', 'huu'], 2);
    stage.run(3);
    stage.stage.leave('huu');
    stage.run(9);
    expect(stage.street('luiz').walk.left).toBeCloseTo(45, 1);
  });

  test('a rider who never comes back delays nothing more than the train waits for him', () => {
    const stage = ride(['luiz', 'huu']);
    untilStreet(stage, ['luiz', 'huu'], 1);
    stage.stage.leave('huu');
    stage.run(METRO_STOP_EVERY + 20);
    expect(stage.street('luiz').walk.left).not.toBeNull();
    expect(stage.street('luiz').walk.left).toBeLessThanOrEqual(45);
  });
  // Huu and Luiz in their streets, Huu at the piano.
  const atPiano = () => {
    const ctx = ride(['luiz', 'huu', 'rafael']);
    ctx.toCuts(2);
    expect(ctx.street('huu').kind).toBe('street');
    ctx.run(8);
    ctx.hold('huu', { moveX: 1 });
    ctx.run(PIANO_X / PACE);
    ctx.hold('huu', {});
    ctx.run(0.1);
    ctx.hold('huu', { use: true });
    ctx.run(0.1);
    ctx.hold('huu', {});
    ctx.run(0.1);
    expect(ctx.street('huu').walk).toMatchObject({ seated: true, x: PIANO_X, canPlay: true });
    return ctx;
  };
  const note = (n: number, strength: number, at: number) => ({ note: n, strength, at });

  test('only Huu sits at the piano, and moving gets him up', () => {
    const { hold, run, street } = atPiano();
    hold('huu', { moveX: -1 });
    run(0.2);
    expect(street('huu').walk.seated).toBe(false);
    expect(street('luiz').walk).toMatchObject({ canSit: false, seated: false });
  });

  test('a note of his goes to those in their own street, and to nobody on the train', () => {
    const { stage } = atPiano();
    expect(stage.note!('huu', note(60, 84, 1), 1)).toEqual(['luiz']);
    expect(stage.note!('huu', note(60, 0, 1.2), 1.2)).toEqual(['luiz']);
  });

  test('nobody else can send one, and he only while he can play', () => {
    const { stage, hold, run } = atPiano();
    expect(stage.note!('luiz', note(60, 84, 1), 1)).toEqual([]);
    expect(stage.note!('rafael', note(60, 84, 1), 1)).toEqual([]);
    expect(stage.note!('huu', note(60, 84, 1), 1)).toEqual(['luiz']);
    hold('huu', { moveX: 1 });
    run(0.2);
    expect(stage.note!('huu', note(62, 84, 2), 2)).toEqual([]);
    // The release of what passed still goes, so that no note hangs.
    expect(stage.note!('huu', note(60, 0, 2.1), 2.1)).toEqual(['luiz']);
  });

  test('a note from the train, or before he is seated, is dropped', () => {
    const { stage, run } = ride(['luiz', 'huu']);
    run(1);
    expect(stage.note!('huu', note(60, 84, 1), 1)).toEqual([]);
  });

  test('more than 20 strikes in a second are held back', () => {
    const { stage } = atPiano();
    const passed = Array.from({ length: 30 }, (_, i) => stage.note!('huu', note(60 + (i % 12), 84, 5 + i * 0.01), 5 + i * 0.01)).filter((to) => to.length > 0);
    expect(passed).toHaveLength(20);
  });

  test('playing counts: he does not walk on by himself', () => {
    const { stage, run, street } = atPiano();
    for (let i = 0; i < 25; i++) {
      stage.note!('huu', note(60, 84, i), i);
      stage.note!('huu', note(60, 0, i + 0.5), i + 0.5);
      run(1);
    }
    expect(street('huu').walk).toMatchObject({ seated: true, pianist: 'huu' });
    run(25);
    expect(street('huu').walk.seated).toBe(false);
  });

  test('a reload at the piano comes back standing at it', () => {
    const { stage, street, run } = atPiano();
    stage.leave('huu');
    run(1);
    stage.join('huu', 'huu');
    expect(street('huu').walk).toMatchObject({ seated: false, x: PIANO_X });
  });
});
