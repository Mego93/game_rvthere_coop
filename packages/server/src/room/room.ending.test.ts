import RAPIER from '@dimforge/rapier3d-compat';
import {
  CHARACTER_IDS,
  FLIGHT_PART_SECONDS,
  LAST_PHRASES, PACE, PIANO_X,
  METRO_DOORS_SECONDS,
  METRO_FIRST_STOP_AT,
  METRO_STOP_EVERY,
  NEUTRAL_INPUT,
  TICK_DT,
  defaultAppearance,
  newWeek,
  parseWeek,
  serialiseWeek,
  type CharacterId,
  type FlightSideView,
  type InputFields,
  type MetroSideView,
  type StreetSideView,
  type ServerMessage,
  type Week,
  type WorldEvent,
  type World,
} from '@lodgy/shared';
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { createRoom, type RoomPlayer } from './room';
import { createMemoryWeekStore } from './weekStore';

vi.setConfig({ testTimeout: 120000 });
beforeAll(async () => {
  await RAPIER.init();
});

const flush = async () => {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
};

const FLIGHT = FLIGHT_PART_SECONDS.turbulence + FLIGHT_PART_SECONDS.lookback + FLIGHT_PART_SECONDS.landing;
// s from the train's start to just past the n-th stop's cut.
const cutAt = (n: number) => METRO_FIRST_STOP_AT + METRO_STOP_EVERY * (n - 1) + METRO_DOORS_SECONDS + 3.2;

// A week saved with Luiz at the plane: the villa's gate leads to what is left.
const atPlane = (): Week => {
  const week = newWeek();
  week.day = 7;
  week.clock = 60;
  week.goals = ['pack', 'returnCar', 'plane'].map((id) => ({ id, status: 'done' }));
  week.moments = [{ day: 'sunday', kind: 'coffeePaid', friends: ['huu'], numbers: { dh: 40 } }];
  week.morning = JSON.parse(JSON.stringify({ ...week, clock: 0, goals: [], morning: null })) as Week;
  return week;
};

async function ending(options: { characters?: readonly CharacterId[]; saved?: string; random?: () => number } = {}) {
  const store = createMemoryWeekStore();
  await store.save('home', options.saved ?? serialiseWeek(atPlane()));
  const room = createRoom(RAPIER, { noun: 'home', weekStore: store, random: options.random ?? (() => 0.4), log: () => {} }, 0);
  let time = 0;
  const players: RoomPlayer[] = [];
  const inboxes = new Map<string, ServerMessage[]>();
  const connection = (inbox: ServerMessage[]) => ({ send: (data: string) => void inbox.push(JSON.parse(data) as ServerMessage), close: () => {} });
  const join = (id: CharacterId) => {
    const n = players.length + 1;
    const inbox: ServerMessage[] = [];
    const player = room.add(`P${n}`, `token-${n}-abcdefghij`, connection(inbox));
    if (room.phase() === 'lobby') room.setAppearance(player, defaultAppearance(id));
    else player.appearance = defaultAppearance(id);
    inboxes.set(player.playerId, inbox);
    players.push(player);
    return player;
  };
  for (const id of options.characters ?? CHARACTER_IDS) join(id);
  const admin = players[0]!;
  const pending: WorldEvent[] = [];
  const patched = new WeakSet<World>();
  const holding = new Map<string, Partial<InputFields>>();
  const seqs = new Map<string, number>();
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds / TICK_DT); i++) {
      const world = room.debugWorld();
      if (world && !patched.has(world)) {
        patched.add(world);
        const step = world.step.bind(world);
        world.step = (...args) => [...step(...args), ...pending.splice(0)];
      }
      for (const player of players) {
        const fields = holding.get(player.playerId);
        if (!fields || !player.connected) continue;
        const seq = (seqs.get(player.playerId) ?? 0) + 1;
        seqs.set(player.playerId, seq);
        room.pushInput(player, { ...NEUTRAL_INPUT, ...fields, seq });
      }
      time += TICK_DT;
      room.update(time);
    }
  };
  const of = <T extends ServerMessage['type']>(player: RoomPlayer, type: T) => inboxes.get(player.playerId)!.filter((message): message is Extract<ServerMessage, { type: T }> => message.type === type);
  const last = <T extends ServerMessage['type']>(player: RoomPlayer, type: T) => of(player, type).at(-1)!;
  const view = (player: RoomPlayer) => last(player, 'sideSnapshot').side;
  const stage = (player: RoomPlayer) => {
    const message = last(player, 'stage');
    return 'side' in message ? message.side : message.courseId;
  };
  room.configure(admin, { courseId: 'desert', vehicleId: 'lodgy', timeOfDay: 'night', weather: 'clear', chain: false, mode: 'story' });
  await flush();
  const start = () => {
    for (const player of players.slice(1)) room.setReady(player, true);
    run(TICK_DT * 2);
    expect(room.start(admin)).toBeNull();
    run(TICK_DT * 2);
    for (const player of players) room.loaded(player);
    run(1);
  };
  const toFlight = () => {
    start();
    pending.push({ kind: 'spot', tick: 0, playerId: admin.playerId, spotId: 'gate', spotKind: 'gate' });
    run(5.3);
    expect(room.debugSide()?.kind).toBe('flight');
  };
  const toMetro = () => {
    toFlight();
    run(FLIGHT + 0.2);
    expect(room.debugSide()?.kind).toBe('metro');
  };
  const status = (id: string) => room.debugWeek()!.goals.find((goal) => goal.id === id)!.status;
  const saved = async () => (await store.load('home'))!;
  const rejoin = (player: RoomPlayer) => {
    const inbox: ServerMessage[] = [];
    inboxes.set(player.playerId, inbox);
    room.rejoin(player, connection(inbox), time);
    room.catchUp(player);
    run(0.2);
  };
  const hold = (player: RoomPlayer) => {
    room.hold(player, time);
    run(0.1);
  };
  return { room, store, players, admin, join, run, of, last, view, stage, holding, pending, start, toFlight, toMetro, status, saved, rejoin, hold, now: () => time };
}

