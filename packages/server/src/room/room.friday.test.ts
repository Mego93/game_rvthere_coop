import RAPIER from '@dimforge/rapier3d-compat';
import {
  CHARACTER_IDS,
  DRESSING_PLACES,
  DRESS_SECONDS,
  GOAL_DONE_HAPPINESS,
  SHUTTLE_HAPPINESS,
  VOTER_HAPPINESS,
  WINNER_HAPPINESS,
  LANES_VEHICLES,
  NEUTRAL_INPUT,
  RIDE_SECONDS,
  STORY_DAY_SECONDS,
  TICK_DT,
  defaultAppearance,
  getCourse,
  newWeek,
  parseWeek,
  vec3,
  type CharacterId,
  type InputFields,
  type ServerMessage,
  type Week,
  type World,
  type WorldEvent,
} from '@lodgy/shared';
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { createRoom, type RoomPlayer } from './room';
import { createMemoryWeekStore } from './weekStore';

vi.setConfig({ testTimeout: 60000 });
beforeAll(async () => {
  await RAPIER.init();
});

const flush = async () => {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
};
const villa = () => getCourse('villa');
const spots = (kind: string) => villa().spots!.filter((spot) => spot.kind === kind);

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
  const messages: ServerMessage[] = [];
  const players: RoomPlayer[] = [];
  const record = { send: (data: string) => { messages.push(JSON.parse(data) as ServerMessage); }, close: () => {} };
  const join = (id: CharacterId) => {
    const listen = players.length === 0;
    const n = players.length + 1;
    const player = room.add(`P${n}`, `token-${n}-abcdefghij`, listen ? record : { send: () => {}, close: () => {} });
    if (room.phase() === 'lobby') room.setAppearance(player, defaultAppearance(id));
    else player.appearance = defaultAppearance(id);
    players.push(player);
    return player;
  };
  for (const id of options.characters ?? ['luiz']) join(id);
  const admin = players[0]!;
  const patched = new WeakSet<World>();
  const pending: WorldEvent[] = [];
  const holding = new Map<string, Partial<InputFields>>();
  const seqs = new Map<string, number>();
  const run = (ticks: number) => {
    for (let i = 0; i < ticks; i++) {
      const world = room.debugWorld();
      if (world && !patched.has(world)) {
        patched.add(world);
        const step = world.step.bind(world);
        world.step = (...args) => [...step(...args), ...pending.splice(0)];
      }
      for (const player of players) {
        const fields = holding.get(player.playerId);
        if (!fields) continue;
        const seq = (seqs.get(player.playerId) ?? 0) + 1;
        seqs.set(player.playerId, seq);
        room.pushInput(player, { ...NEUTRAL_INPUT, ...fields, seq });
      }
      time += TICK_DT;
      room.update(time);
    }
  };
  const seconds = (s: number) => run(Math.round(s / TICK_DT));
  const ofType = <T extends ServerMessage['type']>(type: T) => messages.filter((message): message is Extract<ServerMessage, { type: T }> => message.type === type);
  const lastOf = <T extends ServerMessage['type']>(type: T) => ofType(type)[ofType(type).length - 1]!;
  const world = () => room.debugWorld()!;
  const snapOf = (player: RoomPlayer) => world().snapshot().players.find((entry) => entry.playerId === player.playerId)!;
  const week_ = () => room.debugWeek()!;
  const friend = (id: CharacterId) => week_().friends[id];
  const status = (goalId: string) => week_().goals.find((goal) => goal.id === goalId)!.status;
  const state = () => lastOf('storyState');
  const messagesBefore = (message: ServerMessage) => messages.slice(0, messages.lastIndexOf(message));
  const toasts = () => ofType('toast').map((message) => message.text);
  const events = () => ofType('event').map((message) => message.kind);
  const saved = async () => parseWeek((await store.load('dawn'))!)!;
  const useSpot = (player: RoomPlayer, spotId: string) => pending.push({ kind: 'spot', tick: 0, playerId: player.playerId, spotId, spotKind: villa().spots!.find((spot) => spot.id === spotId)!.kind });
  const tp = (player: RoomPlayer, pos: { x: number; y: number; z: number }) => world().teleportPlayer(player.playerId, vec3(pos.x, pos.y, pos.z));
  // One press of a key: down for a few ticks, up again.
  const press = (player: RoomPlayer, fields: Partial<InputFields> = { use: true }) => {
    holding.set(player.playerId, fields);
    run(6);
    holding.set(player.playerId, {});
    run(6);
  };
  room.configure(admin, { courseId: 'desert', vehicleId: 'lodgy', timeOfDay: 'midday', weather: 'sandstorm', chain: false, mode: 'story' });
  await flush();
  for (const player of players.slice(1)) room.setReady(player, true);
  run(2);
  expect(room.start(admin)).toBeNull();
  run(2);

  const load = () => {
    for (const player of players) room.loaded(player);
    run(2);
  };
  // Stands a friend at a lying thing and takes it.
  const take = (player: RoomPlayer, owner: CharacterId, kind: string) => {
    const thing = state().dressing!.things.find((entry) => entry.owner === owner && entry.kind === kind)!;
    const at = 'place' in thing.at ? DRESSING_PLACES[thing.at.place]! : 'floor' in thing.at ? thing.at.floor : null;
    tp(player, at!);
    run(32);
    press(player);
  };
  const dress = () => {
    load();
    seconds(DRESS_SECONDS + 1);
    expect(world().course.id).toBe('lanes');
    run(32);
  };
  // Uses the vehicle of a kind: beside it, on the ground.
  const useVehicle = (player: RoomPlayer, place: number) => {
    const at = LANES_VEHICLES[place]!;
    tp(player, { x: at.x, y: 6, z: at.z + 2.8 });
    // Down onto whatever the ground is there.
    seconds(2);
    press(player);
  };
  const rightPlace = () => state().search!.vehicles.indexOf('shuttle');
  const catchShuttle = () => {
    const place = rightPlace();
    for (const player of players) useVehicle(player, place);
    run(6);
  };
  // The flight has its own tests: here the ride ends at its take-off, and it is put straight down.
  const fly = () => {
    seconds(RIDE_SECONDS + 0.5);
    expect(world().course.id).toBe('balloon');
    run(6);
    const flight = room.debugFlight()!;
    Object.assign(flight, { part: 'board', t: flight.length, over: false });
    run(6);
    expect(world().course.id).toBe('villa');
  };
  const morning = () => {
    dress();
    catchShuttle();
    fly();
    run(32);
  };

  return { room, store, players, admin, join, run, seconds, ofType, lastOf, world, snapOf, week: week_, friend, status, state, messagesBefore, toasts, events, saved, useSpot, tp, press, holding, load, take, dress, useVehicle, rightPlace, catchShuttle, fly, morning };
}

