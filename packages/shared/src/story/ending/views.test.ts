import { describe, expect, test } from 'vitest';
import { parseClientMessage, parseServerMessage } from '../../protocol';
import { flightView as homeFlightView, newFlight as newHomeFlight } from '../homeward/flight';
import { metroView, newMetro } from '../homeward/metro';
import { closeMetro, enterStreet, newWalkHome, stepWalkHome, walkView } from '../walkHomePiano/street';
import { newWeek, parseWeek, serialiseWeek } from '../week';
import { friendFacts } from './facts';

const moment = { day: 'sunday', kind: 'coffeePaid', friends: ['huu'], numbers: { dh: 40 } };
const card = { friend: 'huu', id: 'name', title: 'A name to remember', number: 3, unit: ['letter', 'letters'] };

describe('the messages of the ending', () => {
  test('its three stages have no course', () => {
    for (const side of ['flight', 'metro', 'street']) expect(parseServerMessage(JSON.stringify({ type: 'stage', side }))).toEqual({ type: 'stage', side });
  });

  const street = () => {
    const home = newWalkHome();
    enterStreet(home, 'huu');
    return home;
  };
  const sideOf = (home: ReturnType<typeof street>) => ({ kind: 'street', walk: walkView(home, 'huu')!, idle: 0, seed: 1 });
  const views = () => [
    { kind: 'flight', present: ['huu'], flight: homeFlightView(newHomeFlight({ seed: 1, moments: [moment], present: ['huu'] })) },
    { kind: 'metro', metro: metroView(newMetro({ seed: 1, present: ['huu', 'luiz'] })), figures: [{ id: 'huu', x: 1.75, yaw: 0, moving: false }], card },
    sideOf(street()),
  ];

  test('each view travels in a side snapshot, and a broken one is refused', () => {
    for (const side of views()) {
      const message = { type: 'sideSnapshot', tick: 1, ackSeq: 0, side: JSON.parse(JSON.stringify(side)) };
      expect(parseServerMessage(JSON.stringify(message)), side.kind).toEqual(message);
      const broken = { ...message, side: { kind: side.kind } };
      expect(parseServerMessage(JSON.stringify(broken)), side.kind).toBeNull();
    }
  });

  test('the street travels at every moment of its end, and each broken part of it is refused', () => {
    const message = (side: unknown) => JSON.stringify({ type: 'sideSnapshot', tick: 1, ackSeq: 0, side });
    const home = street();
    closeMetro(home);
    for (let i = 0; i < 125; i++) {
      stepWalkHome(home, 1, {});
      expect(parseServerMessage(message(sideOf(home))), `${i} s`).not.toBeNull();
    }
    const good = sideOf(street());
    const parts = { x: 'a', speed: null, facing: 0, auto: 1, seated: 1, canSit: 1, canPlay: 1, left: 'a', doorX: 'a', stage: 'nowhere', into: null, length: null, pianist: 'luiz' };
    for (const [name, value] of Object.entries(parts)) expect(parseServerMessage(message({ ...good, walk: { ...good.walk, [name]: value } })), name).toBeNull();
    expect(parseServerMessage(message({ ...good, seed: undefined }))).toBeNull();
  });

  test('Huu\'s notes travel both ways, and a message with a bad note or too many is refused whole', () => {
    const note = { note: 60, strength: 80, at: 12.5 };
    for (const parse of [parseClientMessage, parseServerMessage]) {
      expect(parse(JSON.stringify({ type: 'piano', notes: [{ ...note, extra: 1 }], more: 2 }))).toEqual({ type: 'piano', notes: [note] });
      for (const notes of [undefined, [], [note, { ...note, note: 20 }], [{ ...note, at: null }], Array.from({ length: 43 }, () => note)]) expect(parse(JSON.stringify({ type: 'piano', notes }))).toBeNull();
    }
    expect(JSON.stringify({ type: 'piano', notes: Array.from({ length: 42 }, () => ({ note: 60, strength: 127, at: 123456.789012345 })) }).length).toBeLessThan(4096);
  });

  test('the lobby of a finished week carries the six cards, and the admin may ask to watch again', () => {
    const lobby = { type: 'lobby', room: 'r', phase: 'lobby', players: [], adminId: null, courseId: 'desert', vehicleId: 'lodgy', timeOfDay: 'night', weather: 'clear', chain: false, mode: 'story', story: { day: 7, finishedDays: [], finished: true, cards: [card] } };
    expect(parseServerMessage(JSON.stringify(lobby))).toEqual(lobby);
    expect(parseServerMessage(JSON.stringify({ ...lobby, story: { ...lobby.story, cards: [{ friend: 'huu' }] } }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ type: 'watchEnding', extra: 1 }))).toEqual({ type: 'watchEnding' });
  });
});

describe('the week remembers', () => {
  test('a new week has no moments, and one saved before there were any opens with none', () => {
    expect(newWeek().moments).toEqual([]);
    const old = JSON.parse(serialiseWeek(newWeek())) as Record<string, unknown> & { morning: Record<string, unknown> };
    delete old.moments;
    delete old.morning.moments;
    const read = parseWeek(JSON.stringify(old))!;
    expect(read.moments).toEqual([]);
    expect(read.morning!.moments).toEqual([]);
  });

  test('keeps good moments, drops the rest, and keeps a finished week finished with its cards', () => {
    const week = { ...newWeek(), moments: [moment, { day: 'sunday', kind: 'nothing' }, 7], finished: true, cards: [card] };
    const read = parseWeek(JSON.stringify(week))!;
    expect(read.moments).toEqual([moment]);
    expect(read.finished).toBe(true);
    expect(read.cards).toEqual([card]);
    const odd = parseWeek(JSON.stringify({ ...newWeek(), finished: 'yes', cards: [{ friend: 'nobody' }] }))!;
    expect(odd.finished).toBeUndefined();
    expect(odd.cards).toBeUndefined();
  });
});

test('the lines beside the new one still parse as themselves', () => {
  for (const type of ['start', 'complain', 'resetWeek', 'next']) expect(parseClientMessage(JSON.stringify({ type }))).toEqual({ type });
});

test('the cards are told what the week knows of each friend', () => {
  const week = newWeek();
  week.friends.huu.cash = 12;
  const { health, food, happiness, tiredness, bank } = week.friends.huu;
  expect(friendFacts(week).huu).toEqual({ health, food, happiness, tiredness, cash: 12, bank });
});