describe('the whole ending', () => {
  for (const characters of [CHARACTER_IDS, ['luiz', 'huu'], ['huu'], ['sounile', 'nandan', 'huu']] as const) {
    test(`with ${characters.join(', ')}: the flight, line 14, the walk, then the week is finished`, async () => {
      const ctx = await ending({ characters });
      ctx.toFlight();
      for (const player of ctx.players) {
        expect(ctx.stage(player)).toBe('flight');
        expect(ctx.view(player).kind).toBe('flight');
      }
      ctx.run(FLIGHT + 0.2);
      expect(ctx.status('flightHome')).toBe('done');
      expect(parseWeek(await ctx.saved())!.goals.find((goal) => goal.id === 'flightHome')!.status).toBe('done');
      for (const player of ctx.players) expect(ctx.stage(player)).toBe('metro');
      ctx.run(cutAt(characters.length));
      for (const player of ctx.players) expect(ctx.stage(player)).toBe('street');
      ctx.run(135);
      await flush();
      expect(ctx.room.phase()).toBe('lobby');
      const week = parseWeek(await ctx.saved())!;
      expect(week.finished).toBe(true);
      expect(week.day).toBe(7);
      expect(week.goals.map((goal) => goal.status)).toEqual(['done', 'done', 'done', 'done', 'done']);
      expect(week.cards!.map((card) => card.friend)).toEqual(CHARACTER_IDS);
      expect(ctx.last(ctx.admin, 'lobby').story).toMatchObject({ day: 7, finished: true, cards: week.cards });
      ctx.room.dispose();
    });
  }

  test('the clock and the needs stand still all the way', async () => {
    const ctx = await ending({ characters: ['luiz', 'huu'] });
    ctx.toFlight();
    const before = ctx.room.debugWeek()!;
    ctx.run(20);
    const after = ctx.room.debugWeek()!;
    expect(after.clock).toBe(before.clock);
    expect(after.friends).toEqual(before.friends);
    ctx.room.dispose();
  });

  test('the turbulence beat is the dinner message', async () => {
    const played = async (press: boolean) => {
      const ctx = await ending({ characters: ['huu'] });
      ctx.toFlight();
      const flight = () => (ctx.room.debugSide()!.viewFor('p1') as FlightSideView).flight;
      let beat = -1;
      for (let i = 0; i < 600; i++) {
        const next = flight().beat!;
        if (press && next.in < 0.05 && next.index !== beat) ctx.room.dinnerBeat(ctx.admin, (beat = next.index), 0);
        ctx.run(TICK_DT);
      }
      const { flying } = flight();
      ctx.room.dispose();
      return flying;
    };
    expect(await played(true)).toBe(0);
    expect(await played(false)).toBeGreaterThan(0);
  });
});