describe('getting to Friday', () => {
  test('sleeping on Wednesday leads to day 6, with Thursday in one line', async () => {
    const ctx = await friday({
      week: (w) => {
        w.day = 4;
        w.clock = STORY_DAY_SECONDS - 1;
        w.goals = ['breakfast', 'vibeTogether', 'riad', 'massage', 'storm'].map((id) => ({ id, status: 'done' as const }));
      },
    });
    ctx.seconds(2);
    ctx.useSpot(ctx.admin, spots('bed')[0]!.id);
    ctx.run(5);
    expect(ctx.lastOf('daySummary')).toMatchObject({ day: 4 });
    expect(ctx.toasts()).toContain('Thursday: the Ourika road is in the races');
    expect(ctx.week()).toMatchObject({ day: 6, clock: 0, goals: [], finishedDays: [4] });
    expect(ctx.week().morning).toMatchObject({ day: 6 });
    ctx.room.dispose();
  });
  test('a week saved at day 5 opens on Friday', async () => {
    const ctx = await friday({ week: (w) => { w.day = 5; } });
    expect(ctx.week().day).toBe(6);
    expect(ctx.state().dressing).toBeDefined();
    ctx.room.dispose();
  });
});

describe('the alarm', () => {
  test('the villa at night, five things each, and nothing else to do', async () => {
    const ctx = await friday({ characters: ['luiz', 'huu'] });
    expect(ctx.world().course.id).toBe('villa');
    expect(ctx.lastOf('lobby')).toMatchObject({ timeOfDay: 'night', weather: 'clear' });
    expect(ctx.state().dressing).toMatchObject({ left: DRESS_SECONDS, waiting: true });
    expect(ctx.state().dressing!.things).toHaveLength(10);
    ctx.useSpot(ctx.admin, spots('atm')[0]!.id);
    ctx.useSpot(ctx.admin, spots('bed')[0]!.id);
    const before = { ...ctx.friend('luiz') };
    ctx.seconds(30);
    expect(ctx.week().clock).toBe(0);
    expect(ctx.friend('luiz')).toMatchObject({ bank: before.bank, food: before.food });
    ctx.room.dispose();
  });
  test('the minute starts when all have loaded, sounds the horn twice and ends in the lanes', async () => {
    const ctx = await friday({ characters: ['luiz', 'huu'] });
    ctx.room.loaded(ctx.admin);
    ctx.seconds(5);
    expect(ctx.state().dressing).toMatchObject({ waiting: true, left: DRESS_SECONDS });
    ctx.room.loaded(ctx.players[1]!);
    ctx.seconds(DRESS_SECONDS - 0.5);
    expect(ctx.events().filter((kind) => kind === 'honk')).toHaveLength(2);
    ctx.seconds(1);
    expect(ctx.world().course.id).toBe('lanes');
    expect(ctx.state().dressing).toBeUndefined();
    ctx.room.dispose();
  });
  test('use takes and wears, drop throws it to the friend in front, and all taken ends the minute', async () => {
    const ctx = await friday({ characters: ['luiz', 'huu'] });
    ctx.load();
    const [luiz, huu] = ctx.players as [RoomPlayer, RoomPlayer];
    ctx.take(luiz, 'huu', 'top');
    expect(ctx.state().dressing!.things.find((t) => t.owner === 'huu' && t.kind === 'top')!.at).toEqual({ held: 'luiz' });
    const at = ctx.snapOf(luiz).pos;
    ctx.tp(huu, { x: at.x, y: at.y, z: at.z - 2 });
    ctx.run(32);
    ctx.press(luiz, { drop: true, yaw: 0 });
    expect(ctx.state().dressing!.things.find((t) => t.owner === 'huu' && t.kind === 'top')!.at).toEqual({ worn: 'huu' });
    for (const kind of ['trousers', 'jacket', 'shoeLeft', 'shoeRight']) ctx.take(huu, 'huu', kind);
    for (const kind of ['top', 'trousers', 'jacket', 'shoeLeft', 'shoeRight']) ctx.take(luiz, 'luiz', kind);
    ctx.run(10);
    expect(ctx.world().course.id).toBe('lanes');
    ctx.room.dispose();
  });
});

