import RAPIER from '@dimforge/rapier3d-compat';
import {
  BASKET, CHARACTER_IDS, DRESS_SECONDS, EARLY_TIREDNESS, FLIGHT_STOPS, LANES_VEHICLES, NEUTRAL_INPUT, RETURN_CLOCK, RIDE_SECONDS, TAKEOFF_SECONDS, TICK_DT, TIP_AT,
  defaultAppearance, newWeek, parseWeek, placeOf, placePos, vec3,
  type CharacterId, type ClientMessage, type InputFields, type ServerMessage, type Week, type World,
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

interface Options {
  characters?: readonly CharacterId[];
  week?: (week: Week) => void;
  saved?: string;
}

async function friday(options: Options = {}) {
  const store = createMemoryWeekStore();
  const week = newWeek();
  week.day = 6;
  options.week?.(week);
  week.morning = JSON.parse(JSON.stringify({ ...week, clock: 0, goals: [], morning: null })) as Week;
  await store.save('dawn', options.saved ?? JSON.stringify(week));
  const room = createRoom(RAPIER, { noun: 'dawn', weekStore: store, random: () => 0.4, log: () => {} }, 0);
  let time = 0;
  const inboxes = new Map<string, ServerMessage[]>();
  const players: RoomPlayer[] = [];
  const links = new Map<string, { send: (data: string) => void; close: () => void }>();
  const join = (id: CharacterId) => {
    const n = inboxes.size + 1;
    const inbox: ServerMessage[] = [];
    const link = { send: (data: string) => { inbox.push(JSON.parse(data) as ServerMessage); }, close: () => {} };
    const player = room.add(`P${n}`, `token-${n}-abcdefghij`, link);
    links.set(player.playerId, link);
    inboxes.set(player.playerId, inbox);
    if (room.phase() === 'lobby') room.setAppearance(player, defaultAppearance(id));
    else player.appearance = defaultAppearance(id);
    players.push(player);
    return player;
  };
  for (const id of options.characters ?? ['luiz']) join(id);
  const admin = players[0]!;
  const holding = new Map<string, Partial<InputFields>>();
  const seqs = new Map<string, number>();
  const run = (ticks: number) => {
    for (let i = 0; i < ticks; i++) {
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
  const seconds = (s: number) => run(Math.round(s / TICK_DT));
  const of = (player: RoomPlayer) => inboxes.get(player.playerId)!;
  const ofType = <T extends ServerMessage['type']>(type: T, player = admin) => of(player).filter((message): message is Extract<ServerMessage, { type: T }> => message.type === type);
  const lastOf = <T extends ServerMessage['type']>(type: T, player = admin) => ofType(type, player).at(-1)!;
  const world = () => room.debugWorld()!;
  const snapOf = (player: RoomPlayer) => world().snapshot().players.find((entry) => entry.playerId === player.playerId)!;
  const state = (player = admin) => lastOf('storyState', player);
  const flight = (player = admin) => state(player).flight!;
  const me = (player: RoomPlayer) => flight(player).friends[player.appearance!.characterId]!;
  const toasts = () => ofType('toast').map((message) => message.text);
  const events = () => ofType('event').map((message) => message.kind);
  const saved = async () => parseWeek((await store.load('dawn'))!)!;
  const tp = (player: RoomPlayer, pos: { x: number; y: number; z: number }) => world().teleportPlayer(player.playerId, vec3(pos.x, pos.y, pos.z));
  const press = (player: RoomPlayer) => {
    holding.set(player.playerId, { use: true });
    run(6);
    holding.set(player.playerId, {});
    run(6);
  };
  const send = (player: RoomPlayer, message: ClientMessage) => {
    if (message.type === 'flightBurner') room.flightBurner(player, message.take);
    else if (message.type === 'flightBurn') room.flightBurn(player, message.way);
    else if (message.type === 'flightGrab') room.flightGrab(player, message.what);
    else if (message.type === 'flightHelp') room.flightHelp(player, message.id);
  };
  const drop = (player: RoomPlayer) => room.hold(player, time);
  const rejoin = (player: RoomPlayer) => room.rejoin(player, links.get(player.playerId)!, time);
  room.configure(admin, { courseId: 'desert', vehicleId: 'lodgy', timeOfDay: 'night', weather: 'sandstorm', chain: false, mode: 'story' });
  await flush();
  for (const player of players.slice(1)) room.setReady(player, true);
  run(2);
  expect(room.start(admin)).toBeNull();
  run(2);

  // The alarm, the villa in the dark, the right shuttle and the ride: up to the take-off.
  const takeoff = () => {
    for (const player of players) room.loaded(player);
    run(2);
    seconds(DRESS_SECONDS + 1);
    expect(world().course.id).toBe('lanes');
    run(32);
    const at = LANES_VEHICLES[state().search!.vehicles.indexOf('shuttle')]!;
    for (const player of players) {
      tp(player, { x: at.x, y: 6, z: at.z + 2.8 });
      seconds(2);
      press(player);
    }
    run(6);
    seconds(RIDE_SECONDS + 0.5);
    expect(world().course.id).toBe('balloon');
    run(32);
  };
  const until = (holds: () => boolean, limit = 600) => {
    for (let i = 0; i < limit * 10 && !holds(); i++) run(6);
    expect(holds()).toBe(true);
  };
  const toPart = (part: string) => until(() => state().flight?.part === part);
  const home = (player: RoomPlayer) => tp(player, vec3(0, flight().basketY + 0.05, 0));
  const stand = (player: RoomPlayer, place: string) => {
    const pos = placePos(placeOf(FLIGHT_STOPS[flight().stop - 1]!, place));
    tp(player, vec3(pos.x + 0.9, pos.y + 0.05, pos.z));
  };
  // Goes to every thing of this stop, takes it and brings it home, by the shortest way there is.
  const fetchAll = (player: RoomPlayer) => {
    const burner = player;
    for (;;) {
      home(burner);
      run(6);
      send(burner, { type: 'flightBurner', take: true });
      run(32);
      const thing = flight(burner).things[0];
      if (!thing) return;
      stand(burner, thing.place);
      run(6);
      send(burner, { type: 'flightGrab', what: thing.id });
      run(6);
      home(burner);
      run(32);
    }
  };

  return { drop, rejoin, room, store, players, admin, join, run, seconds, of, ofType, lastOf, world, snapOf, week: () => room.debugWeek()!, state, flight, me, toasts, events, saved, tp, press, holding, send, takeoff, until, toPart, home, stand, fetchAll };
}

const status = (ctx: Awaited<ReturnType<typeof friday>>, goal: string) => ctx.week().goals.find((entry) => entry.id === goal)!.status;

describe('the ride ends at the take-off', () => {
  test('in one world with no enemies, the clock standing, everyone in the basket', async () => {
    const ctx = await friday({ characters: ['luiz', 'huu'] });
    ctx.takeoff();
    const world = ctx.world();
    expect(ctx.flight()).toMatchObject({ part: 'takeoff', stop: 1 });
    expect(world.snapshot()).toMatchObject({ sky: { shut: true } });
    expect(world.snapshot().enemies ?? []).toEqual([]);
    for (const player of ctx.players) {
      const { pos } = ctx.snapOf(player);
      expect(Math.abs(pos.x)).toBeLessThan(1.5);
      expect(Math.abs(pos.z)).toBeLessThan(2);
    }
    expect(status(ctx, 'shuttle')).toBe('done');
    expect(status(ctx, 'flight')).toBe('pending');
    expect(ctx.state().clock).toBe(0);
    const food = ctx.week().friends.huu.food;
    ctx.seconds(TAKEOFF_SECONDS + 1);
    expect(ctx.world()).toBe(world);
    expect(ctx.flight().part).toBe('stop1');
    expect(ctx.week().friends.huu.food).toBe(food);
    ctx.room.dispose();
  });
  test('each friend is sent the flight as he sees it, at least twice a second, times to a tenth', async () => {
    const ctx = await friday({ characters: ['luiz', 'huu'] });
    ctx.takeoff();
    ctx.toPart('stop1');
    const [luiz, huu] = ctx.players as [RoomPlayer, RoomPlayer];
    ctx.home(luiz);
    ctx.run(6);
    ctx.send(luiz, { type: 'flightBurner', take: true });
    ctx.run(12);
    expect(ctx.flight(huu).burner).toBe('luiz');
    expect(ctx.flight(luiz).things.length + ctx.flight(luiz).gas.length).toBeGreaterThan(ctx.flight(huu).things.length + ctx.flight(huu).gas.length);
    const before = ctx.ofType('storyState').length;
    ctx.seconds(5);
    expect(ctx.ofType('storyState').length - before).toBeGreaterThanOrEqual(10);
    const { left, drift } = ctx.flight();
    for (const value of [left, drift.t]) expect(value * 10).toBeCloseTo(Math.round(value * 10), 6);
    ctx.room.dispose();
  });
});

describe('a whole flight', () => {
  test.each([
    ['one friend', ['luiz'] as CharacterId[]],
    ['two friends', ['luiz', 'huu'] as CharacterId[]],
    ['six friends', [...CHARACTER_IDS]],
  ])('with %s ends at home at 11:00 with what was fetched', async (_name, characters) => {
    const ctx = await friday({ characters, week: (w) => { for (const id of CHARACTER_IDS) w.friends[id].happiness = 40; } });
    ctx.takeoff();
    const tired = ctx.week().friends.luiz.tiredness;
    for (const part of ['stop1', 'stop2', 'stop3', 'stop4']) {
      ctx.toPart(part);
      ctx.fetchAll(ctx.admin);
    }
    const missing = () => Object.values(ctx.flight().friends).flatMap((friend) => friend.missing).length;
    ctx.toPart('board');
    expect(missing()).toBe(0);
    expect(ctx.flight().board!.bestDressed).toEqual(expect.arrayContaining([...characters]));
    expect(ctx.week().friends.luiz.happiness).toBeGreaterThan(40);
    ctx.until(() => ctx.world().course.id === 'villa');
    expect(status(ctx, 'flight')).toBe('done');
    expect(ctx.week().clock).toBeCloseTo(RETURN_CLOCK, 0);
    expect(ctx.week().friends.luiz.tiredness).toBeCloseTo(Math.min(100, tired + EARLY_TIREDNESS), 0);
    expect(ctx.state().flight).toBeUndefined();
    ctx.run(32);
    expect(ctx.snapOf(ctx.admin).pinned).toBeUndefined();
    expect((await ctx.saved()).clock).toBeGreaterThanOrEqual(RETURN_CLOCK);
    ctx.room.dispose();
  });
});

describe('falling and the floor', () => {
  test('a fall is a parachute, −15 and Huu’s phrase, and he is held there whatever he presses', async () => {
    const ctx = await friday({ characters: ['huu', 'luiz'] });
    ctx.takeoff();
    ctx.toPart('stop1');
    const huu = ctx.admin;
    ctx.tp(huu, vec3(8, -19, 8));
    ctx.run(12);
    expect(ctx.me(huu)).toMatchObject({ state: 'chute', health: 85, falls: 1 });
    expect(ctx.ofType('chat').map((message) => message.text)).toContain('le mal est fait');
    const at = ctx.snapOf(huu).pos;
    ctx.holding.set(huu.playerId, { moveY: 1, jump: true });
    ctx.seconds(1);
    expect(ctx.snapOf(huu).pinned).toBe(true);
    expect(ctx.snapOf(huu).pos.y).toBeLessThan(at.y);
    ctx.holding.clear();
    ctx.seconds(8);
    expect(ctx.me(huu).state).toBe('up');
    expect(ctx.snapOf(huu).pinned).toBeUndefined();
    expect(ctx.week().friends.huu.health).toBe(85);
    expect(ctx.snapOf(huu).health).toBe(85);
    ctx.room.dispose();
  });
  test('at zero he sits, a friend beside him helps him up, and the world never calls him downed', async () => {
    const ctx = await friday({ characters: ['huu', 'luiz'], week: (w) => { w.friends.huu.health = 70; } });
    ctx.takeoff();
    ctx.toPart('stop1');
    const [huu, luiz] = ctx.players as [RoomPlayer, RoomPlayer];
    ctx.room.debugFlight()!.friends.huu!.health = 10;
    ctx.tp(huu, vec3(8, -19, 8));
    ctx.seconds(9);
    expect(ctx.me(huu)).toMatchObject({ state: 'down', health: 0 });
    expect(ctx.snapOf(huu).downed).toBeNull();
    const at = ctx.snapOf(huu).pos;
    ctx.tp(luiz, vec3(at.x + 0.8, at.y + 0.05, at.z));
    ctx.run(12);
    ctx.send(luiz, { type: 'flightHelp', id: 'huu' });
    ctx.seconds(4.2);
    expect(ctx.me(huu)).toMatchObject({ state: 'up', health: 30 });
    ctx.room.dispose();
  });
  test('everyone down loses the day: a line says why, and Friday starts from the alarm', async () => {
    const ctx = await friday({ characters: ['huu', 'luiz'] });
    ctx.takeoff();
    ctx.toPart('stop1');
    for (const id of ['huu', 'luiz'] as const) ctx.room.debugFlight()!.friends[id]!.health = 10;
    for (const player of ctx.players) ctx.tp(player, vec3(8, -19, 8));
    ctx.seconds(9);
    expect(ctx.toasts()).toEqual(expect.arrayContaining(['Everyone is down in the basket. Friday starts again from the alarm.', 'Day lost']));
    expect(ctx.world().course.id).toBe('villa');
    expect(ctx.state().dressing).toBeDefined();
    expect(ctx.state().flight).toBeUndefined();
    expect(ctx.week()).toMatchObject({ day: 6, clock: 0 });
    expect(status(ctx, 'shuttle')).toBe('pending');
    expect(ctx.week().friends.huu.health).toBe(100);
    ctx.takeoff();
    expect(ctx.flight()).toMatchObject({ part: 'takeoff', friends: { huu: { falls: 0, health: 100 } } });
    ctx.room.dispose();
  });
});

describe('leaving, joining, reloading and the pause', () => {
  test('who reloads under the parachute is under it again', async () => {
    const ctx = await friday({ characters: ['luiz', 'huu'] });
    ctx.takeoff();
    ctx.toPart('stop1');
    const huu = ctx.players[1]!;
    ctx.tp(huu, vec3(8, -19, 8));
    ctx.seconds(2);
    const y = ctx.snapOf(huu).pos.y;
    ctx.drop(huu);
    ctx.seconds(1);
    expect(ctx.flight().friends.huu).toBeUndefined();
    ctx.rejoin(huu);
    ctx.run(12);
    expect(ctx.me(huu)).toMatchObject({ state: 'chute', falls: 1, health: 85 });
    expect(ctx.snapOf(huu).pinned).toBe(true);
    expect(ctx.snapOf(huu).pos.y).toBeLessThan(y + 0.5);
    expect(ctx.snapOf(huu).pos.y).toBeGreaterThan(y - 1.5);
    ctx.room.dispose();
  });
  // Whatever the world did with him on his return, 3 s on he is where the flight has its friends, as he was.
  describe('a friend who is up is put back above the floor', () => {
    type Ctx = Awaited<ReturnType<typeof friday>>;
    const reload = async (characters: CharacterId[]) => {
      const ctx = await friday({ characters });
      ctx.takeoff();
      ctx.toPart('stop1');
      return ctx;
    };
    const whole = (ctx: Ctx, player: RoomPlayer, health: number, bag: number, at?: { x: number; y: number; z: number }) => {
      ctx.seconds(3);
      const { pos, health: seen } = ctx.snapOf(player);
      expect(pos.y).toBeCloseTo(at?.y ?? ctx.flight().basketY, 1);
      expect(Math.abs(pos.x - (at?.x ?? 0))).toBeLessThan(at ? 0.2 : BASKET.halfX);
      expect(Math.abs(pos.z - (at?.z ?? 0))).toBeLessThan(at ? 0.2 : BASKET.halfZ);
      expect(seen).toBe(health);
      expect(ctx.me(player)).toMatchObject({ state: 'up', health, falls: 0 });
      expect(ctx.me(player).bag).toHaveLength(bag);
    };

    test('alone, back before the next tick: where he stood on a balloon, with what he carries', async () => {
      const ctx = await reload(['luiz']);
      const item = ctx.room.debugFlight()!.items.find((entry) => entry.owner === 'luiz' && entry.stop === 0)!;
      ctx.stand(ctx.admin, item.place);
      ctx.run(12);
      ctx.send(ctx.admin, { type: 'flightGrab', what: item.id });
      ctx.run(12);
      const at = ctx.snapOf(ctx.admin).pos;
      ctx.drop(ctx.admin);
      ctx.rejoin(ctx.admin);
      whole(ctx, ctx.admin, 100, 1, at);
      ctx.room.dispose();
    });

    test('alone in the basket, back after a while', async () => {
      const ctx = await reload(['luiz']);
      ctx.toPart('stop2');
      ctx.drop(ctx.admin);
      ctx.seconds(2);
      ctx.rejoin(ctx.admin);
      whole(ctx, ctx.admin, 100, 0);
      ctx.room.dispose();
    });

    test('away while the balloon moved on to the next stop', async () => {
      const ctx = await reload(['luiz', 'huu']);
      const huu = ctx.players[1]!;
      ctx.drop(huu);
      ctx.toPart('stop2');
      expect(ctx.flight().basketY).toBeGreaterThan(1);
      ctx.rejoin(huu);
      whole(ctx, huu, 100, 0);
      ctx.room.dispose();
    });

    test('away within one stop, while the basket was burned up', async () => {
      const ctx = await reload(['luiz', 'huu']);
      ctx.toPart('stop2');
      const [luiz, huu] = ctx.players as [RoomPlayer, RoomPlayer];
      ctx.home(luiz);
      ctx.run(12);
      ctx.send(luiz, { type: 'flightBurner', take: true });
      ctx.send(luiz, { type: 'flightBurn', way: -1 });
      ctx.seconds(8);
      expect(ctx.flight().level).toBe(0);
      ctx.home(huu);
      ctx.run(12);
      ctx.drop(huu);
      ctx.send(luiz, { type: 'flightBurn', way: 1 });
      ctx.seconds(8);
      expect(ctx.flight().level).toBe(1);
      ctx.rejoin(huu);
      whole(ctx, huu, 100, 0);
      ctx.room.dispose();
    });

    test('during a ride', async () => {
      const ctx = await reload(['luiz', 'huu']);
      const huu = ctx.players[1]!;
      ctx.drop(huu);
      ctx.toPart('ride1');
      ctx.seconds(4);
      ctx.rejoin(huu);
      whole(ctx, huu, 100, 0);
      ctx.room.dispose();
    });

    test('after the basket has tipped: on the sand beside it', async () => {
      const ctx = await reload(['luiz', 'huu']);
      const huu = ctx.players[1]!;
      ctx.drop(huu);
      ctx.until(() => ctx.flight().part === 'sunrise' && ctx.flight().drift.t > TIP_AT);
      ctx.rejoin(huu);
      ctx.seconds(3);
      const { pos } = ctx.snapOf(huu);
      expect(pos.x).toBeGreaterThan(BASKET.halfX + 1);
      expect(pos.y).toBeCloseTo(ctx.flight().basketY - 0.2, 1);
      expect(ctx.me(huu)).toMatchObject({ state: 'up', health: 100, bag: [] });
      expect(ctx.snapOf(huu).health).toBe(100);
      ctx.room.dispose();
    });
  });

  test('one leaves while carrying: it is back on its deck and his own things are out of the count; a newcomer joins the basket', async () => {
    const ctx = await friday({ characters: ['luiz', 'huu'] });
    ctx.takeoff();
    const huu = ctx.players[1]!;
    const item = ctx.room.debugFlight()!.items.find((entry) => entry.owner === 'luiz')!;
    ctx.toPart(`stop${item.stop + 1}`);
    ctx.stand(huu, item.place);
    ctx.run(6);
    ctx.send(huu, { type: 'flightGrab', what: item.id });
    ctx.run(12);
    expect(ctx.flight().friends.huu!.bag).toHaveLength(1);
    ctx.drop(huu);
    ctx.run(12);
    expect(ctx.room.debugFlight()!.items.find((entry) => entry.id === item.id)!.state).toBe('lying');
    expect(ctx.room.debugFlight()!.items.some((entry) => entry.owner === 'huu')).toBe(false);
    const raph = ctx.join('rafael');
    ctx.run(32);
    expect(ctx.flight(raph).friends.rafael).toMatchObject({ state: 'up', missing: [], bag: [] });
    expect(Math.abs(ctx.snapOf(raph).pos.x)).toBeLessThan(1.5);
    ctx.room.dispose();
  });
  test('the pause stops the burner, the clock and the basket', async () => {
    const ctx = await friday({ characters: ['luiz'] });
    ctx.takeoff();
    ctx.toPart('stop1');
    ctx.toPart('stop2');
    ctx.home(ctx.admin);
    ctx.run(12);
    ctx.send(ctx.admin, { type: 'flightBurner', take: true });
    ctx.send(ctx.admin, { type: 'flightBurn', way: -1 });
    ctx.seconds(2);
    ctx.room.pause(ctx.admin, true);
    const { basketY: y, left } = ctx.flight();
    const height = ctx.world().snapshot().sky;
    ctx.send(ctx.admin, { type: 'flightBurn', way: 1 });
    ctx.seconds(20);
    expect(ctx.flight()).toMatchObject({ basketY: y, left });
    expect(ctx.world().snapshot().sky).toEqual(height);
    ctx.room.pause(ctx.admin, false);
    ctx.seconds(8);
    expect(ctx.flight().level).toBe(0);
    ctx.room.dispose();
  });
  test('untimely messages do nothing', async () => {
    const ctx = await friday({ characters: ['luiz'] });
    for (const message of [{ type: 'flightBurner', take: true }, { type: 'flightBurn', way: 1 }, { type: 'flightGrab', what: 'gas' }, { type: 'flightHelp', id: 'huu' }] as const) ctx.send(ctx.admin, message);
    ctx.takeoff();
    ctx.send(ctx.admin, { type: 'flightBurn', way: 1 });
    ctx.send(ctx.admin, { type: 'flightGrab', what: 'gas' });
    ctx.send(ctx.admin, { type: 'flightHelp', id: 'huu' });
    ctx.run(12);
    expect(ctx.me(ctx.admin)).toMatchObject({ state: 'up', bag: [] });
    ctx.room.dispose();
  });
});

describe('the admin’s way back to a checkpoint', () => {
  test('is shut in the air, where the only checkpoint lies under the basket', async () => {
    const ctx = await friday({ characters: ['luiz', 'huu'] });
    ctx.takeoff();
    ctx.toPart('stop2');
    for (const refused of [ctx.room.restartCheckpoint(ctx.admin), ctx.room.adminTool(ctx.admin, 'skipCheckpoint')]) expect(refused).toBe('bad_phase');
    ctx.seconds(2);
    for (const player of ctx.players) expect(ctx.snapOf(player).pos.y).toBeCloseTo(ctx.flight().basketY, 1);
    ctx.room.dispose();
  });
  // Their checkpoint is where those courses began, on the ground, so it stays open.
  test('sets nobody under the floor in the dressing, the lanes or the ride', async () => {
    const ctx = await friday({ characters: ['luiz', 'huu'] });
    const restart = () => {
      expect(ctx.room.restartCheckpoint(ctx.admin)).toBeNull();
      ctx.seconds(3);
      for (const player of ctx.players) {
        const { pos, seat } = ctx.snapOf(player);
        expect(pos.y).toBeGreaterThan(-0.5);
        expect(pos.y).toBeLessThan(1.5);
        expect(seat).toBeNull();
      }
    };
    for (const player of ctx.players) ctx.room.loaded(player);
    ctx.run(2);
    restart();
    expect(ctx.state().dressing).toBeDefined();
    ctx.seconds(DRESS_SECONDS);
    expect(ctx.world().course.id).toBe('lanes');
    ctx.run(32);
    restart();
    const at = LANES_VEHICLES[ctx.state().search!.vehicles.indexOf('shuttle')]!;
    for (const player of ctx.players) {
      ctx.tp(player, { x: at.x, y: 6, z: at.z + 2.8 });
      ctx.seconds(2);
      ctx.press(player);
    }
    ctx.run(6);
    expect(ctx.state().ride).toBeDefined();
    restart();
    ctx.room.dispose();
  });
});

describe('what is kept', () => {
  test('nothing of the flight is saved, and the day tells its moments at night', async () => {
    const ctx = await friday({ characters: ['luiz'] });
    ctx.takeoff();
    ctx.toPart('stop1');
    ctx.tp(ctx.admin, vec3(8, -19, 8));
    ctx.run(12);
    expect(await ctx.saved()).toMatchObject({ clock: 0 });
    ctx.until(() => ctx.world().course.id === 'villa');
    ctx.week().clock = 1e6;
    ctx.until(() => ctx.ofType('daySummary').length > 0);
    expect(ctx.lastOf('daySummary').flight).toMatchObject({ late: false, photo: true, falls: { luiz: 1 }, back: [] });
    ctx.room.dispose();
  });
  test('a week saved before there was a flight opens with it flown', async () => {
    const week = newWeek();
    week.day = 6;
    week.clock = RETURN_CLOCK;
    week.goals = [{ id: 'shuttle', status: 'done' }, { id: 'nap', status: 'pending' }, { id: 'ownGame', status: 'pending' }, { id: 'demo', status: 'pending' }];
    const ctx = await friday({ saved: JSON.stringify(week) });
    expect(status(ctx, 'flight')).toBe('done');
    expect(ctx.world().course.id).toBe('villa');
    expect(ctx.state().flight).toBeUndefined();
    ctx.room.dispose();
  });
  test('the sky adds little to a snapshot of six', async () => {
    const ctx = await friday({ characters: [...CHARACTER_IDS] });
    ctx.takeoff();
    ctx.toPart('stop1');
    ctx.run(6);
    const snapshot = ctx.lastOf('snapshot');
    const whole = JSON.stringify(snapshot).length;
    const sky = JSON.stringify({ sky: snapshot.sky }).length;
    expect(sky).toBeLessThan(100);
    ctx.room.dispose();
  });
});