describe('a week taken up again', () => {
  test('one saved before there were moments opens, and its gate leads to the flight', async () => {
    const old = JSON.parse(serialiseWeek(atPlane())) as { moments?: unknown; morning: { moments?: unknown } };
    delete old.moments;
    delete old.morning.moments;
    const ctx = await ending({ characters: ['huu'], saved: JSON.stringify(old) });
    ctx.toFlight();
    ctx.room.dispose();
  });

  test('one saved with the flight done: the gate leads to line 14', async () => {
    const week = atPlane();
    week.goals.push({ id: 'flightHome', status: 'done' }, { id: 'walkHome', status: 'pending' });
    const ctx = await ending({ characters: ['huu'], saved: serialiseWeek(week) });
    ctx.start();
    ctx.pending.push({ kind: 'spot', tick: 0, playerId: ctx.admin.playerId, spotId: 'gate', spotKind: 'gate' });
    ctx.run(5.3);
    expect(ctx.stage(ctx.admin)).toBe('metro');
    ctx.room.dispose();
  });

  test('messages of other days do nothing on the way home', async () => {
    const ctx = await ending({ characters: ['luiz', 'huu'] });
    const [luiz] = ctx.players as [RoomPlayer];
    ctx.toMetro();
    ctx.room.beat(luiz, 'x');
    ctx.room.float(luiz, true);
    ctx.room.golfShot(luiz, { yaw: 0, power: 1, curve: 0 });
    ctx.room.attendantParks(luiz);
    ctx.room.dinnerBeat(luiz, 0, 0);
    ctx.room.massagePress(luiz, 0, 0, 0);
    ctx.room.flightBurner(luiz, true);
    ctx.room.loaded(luiz);
    ctx.room.phone(luiz, { kind: 'withdraw', amount: 10 });
    expect(ctx.room.haggle(luiz, 's', 'accept', undefined)).toBe('cannot_buy');
    expect(ctx.room.outfit(luiz, null)).toBe('cannot_buy');
    ctx.room.restartCheckpoint(ctx.admin);
    ctx.run(1);
    expect(ctx.room.debugSide()!.kind).toBe('metro');
    ctx.room.dispose();
  });
});

describe('cut off', () => {
  test('two friends after the cut get neither each other’s snapshots nor talk, and the carriage does not hear them', async () => {
    const ctx = await ending({ characters: ['luiz', 'huu', 'rafael', 'nandan'] });
    const [luiz, huu, rafael, nandan] = ctx.players as [RoomPlayer, RoomPlayer, RoomPlayer, RoomPlayer];
    ctx.toMetro();
    ctx.run(cutAt(2));
    expect([ctx.stage(luiz), ctx.stage(huu), ctx.stage(rafael), ctx.stage(nandan)]).toEqual(['street', 'street', 'metro', 'metro']);
    const clear = () => ctx.players.map((player) => ctx.of(player, 'chat').length + ctx.of(player, 'emote').length);
    const before = clear();
    ctx.room.chat(luiz, 'hello?', ctx.now());
    ctx.room.chat(huu, 'anyone?', ctx.now());
    ctx.room.emote(luiz, 'wave', ctx.now());
    ctx.room.complain(luiz);
    ctx.run(0.2);
    expect(clear()).toEqual(before);
    expect(ctx.of(rafael, 'complain')).toEqual([]);
    ctx.room.chat(rafael, 'still here', ctx.now());
    ctx.room.emote(rafael, 'dab', ctx.now());
    ctx.run(0.2);
    expect(clear()).toEqual(before.map((n, i) => n + (i >= 2 ? 2 : 0)));
    // Each sees only his own street.
    expect(ctx.view(luiz).kind).toBe('street');
    expect(JSON.stringify(ctx.view(luiz))).not.toContain('huu');
    // Nor on a reload, and not what was said while he was away.
    ctx.hold(huu);
    ctx.rejoin(huu);
    expect(ctx.of(huu, 'chat').map((line) => line.text)).toEqual([]);
    ctx.room.dispose();
  });

  test('the order of the stops is in no message', async () => {
    const ctx = await ending();
    ctx.toMetro();
    ctx.run(METRO_FIRST_STOP_AT + 2);
    const keys = new Set<string>();
    const walk = (value: unknown) => {
      if (!value || typeof value !== 'object') return;
      for (const [key, inner] of Object.entries(value)) {
        keys.add(key);
        walk(inner);
      }
    };
    for (const player of ctx.players) ctx.of(player, 'sideSnapshot').filter((message) => message.side.kind === 'metro').forEach(walk);
    for (const secret of ['queue', 'draws', 'nextAt']) expect(keys).not.toContain(secret);
    expect(ctx.of(ctx.admin, 'sideSnapshot').at(-1)!.side).not.toHaveProperty('metro.seed');
    ctx.room.dispose();
  });

  test('the last word: his phrase by the chat, shown to those still aboard', async () => {
    const ctx = await ending({ characters: ['luiz', 'huu'] });
    const [luiz, huu] = ctx.players as [RoomPlayer, RoomPlayer];
    ctx.toMetro();
    ctx.run(METRO_FIRST_STOP_AT + 1);
    ctx.room.chat(luiz, LAST_PHRASES.luiz, ctx.now());
    ctx.run(0.2);
    expect((ctx.view(huu) as MetroSideView).metro.lastWord).toEqual({ kind: 'phrase', text: LAST_PHRASES.luiz });
    ctx.room.emote(luiz, 'wave', ctx.now());
    ctx.run(0.2);
    expect((ctx.view(huu) as MetroSideView).metro.lastWord).toEqual({ kind: 'emote', emote: 'wave' });
    expect((ctx.view(huu) as MetroSideView).card!.friend).toBe('luiz');
    ctx.room.dispose();
  });
});