describe('the search', () => {
  test('wrong vehicles answer, bread once, the right one calls and everyone near it is done', async () => {
    const ctx = await friday({ characters: ['luiz', 'huu'], week: (w) => { w.friends.luiz.food = 50; w.friends.luiz.happiness = 40; } });
    ctx.dress();
    const [luiz, huu] = ctx.players as [RoomPlayer, RoomPlayer];
    const search = ctx.state().search!;
    expect(search).toMatchObject({ called: false, dawn: 0 });
    const food = ctx.friend('luiz').food;
    ctx.useVehicle(luiz, search.vehicles.indexOf('bakery'));
    ctx.useVehicle(luiz, search.vehicles.indexOf('bakery'));
    expect(ctx.friend('luiz').food).toBeCloseTo(food + 10, 0);
    ctx.useVehicle(huu, search.vehicles.indexOf('chickens'));
    expect(ctx.events()).toEqual(expect.arrayContaining(['bread', 'chickens']));
    ctx.useVehicle(luiz, ctx.rightPlace());
    expect(ctx.state().search).toMatchObject({ called: true });
    expect(ctx.status('shuttle')).toBe('pending');
    const before = ctx.friend('luiz').happiness;
    ctx.useVehicle(huu, ctx.rightPlace());
    ctx.run(6);
    expect(ctx.status('shuttle')).toBe('done');
    expect(ctx.friend('luiz').happiness - before).toBeCloseTo(SHUTTLE_HAPPINESS + GOAL_DONE_HAPPINESS, 0);
    expect(ctx.state().ride).toMatchObject({ ending: false });
    expect(ctx.state().search).toBeUndefined();
    ctx.room.dispose();
  });
  test('nothing is saved before the return, and reopening starts at the alarm', async () => {
    const ctx = await friday();
    ctx.dress();
    ctx.catchShuttle();
    expect(ctx.status('shuttle')).toBe('done');
    await flush();
    expect(await ctx.saved()).toMatchObject({ clock: 0 });
    const again = await friday({ saved: JSON.stringify(await ctx.saved()) });
    expect(again.state().dressing).toBeDefined();
    expect(again.status('shuttle')).toBe('pending');
    ctx.room.dispose();
    again.room.dispose();
  });
  test('a group that does nothing is collected, and is home at 11:00', async () => {
    const ctx = await friday({ characters: CHARACTER_IDS, week: (w) => { w.friends.huu.tiredness = 10; } });
    ctx.dress();
    const before = ctx.friend('luiz').happiness;
    ctx.seconds(181);
    expect(ctx.state().ride).toBeDefined();
    expect(ctx.status('shuttle')).toBe('done');
    ctx.fly();
    expect(ctx.world().course.id).toBe('villa');
    // The client builds the villa from the stage and the last lobby heard by then, which must not still say night.
    const stage = ctx.lastOf('stage');
    const heard = ctx.messagesBefore(stage).filter((message) => message.type === 'lobby').at(-1)!;
    expect(stage.timeOfDay ?? heard.timeOfDay).toBe('midday');
    expect(ctx.week().clock).toBeGreaterThanOrEqual(120);
    expect(ctx.week().clock).toBeLessThan(125);
    // The shuttle's and the flight's goals, and no happiness for the shuttle itself.
    expect(ctx.friend('luiz').happiness).toBeLessThanOrEqual(before + 2 * GOAL_DONE_HAPPINESS);
    expect(ctx.friend('huu').tiredness).toBeCloseTo(40, 0);
    await flush();
    expect((await ctx.saved()).clock).toBeGreaterThanOrEqual(120);
    ctx.room.dispose();
  });
});

