import { describe, expect, test } from 'vitest';
import { parseClientMessage, parseServerMessage } from '../../protocol';
import { flightView as homeFlightView, newFlight as newHomeFlight } from '../homeward/flight';
import { metroView, newMetro } from '../homeward/metro';
import { joinStreet, newWalkHome, walkView } from '../walkHome/walk';
import { newWeek, parseWeek, serialiseWeek } from '../week';
import { friendFacts } from './facts';

const moment = { day: 'sunday', kind: 'coffeePaid', friends: ['huu'], numbers: { dh: 40 } };
const card = { friend: 'huu', id: 'name', title: 'A name to remember', number: 3, unit: ['letter', 'letters'] };

describe('the messages of the ending', () => {
  test('its three stages have no course', () => {
    for (const side of ['flight', 'metro', 'street']) expect(parseServerMessage(JSON.stringify({ type: 'stage', side }))).toEqual({ type: 'stage', side });
  });

  const street = () => {
    const home = newWalkHome({ riding: [], seed: 1 });
    joinStreet(home, 'huu');
    return walkView(home, 'huu')!;
  };
  const views = () => [
    { kind: 'flight', present: ['huu'], flight: homeFlightView(newHomeFlight({ seed: 1, moments: [moment], present: ['huu'] })) },
    { kind: 'metro', metro: metroView(newMetro({ seed: 1, present: ['huu', 'luiz'] })), figures: [{ id: 'huu', x: 1.75, yaw: 0, moving: false }], card },
    { kind: 'street', walk: street(), idle: 0 },
  ];

  test('each view travels in a side snapshot, and a broken one is refused', () => {
    for (const side of views()) {
      const message = { type: 'sideSnapshot', tick: 1, ackSeq: 0, side: JSON.parse(JSON.stringify(side)) };
      expect(parseServerMessage(JSON.stringify(message)), side.kind).toEqual(message);
      const broken = { ...message, side: { kind: side.kind } };
      expect(parseServerMessage(JSON.stringify(broken)), side.kind).toBeNull();
    }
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