describe('pause, reload and coming late', () => {
  test('pause stops the train and the street', async () => {
    const ctx = await ending({ characters: ['luiz', 'huu'] });
    ctx.toMetro();
    ctx.run(cutAt(1));
    ctx.room.pause(ctx.admin, true);
    const frozen = JSON.stringify([ctx.room.debugSide()!.viewFor('p1'), ctx.room.debugSide()!.viewFor('p2')]);
    ctx.run(60);
    expect(JSON.stringify([ctx.room.debugSide()!.viewFor('p1'), ctx.room.debugSide()!.viewFor('p2')])).toBe(frozen);
    ctx.room.dispose();
  });

  test('a reload in the flight, in the carriage and in the street is back where it was', async () => {
    const ctx = await ending({ characters: ['luiz', 'huu', 'rafael'] });
    const [luiz, huu] = ctx.players as [RoomPlayer, RoomPlayer];
    ctx.toFlight();
    ctx.hold(huu);
    ctx.rejoin(huu);
    expect(ctx.stage(huu)).toBe('flight');
    ctx.run(FLIGHT);
    ctx.hold(huu);
    ctx.rejoin(huu);
    expect(ctx.stage(huu)).toBe('metro');
    ctx.run(cutAt(1));
    ctx.holding.set(luiz.playerId, { moveX: 1 });
    ctx.run(3);
    ctx.holding.delete(luiz.playerId);
    ctx.run(1);
    const x = (ctx.view(luiz) as { walk: { x: number } }).walk.x;
    ctx.hold(luiz);
    ctx.rejoin(luiz);
    expect(ctx.stage(luiz)).toBe('street');
    expect((ctx.view(luiz) as { walk: { x: number } }).walk.x).toBeCloseTo(x, 5);
    ctx.room.dispose();
  });

  test('a friend who joins takes the place where the group is', async () => {
    const ctx = await ending({ characters: ['huu'] });
    ctx.toFlight();
    const seated = ctx.join('rafael');
    ctx.room.catchUp(seated);
    ctx.run(0.2);
    expect(ctx.stage(seated)).toBe('flight');
    ctx.run(FLIGHT);
    expect(ctx.stage(seated)).toBe('metro');
    ctx.run(cutAt(2));
    const late = ctx.join('nandan');
    ctx.room.catchUp(late);
    ctx.run(0.2);
    expect(ctx.stage(late)).toBe('street');
    ctx.room.dispose();
  });

  test('everybody leaving after the last stop finishes the week', async () => {
    const ctx = await ending({ characters: ['luiz', 'huu'] });
    ctx.toMetro();
    ctx.run(cutAt(2));
    for (const player of ctx.players) ctx.hold(player);
    await flush();
    expect(ctx.room.phase()).toBe('lobby');
    expect(parseWeek(await ctx.saved())!.finished).toBe(true);
    ctx.room.dispose();
  });

  test('everybody leaving before it does not', async () => {
    const ctx = await ending({ characters: ['luiz', 'huu'] });
    ctx.toMetro();
    ctx.run(cutAt(1));
    for (const player of ctx.players) ctx.hold(player);
    await flush();
    expect(parseWeek(await ctx.saved())!.finished).toBeUndefined();
    ctx.room.dispose();
  });
});