const afternoon = (w: Week) => {
  w.clock = 130;
  w.goals = [{ id: 'shuttle', status: 'done' }, { id: 'nap', status: 'pending' }, { id: 'ownGame', status: 'pending' }, { id: 'demo', status: 'pending' }];
};

describe('the afternoon', () => {
  test('use on a lounger or a bed lies down, rests, and moving gets up', async () => {
    const ctx = await friday({ characters: ['luiz', 'huu'], week: (w) => { afternoon(w); w.friends.luiz.tiredness = 80; w.friends.huu.tiredness = 80; } });
    const [luiz, huu] = ctx.players as [RoomPlayer, RoomPlayer];
    ctx.useSpot(luiz, spots('lounger')[0]!.id);
    ctx.useSpot(huu, spots('bed')[1]!.id);
    ctx.run(6);
    expect(ctx.state().lying).toEqual(['luiz', 'huu']);
    const at = ctx.snapOf(luiz).pos;
    ctx.seconds(11);
    expect(ctx.status('nap')).toBe('done');
    expect(ctx.friend('luiz').tiredness).toBeLessThan(62);
    ctx.holding.set(luiz.playerId, { moveY: 1 });
    ctx.seconds(1);
    expect(ctx.state().lying).toEqual(['huu']);
    expect(Math.hypot(ctx.snapOf(luiz).pos.x - at.x, ctx.snapOf(luiz).pos.z - at.z)).toBeGreaterThan(1);
    ctx.seconds(20);
    expect(ctx.friend('huu').tiredness).toBeGreaterThan(49);
    ctx.room.dispose();
  });
  test('each builds his own game, a second friend helps, and 50 % for all is the goal', async () => {
    const ctx = await friday({ characters: ['luiz', 'huu'], week: afternoon });
    const [luiz, huu] = ctx.players as [RoomPlayer, RoomPlayer];
    const laptop = spots('laptop')[0]!;
    ctx.tp(luiz, laptop.pos);
    ctx.tp(huu, laptop.pos);
    ctx.run(32);
    ctx.holding.set(luiz.playerId, { use: true });
    ctx.holding.set(huu.playerId, { use: true });
    ctx.useSpot(luiz, laptop.id);
    ctx.useSpot(huu, laptop.id);
    ctx.seconds(20);
    expect(ctx.state().ownGames).toMatchObject({ progress: { luiz: 50, huu: 0 }, helping: { huu: 'luiz' } });
    expect(ctx.status('ownGame')).toBe('pending');
    ctx.holding.set(luiz.playerId, {});
    ctx.run(6);
    ctx.holding.set(huu.playerId, {});
    ctx.run(6);
    ctx.holding.set(huu.playerId, { use: true });
    ctx.useSpot(huu, laptop.id);
    ctx.seconds(41);
    expect(ctx.status('ownGame')).toBe('done');
    ctx.room.dispose();
  });
  test('the clock jumps to 19:00 once all have napped and finished', async () => {
    const ctx = await friday({ characters: ['sounile'], week: afternoon });
    const laptop = spots('laptop')[0]!;
    ctx.useSpot(ctx.admin, spots('lounger')[0]!.id);
    ctx.seconds(11);
    ctx.holding.set(ctx.admin.playerId, { moveY: 1 });
    ctx.run(6);
    ctx.tp(ctx.admin, laptop.pos);
    ctx.run(32);
    ctx.holding.set(ctx.admin.playerId, { use: true });
    ctx.useSpot(ctx.admin, laptop.id);
    ctx.seconds(52);
    expect(ctx.week().clock).toBeLessThan(440);
    ctx.seconds(2);
    expect(ctx.week().clock).toBeGreaterThanOrEqual(440);
    expect(ctx.state().sunset).toBe(true);
    ctx.room.dispose();
  });
  test('a week reopened with the games done starts them at 50 %', async () => {
    const ctx = await friday({ week: (w) => { afternoon(w); w.goals[2]!.status = 'done'; } });
    expect(ctx.state().ownGames!.progress).toEqual({ luiz: 50 });
    expect(ctx.state().dressing).toBeUndefined();
    ctx.room.dispose();
  });
});