describe('a moment away is not a stop lost', () => {
  const METRO_GRACE = 30;
  const street = (ctx: Awaited<ReturnType<typeof ending>>, player: RoomPlayer) => (ctx.view(player) as StreetSideView).walk;

  // The others drop while the first doors are open, and the first friend off is the last one aboard.
  const dropped = async (characters: readonly CharacterId[]) => {
    const ctx = await ending({ characters });
    ctx.toMetro();
    ctx.run(METRO_FIRST_STOP_AT + 1);
    for (const player of ctx.players.slice(1)) ctx.hold(player);
    ctx.run(METRO_DOORS_SECONDS + 3);
    expect(ctx.stage(ctx.admin)).toBe('street');
    return ctx;
  };

  test('with two: back after the last one aboard got off, he still has his stop, and the street waits for him', async () => {
    const ctx = await dropped(['luiz', 'huu']);
    const [luiz, huu] = ctx.players as [RoomPlayer, RoomPlayer];
    ctx.run(15);
    expect(street(ctx, luiz).left).toBeNull();
    ctx.rejoin(huu);
    expect(ctx.stage(huu)).toBe('metro');
    expect((ctx.view(huu) as MetroSideView).metro.aboard).toEqual(['huu']);
    for (let i = 0; i < 600 && ctx.stage(huu) !== 'street'; i++) ctx.run(0.1);
    expect(ctx.stage(huu)).toBe('street');
    ctx.run(12);
    expect(street(ctx, huu).left).toBeCloseTo(45, 0);
    expect(street(ctx, luiz).left).toBeCloseTo(street(ctx, huu).left!, 5);
    ctx.room.dispose();
  });

  test('with three, two of them away: each who comes back in time has a stop', async () => {
    const ctx = await dropped(['luiz', 'huu', 'rafael']);
    const [luiz, huu, rafael] = ctx.players as [RoomPlayer, RoomPlayer, RoomPlayer];
    ctx.run(10);
    ctx.rejoin(huu);
    expect(ctx.stage(huu)).toBe('metro');
    ctx.run(METRO_STOP_EVERY + METRO_DOORS_SECONDS + 3);
    expect(ctx.stage(huu)).toBe('street');
    expect(street(ctx, luiz).left).toBeNull();
    ctx.run(10);
    ctx.rejoin(rafael);
    expect(ctx.stage(rafael)).toBe('metro');
    ctx.run(METRO_STOP_EVERY + METRO_DOORS_SECONDS + 3);
    expect(ctx.stage(rafael)).toBe('street');
    ctx.room.dispose();
  });

  test('one who stays away is waited for no longer than the train waits', async () => {
    const ctx = await dropped(['luiz', 'huu']);
    expect(street(ctx, ctx.admin).left).toBeNull();
    ctx.run(METRO_GRACE);
    expect(street(ctx, ctx.admin).left).toBeGreaterThan(30);
    ctx.room.dispose();
  });

  test('the street’s seed says nothing about the train’s', async () => {
    const seedWith = async (random: () => number) => {
      const ctx = await ending({ characters: ['huu'], random });
      ctx.toMetro();
      ctx.run(cutAt(1));
      const { seed } = ctx.view(ctx.admin) as StreetSideView;
      ctx.room.dispose();
      return seed;
    };
    expect(await seedWith(() => 0.25)).not.toBe(await seedWith(() => 0.75));
  });
});

describe('afterwards', () => {
  const finishedSave = async () => {
    const ctx = await ending({ characters: ['luiz', 'huu'] });
    ctx.toMetro();
    ctx.run(cutAt(2) + 135);
    await flush();
    const json = await ctx.saved();
    ctx.room.dispose();
    return json;
  };

  test('a finished week opens as finished, cannot be started, and can be reset', async () => {
    const saved = await finishedSave();
    const ctx = await ending({ characters: ['luiz', 'huu'], saved });
    const week = parseWeek(saved)!;
    expect(ctx.last(ctx.admin, 'lobby').story).toMatchObject({ finished: true, cards: week.cards });
    ctx.room.setReady(ctx.players[1]!, true);
    ctx.run(1);
    expect(ctx.room.start(ctx.admin)).toBe('bad_phase');
    expect(ctx.room.resetWeek(ctx.admin)).toBeNull();
    await flush();
    expect(ctx.last(ctx.admin, 'lobby').story!.finished).toBeUndefined();
    expect(parseWeek(await ctx.saved())!.day).toBe(1);
    ctx.room.dispose();
  });

  test('watching again starts in the metro and leaves the saved week as it was, byte for byte', async () => {
    const saved = await finishedSave();
    const ctx = await ending({ characters: ['luiz', 'huu'], saved });
    const written = await ctx.saved();
    expect(ctx.room.watchEnding(ctx.players[1]!)).toBe('not_admin');
    expect(ctx.room.watchEnding(ctx.admin)).toBeNull();
    ctx.run(0.2);
    expect(ctx.stage(ctx.admin)).toBe('metro');
    expect(ctx.last(ctx.admin, 'lobby').phase).toBe('playing');
    ctx.hold(ctx.players[1]!);
    ctx.rejoin(ctx.players[1]!);
    ctx.run(cutAt(2) + 135);
    await flush();
    expect(ctx.room.phase()).toBe('lobby');
    expect(await ctx.saved()).toBe(written);
    // And again, ended by the admin in the middle.
    expect(ctx.room.watchEnding(ctx.admin)).toBeNull();
    ctx.run(5);
    expect(ctx.room.toLobby(ctx.admin)).toBeNull();
    await flush();
    expect(await ctx.saved()).toBe(written);
    ctx.room.dispose();
  });

  test('watching is only for a finished week', async () => {
    const ctx = await ending({ characters: ['huu'] });
    expect(ctx.room.watchEnding(ctx.admin)).toBe('bad_phase');
    ctx.room.dispose();
  });
});

describe('Huu’s piano', () => {
  test('his notes reach a friend in his street, and nobody on the train', async () => {
    const ctx = await ending({ characters: ['luiz', 'huu', 'rafael', 'nandan'] });
    const [luiz, huu, rafael, nandan] = ctx.players as [RoomPlayer, RoomPlayer, RoomPlayer, RoomPlayer];
    ctx.toMetro();
    ctx.run(cutAt(2));
    ctx.run(8);
    const send = (player: RoomPlayer, fields: Partial<InputFields>, seconds: number) => {
      ctx.holding.set(player.playerId, fields);
      ctx.run(seconds);
    };
    send(huu, { moveX: 1 }, PIANO_X / PACE);
    send(huu, {}, 0.1);
    send(huu, { use: true }, 0.1);
    send(huu, {}, 0.2);
    const walk = (ctx.view(huu) as StreetSideView).walk;
    expect(walk).toMatchObject({ seated: true, canPlay: true });
    ctx.room.pianoNote(huu, { note: 60, strength: 84, at: 1 }, ctx.now());
    ctx.room.pianoNote(huu, { note: 60, strength: 0, at: 1.4 }, ctx.now());
    ctx.room.pianoNote(rafael, { note: 61, strength: 84, at: 2 }, ctx.now());
    ctx.room.pianoNote(luiz, { note: 62, strength: 84, at: 2 }, ctx.now());
    expect(ctx.of(luiz, 'pianoNote')).toEqual([{ type: 'pianoNote', note: 60, strength: 84, at: 1 }, { type: 'pianoNote', note: 60, strength: 0, at: 1.4 }]);
    for (const player of [huu, rafael, nandan]) expect(ctx.of(player, 'pianoNote')).toEqual([]);
    ctx.room.dispose();
  });

  test('a pause refuses his strikes, never a release', async () => {
    const ctx = await ending({ characters: ['luiz', 'huu'] });
    const [luiz, huu] = ctx.players as [RoomPlayer, RoomPlayer];
    ctx.toMetro();
    ctx.run(cutAt(2));
    ctx.run(8);
    const send = (fields: Partial<InputFields>, seconds: number) => {
      ctx.holding.set(huu.playerId, fields);
      ctx.run(seconds);
    };
    send({ moveX: 1 }, PIANO_X / PACE);
    send({}, 0.1);
    send({ use: true }, 0.1);
    send({}, 0.2);
    ctx.room.pianoNote(huu, { note: 60, strength: 84, at: 1 }, ctx.now());
    expect(ctx.room.pause(ctx.admin, true)).toBeNull();
    ctx.room.pianoNote(huu, { note: 62, strength: 84, at: 1.2 }, ctx.now());
    ctx.room.pianoNote(huu, { note: 60, strength: 0, at: 1.4 }, ctx.now());
    expect(ctx.of(luiz, 'pianoNote').map((m) => [m.note, m.strength])).toEqual([[60, 84], [60, 0]]);
    ctx.room.dispose();
  });
});