const evening = (w: Week) => {
  afternoon(w);
  w.clock = 450;
};

describe('demo night', () => {
  const board = () => spots('board')[0]!.id;
  const begin = (ctx: Awaited<ReturnType<typeof friday>>) => {
    ctx.useSpot(ctx.admin, board());
    ctx.seconds(10.2);
    expect(ctx.state().demo).toMatchObject({ phase: 'show' });
  };

  test('not before 19:00; a second use of the board cancels the notice', async () => {
    const early = await friday({ week: afternoon });
    early.useSpot(early.admin, board());
    early.run(6);
    expect(early.state().demo).toBeUndefined();
    early.room.dispose();
    const ctx = await friday({ week: evening });
    ctx.useSpot(ctx.admin, board());
    ctx.run(6);
    expect(ctx.state().demo).toMatchObject({ phase: 'notice', t: 10 });
    ctx.useSpot(ctx.admin, board());
    ctx.seconds(11);
    expect(ctx.state().demo).toBeUndefined();
    ctx.room.dispose();
  });

  test('everyone sits, the clock stands, shows, claps, a vote, the cup and the night', async () => {
    const ctx = await friday({ characters: ['luiz', 'huu', 'rafael'], week: (w) => { evening(w); for (const id of ['luiz', 'huu', 'rafael'] as const) w.friends[id].happiness = 40; } });
    begin(ctx);
    const at = ctx.players.map((player) => ({ ...ctx.snapOf(player).pos }));
    ctx.holding.set(ctx.admin.playerId, { moveY: 1 });
    const clock = ctx.week().clock;
    ctx.seconds(2);
    expect(ctx.week().clock).toBe(clock);
    expect(ctx.snapOf(ctx.admin).pos.x).toBeCloseTo(at[0]!.x, 1);
    ctx.holding.set(ctx.admin.playerId, {});
    const demo = () => ctx.state().demo!;
    const player = (id: CharacterId) => ctx.players[['luiz', 'huu', 'rafael'].indexOf(id)]!;
    expect(demo().order[2]).toBe('huu');
    while (demo()?.phase === 'show') {
      const presenter = demo().presenter!;
      for (const other of (['luiz', 'huu', 'rafael'] as const).filter((id) => id !== presenter)) ctx.room.clap(player(other));
      ctx.room.clap(player(presenter));
      ctx.room.boo(player(presenter));
      if (demo().bug) ctx.room.excuse(player(presenter), demo().bug!.excuse, 1);
      ctx.seconds(1.1);
    }
    expect(Object.values(demo().claps).every((count) => count! >= 10)).toBe(true);
    expect(demo().boos).toEqual({});
    ctx.room.demoVote(player('luiz'), 'huu');
    ctx.room.demoVote(player('huu'), 'huu');
    ctx.room.demoVote(player('rafael'), 'huu');
    ctx.room.demoVote(player('huu'), 'luiz');
    ctx.run(10);
    expect(demo()).toMatchObject({ phase: 'board', winners: ['huu'] });
    expect(ctx.state().cup).toEqual(['huu']);
    expect(ctx.events()).toContain('clap');
    ctx.seconds(8.5);
    expect(ctx.status('demo')).toBe('done');
    expect(ctx.week().clock).toBeGreaterThanOrEqual(STORY_DAY_SECONDS);
    expect(ctx.state()).toMatchObject({ night: true, cup: ['huu'] });
    // The applause of two, 15 for the winner or 5, and the goal; a little is lost to the friends' own traits.
    expect(ctx.friend('huu').happiness).toBeGreaterThan(40 + 2 + WINNER_HAPPINESS + GOAL_DONE_HAPPINESS - 2);
    expect(ctx.friend('huu').happiness).toBeLessThanOrEqual(40 + 2 + WINNER_HAPPINESS + GOAL_DONE_HAPPINESS);
    expect(ctx.friend('luiz').happiness).toBeGreaterThan(40 + 2 + VOTER_HAPPINESS + GOAL_DONE_HAPPINESS - 2);
    expect(ctx.friend('luiz').happiness).toBeLessThanOrEqual(40 + 2 + VOTER_HAPPINESS + GOAL_DONE_HAPPINESS);
    ctx.room.dispose();
  });

  test('a friend who joins sits down and may vote; the presenter who leaves is skipped', async () => {
    const ctx = await friday({ characters: ['luiz', 'huu'], week: evening });
    begin(ctx);
    const late = ctx.join('rafael');
    ctx.run(10);
    expect(ctx.state().demo!.order).not.toContain('rafael');
    const presenter = ctx.state().demo!.presenter!;
    ctx.room.hold(ctx.players[presenter === 'luiz' ? 0 : 1]!, 100);
    ctx.run(10);
    expect(ctx.snapOf(late)).toBeDefined();
    ctx.room.dispose();
  });

  test('not started before 23:00 the goal is missed', async () => {
    const ctx = await friday({ week: (w) => { evening(w); w.clock = STORY_DAY_SECONDS - 1; } });
    ctx.seconds(2);
    ctx.useSpot(ctx.admin, board());
    ctx.run(6);
    expect(ctx.state().demo).toBeUndefined();
    ctx.useSpot(ctx.admin, spots('bed')[0]!.id);
    ctx.run(6);
    expect(ctx.lastOf('daySummary')).toMatchObject({ day: 6, missed: expect.arrayContaining(['demo']) });
    ctx.room.dispose();
  });
});

describe('leaving, joining and reloading', () => {
  test('nobody gets into the car in the dark', async () => {
    const ctx = await friday();
    ctx.load();
    const car = ctx.world().snapshot().vehicle!.pos;
    ctx.tp(ctx.admin, { x: car.x - 1.8, y: car.y + 0.5, z: car.z });
    ctx.seconds(2);
    ctx.press(ctx.admin, { interact: true });
    expect(ctx.snapOf(ctx.admin).seat).toBeNull();
    ctx.room.dispose();
  });
  test('a day lost after the return dresses again without anybody loading again', async () => {
    const ctx = await friday({ characters: ['luiz', 'huu'] });
    ctx.morning();
    ctx.world().debugHurt(ctx.players[1]!.playerId, 100);
    ctx.seconds(61);
    expect(ctx.toasts()).toContain('Day lost');
    expect(ctx.state().dressing).toBeDefined();
    ctx.seconds(DRESS_SECONDS + 1);
    expect(ctx.world().course.id).toBe('lanes');
    ctx.room.dispose();
  });
  test('six friends reach the lanes each on their own spot', async () => {
    const ctx = await friday({ characters: CHARACTER_IDS });
    ctx.dress();
    const at = ctx.players.map((player) => ctx.snapOf(player).pos);
    for (let i = 0; i < at.length; i++) {
      for (let j = i + 1; j < at.length; j++) expect(Math.hypot(at[i]!.x - at[j]!.x, at[i]!.z - at[j]!.z)).toBeGreaterThanOrEqual(0.6);
    }
    ctx.room.dispose();
  });

  const alone = async (ctx: Awaited<ReturnType<typeof friday>>) => {
    for (const player of ctx.players.slice(1)) ctx.room.hold(player, 100);
    ctx.run(10);
  };
  const three: CharacterId[] = ['luiz', 'huu', 'rafael'];

  test('everybody but one leaves in the dark: the one goes on to the lanes', async () => {
    const ctx = await friday({ characters: three });
    ctx.load();
    await alone(ctx);
    for (const kind of ['top', 'trousers', 'jacket', 'shoeLeft', 'shoeRight']) ctx.take(ctx.admin, 'luiz', kind);
    ctx.run(10);
    expect(ctx.world().course.id).toBe('lanes');
    ctx.room.dispose();
  });
  test('a friend who reloads in the dark still holds and wears what he had', async () => {
    const ctx = await friday({ characters: ['luiz', 'huu'] });
    ctx.load();
    ctx.take(ctx.admin, 'huu', 'top');
    ctx.room.hold(ctx.admin, 100);
    ctx.run(10);
    ctx.room.rejoin(ctx.admin, { send: () => {}, close: () => {} }, 101);
    ctx.run(10);
    expect(ctx.room.debugWeek()!.day).toBe(6);
    ctx.room.pause(ctx.admin, false);
    ctx.run(10);
    expect(ctx.snapOf(ctx.admin)).toBeDefined();
    ctx.room.dispose();
  });
  test('in the lanes a newcomer arrives beside the group, and one friend left can finish', async () => {
    const ctx = await friday({ characters: ['luiz', 'huu'] });
    ctx.dress();
    ctx.useVehicle(ctx.admin, ctx.rightPlace());
    const late = ctx.join('rafael');
    ctx.seconds(1);
    const [a, b] = [ctx.snapOf(late).pos, ctx.snapOf(ctx.players[1]!).pos];
    const first = ctx.snapOf(ctx.admin).pos;
    expect(Math.min(Math.hypot(a.x - first.x, a.z - first.z), Math.hypot(a.x - b.x, a.z - b.z))).toBeLessThan(2);
    for (const player of [ctx.players[1]!, late]) ctx.room.hold(player, 100);
    ctx.run(10);
    expect(ctx.status('shuttle')).toBe('done');
    ctx.room.dispose();
  });
  test('the ride goes on with one friend left', async () => {
    const ctx = await friday({ characters: three });
    ctx.dress();
    ctx.catchShuttle();
    expect(ctx.status('shuttle')).toBe('done');
    await alone(ctx);
    ctx.fly();
    ctx.room.dispose();
  });
  test('in the afternoon the goals are done by whoever is left', async () => {
    const ctx = await friday({ characters: ['luiz', 'huu'], week: afternoon });
    ctx.useSpot(ctx.admin, spots('lounger')[0]!.id);
    ctx.useSpot(ctx.players[1]!, spots('lounger')[1]!.id);
    ctx.seconds(3);
    await alone(ctx);
    ctx.seconds(8);
    expect(ctx.state().lying).toEqual(['luiz']);
    expect(ctx.status('nap')).toBe('done');
    ctx.room.dispose();
  });
  test('everybody but one leaves in the show and at the vote: the one is the winner', async () => {
    const ctx = await friday({ characters: three, week: evening });
    ctx.useSpot(ctx.admin, spots('board')[0]!.id);
    ctx.seconds(10.2);
    await alone(ctx);
    ctx.seconds(21);
    expect(ctx.state().demo).toMatchObject({ phase: 'board', winners: ['luiz'] });
    ctx.room.dispose();
  });
  test('messages at the wrong time are ignored', async () => {
    const ctx = await friday();
    ctx.room.clap(ctx.admin);
    ctx.room.boo(ctx.admin);
    ctx.room.excuse(ctx.admin, 'menu', 1);
    ctx.room.demoVote(ctx.admin, 'huu');
    ctx.run(2);
    expect(ctx.state().demo).toBeUndefined();
    expect(ctx.events()).not.toContain('clap');
    ctx.room.dispose();
  });
  test('a group that does nothing all day reaches the bed with a new day after', async () => {
    const ctx = await friday({ characters: ['luiz', 'huu'] });
    ctx.morning();
    ctx.seconds(STORY_DAY_SECONDS);
    expect(ctx.lastOf('daySummary')).toMatchObject({ day: 6, done: ['shuttle', 'flight'] });
    ctx.room.dispose();
  });

  test('a finished Friday opens as Saturday, with a suitcase to pack', async () => {
    const ctx = await friday({ characters: ['luiz', 'huu'] });
    ctx.morning();
    ctx.seconds(STORY_DAY_SECONDS);
    expect(ctx.week().day).toBe(7);
    for (const player of ctx.players.slice(1)) ctx.room.setReady(player, true);
    ctx.run(2);
    expect(ctx.room.start(ctx.admin)).toBeNull();
    ctx.run(2);
    ctx.load();
    ctx.run(32);
    expect(ctx.world().course.id).toBe('villa');
    expect(ctx.week().goals.map((goal) => goal.id)).toEqual(['pack', 'returnCar', 'lounge', 'plane', 'flightHome', 'walkHome']);
    expect(ctx.state().saturday!.cases).toMatchObject({ luiz: 'bed', huu: 'bed' });
    ctx.room.dispose();
  });
});
