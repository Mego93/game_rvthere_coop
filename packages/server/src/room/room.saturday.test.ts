import RAPIER from '@dimforge/rapier3d-compat';
import {
  BAY_FRONT,
  CASE_SPOTS,
  type TrolleyView,
  CHARACTER_IDS,
  GOAL_DONE_HAPPINESS,
  NEUTRAL_INPUT,
  TICK_DT,
  VEHICLES,
  defaultAppearance,
  getCourse,
  newWeek,
  parseWeek,
  rotate,
  vec3,
  type CharacterId,
  type InputFields,
  type ServerMessage,
  type Week,
  type World,
  type WorldEvent,
  TROLLEY_END,
  createScriptedGroup,
} from '@lodgy/shared';
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { createRoom, type RoomPlayer } from './room';
import type { TrolleyStage } from './trolleyStage';
import { createMemoryWeekStore } from './weekStore';

vi.setConfig({ testTimeout: 60000 });
beforeAll(async () => {
  await RAPIER.init();
});

const flush = async () => {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
};
const villa = () => getCourse('villa');
const road = () => getCourse('airport-road');
const bed = (id: CharacterId) => villa().spots!.find((spot) => spot.id === `bed-${CHARACTER_IDS.indexOf(id)}`)!;

interface Options {
  characters?: readonly CharacterId[];
  week?: (week: Week) => void;
  saved?: string;
}

async function saturday(options: Options = {}) {
  const store = createMemoryWeekStore();
  const week = newWeek();
  week.day = 7;
  options.week?.(week);
  week.morning = JSON.parse(JSON.stringify({ ...week, clock: 0, goals: [], morning: null })) as Week;
  await store.save('home', options.saved ?? JSON.stringify(week));
  const room = createRoom(RAPIER, { noun: 'home', weekStore: store, random: () => 0.4, log: () => {} }, 0);
  let time = 0;
  const messages: ServerMessage[] = [];
  const players: RoomPlayer[] = [];
  const own = new Map<string, ServerMessage[]>();
  const connections = new Map<string, ReturnType<typeof connection>>();
  const connection = (inbox: ServerMessage[], all: boolean) => ({
    send: (data: string) => {
      const message = JSON.parse(data) as ServerMessage;
      inbox.push(message);
      if (all) messages.push(message);
    },
    close: () => {},
  });
  const join = (id: CharacterId) => {
    const n = players.length + 1;
    const inbox: ServerMessage[] = [];
    const player = room.add(`P${n}`, `token-${n}-abcdefghij`, connection(inbox, n === 1));
    if (room.phase() === 'lobby') room.setAppearance(player, defaultAppearance(id));
    else player.appearance = defaultAppearance(id);
    own.set(player.playerId, inbox);
    connections.set(player.playerId, connection(inbox, n === 1));
    players.push(player);
    return player;
  };
  for (const id of options.characters ?? ['luiz', 'huu']) join(id);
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
  const status = (goalId: string) => week_().goals.find((goal) => goal.id === goalId)!.status;
  const state = () => lastOf('storyState');
  const cases = () => state().saturday!.cases;
  const toasts = () => ofType('toast').map((message) => message.text);
  const toastsOf = (player: RoomPlayer) => own.get(player.playerId)!.filter((message) => message.type === 'toast').map((message) => (message as { text: string }).text);
  const saved = async () => parseWeek((await store.load('home'))!)!;
  const tp = (player: RoomPlayer, pos: { x: number; y: number; z: number }) => world().teleportPlayer(player.playerId, vec3(pos.x, pos.y, pos.z));
  // One press of a key: down for a few ticks, up again.
  const press = (player: RoomPlayer, fields: Partial<InputFields> = { use: true }) => {
    holding.set(player.playerId, fields);
    run(6);
    holding.set(player.playerId, {});
    run(6);
  };
  room.configure(admin, { courseId: 'desert', vehicleId: 'lodgy', timeOfDay: 'night', weather: 'sandstorm', chain: false, mode: 'story' });
  await flush();
  for (const player of players.slice(1)) room.setReady(player, true);
  run(2);
  expect(room.start(admin)).toBeNull();
  run(2);
  for (const player of players) room.loaded(player);
  run(32);

  const useGate = (player: RoomPlayer = admin) => {
    pending.push({ kind: 'spot', tick: 0, playerId: player.playerId, spotId: 'gate', spotKind: 'gate' });
    run(2);
  };
  const take = (player: RoomPlayer) => {
    tp(player, CASE_SPOTS[player.appearance.characterId]);
    run(12);
    press(player);
  };
  // Behind the car, `beyond` m from its back.
  const behind = (beyond: number) => {
    const { pos, rot } = world().snapshot().vehicle;
    const back = rotate(rot, vec3(0, 0, VEHICLES.lodgy.halfExtents.z + beyond));
    return { x: pos.x + back.x, y: 0.1, z: pos.z + back.z };
  };
  const load_ = (player: RoomPlayer) => {
    tp(player, behind(1));
    run(12);
    press(player);
  };
  const pack = () => {
    for (const player of players) {
      take(player);
      load_(player);
    }
  };
  const leave = () => {
    useGate();
    seconds(5.2);
    expect(world().course.id).toBe('airport-road');
  };
  // The car, set down in the return bay with everybody in it.
  const park = () => {
    const { finish } = road();
    world().parkVehicle({ pos: vec3(finish.center.x, 0, finish.center.z), rot: finish.rot });
  };
  const arrive = () => {
    park();
    seconds(2.5);
    expect(state().saturday!.soon).toBe(true);
    seconds(6);
    expect(room.debugSide()).not.toBeNull();
  };
  const lane = () => (room.debugSide() as TrolleyStage).debugLane();
  // The doors all open and the trolley nearly there, the friends behind it.
  const nearPlane = () => {
    const { run } = lane();
    for (const obstacle of Object.values(run.obstacles)) obstacle.open = true;
    run.trolley.x = TROLLEY_END - 0.5;
    for (const friend of lane().friends()) lane().place(friend.id, TROLLEY_END - 2);
  };

  return { room, store, players, admin, join, run, seconds, ofType, lastOf, world, snapOf, week: week_, status, state, cases, toasts, toastsOf, saved, tp, press, holding, useGate, take, behind, load: load_, pack, leave, park, arrive, lane, nearPlane, join_: join, now: () => time, ownOf: (player: RoomPlayer) => own.get(player.playerId)!, connectionOf: (player: RoomPlayer) => connections.get(player.playerId)! };
}

describe('Saturday begins', () => {
  test('at 8:00 at the villa in clear daylight, whatever the lobby says, with a suitcase by each bed', async () => {
    const ctx = await saturday();
    expect(ctx.world().course.id).toBe('villa');
    expect(ctx.state()).toMatchObject({ day: 7, night: false });
    expect(ctx.state().clock).toBeLessThan(2);
    expect(ctx.lastOf('lobby')).toMatchObject({ timeOfDay: 'midday', weather: 'clear' });
    expect(ctx.state().goals.map((goal) => [goal.label, goal.status])).toEqual([['Pack the suitcases', 'pending'], ['Give back the rental car', 'pending'], ['Get Luiz to the plane', 'pending'], ['Fly home', 'pending'], ['Go home', 'pending']]);
    expect(ctx.cases()).toEqual({ sounile: 'car', rafael: 'car', nandan: 'car', alexander: 'car', luiz: 'bed', huu: 'bed' });
    expect(ctx.state().gateOpen).toBe(true);
    expect(ctx.state().dressing).toBeUndefined();
    ctx.room.dispose();
  });

  test('a bed refuses sleep', async () => {
    const ctx = await saturday();
    ctx.tp(ctx.admin, { x: bed('rafael').pos.x, y: bed('rafael').pos.y, z: bed('rafael').pos.z - 0.4 });
    ctx.run(12);
    ctx.press(ctx.admin);
    expect(ctx.toastsOf(ctx.admin)).toContain('Your flight leaves today');
    ctx.room.dispose();
  });
});

describe('packing', () => {
  test('his own case is taken, carried slowly and loaded at the back of the car; the goal pays once all are in', async () => {
    const ctx = await saturday();
    const [luiz, huu] = [ctx.admin, ctx.players[1]!];
    const happy = ctx.week().friends.luiz.happiness;
    ctx.take(luiz);
    expect(ctx.snapOf(luiz).hands).toBe('case');
    expect(ctx.cases().luiz).toBe('hand');
    expect(ctx.toastsOf(luiz)).not.toContain('Your flight leaves today');
    // Away from the car a press keeps it in the hand.
    ctx.press(luiz);
    expect(ctx.cases().luiz).toBe('hand');
    ctx.load(luiz);
    expect(ctx.snapOf(luiz).hands).toBeNull();
    expect(ctx.cases().luiz).toBe('car');
    expect(ctx.status('pack')).toBe('pending');
    ctx.take(huu);
    ctx.load(huu);
    expect(ctx.status('pack')).toBe('done');
    expect(ctx.week().friends.luiz.happiness).toBeCloseTo(happy + GOAL_DONE_HAPPINESS, 0);
    expect((await ctx.saved()).goals.find((goal) => goal.id === 'pack')!.status).toBe('done');
    ctx.room.dispose();
  });

  test('somebody else\'s suitcase stays where it is', async () => {
    const ctx = await saturday();
    ctx.tp(ctx.admin, CASE_SPOTS.huu);
    ctx.run(12);
    // Luiz's own is 1.8 m away, out of reach.
    ctx.press(ctx.admin);
    expect(ctx.toastsOf(ctx.admin)).toContain('That is Huu\'s');
    expect(ctx.snapOf(ctx.admin).hands).toBeNull();
    expect(ctx.cases().huu).toBe('bed');
    ctx.room.dispose();
  });

  test('loading beside the gate does not work the gate', async () => {
    const ctx = await saturday();
    ctx.take(ctx.admin);
    ctx.tp(ctx.admin, { x: 1.5, y: 0.1, z: 20.6 });
    ctx.run(12);
    ctx.press(ctx.admin);
    expect(ctx.cases().luiz).toBe('car');
    expect(ctx.state().leavingIn).toBeUndefined();
    ctx.room.dispose();
  });

  test('a friend who leaves while carrying has his in the car; back, he finds it by his bed', async () => {
    const ctx = await saturday();
    const huu = ctx.players[1]!;
    ctx.take(huu);
    ctx.room.hold(huu, 100);
    ctx.run(12);
    expect(ctx.cases().huu).toBe('car');
    ctx.room.rejoin(huu, { send: () => {}, close: () => {} }, 101);
    ctx.run(12);
    expect(ctx.cases().huu).toBe('bed');
    expect(ctx.snapOf(huu).hands).toBeNull();
    ctx.room.dispose();
  });

  test('a friend who loaded his finds it still loaded after a reload', async () => {
    const ctx = await saturday();
    const huu = ctx.players[1]!;
    ctx.take(huu);
    ctx.load(huu);
    ctx.room.hold(huu, 100);
    ctx.run(12);
    ctx.room.rejoin(huu, { send: () => {}, close: () => {} }, 101);
    ctx.run(12);
    expect(ctx.cases().huu).toBe('car');
    ctx.room.dispose();
  });

  test('the goal waits for a friend who joins, and is done when the only one missing leaves', async () => {
    const ctx = await saturday({ characters: ['luiz'] });
    const huu = ctx.join('huu');
    ctx.run(12);
    expect(ctx.cases().huu).toBe('bed');
    ctx.take(ctx.admin);
    ctx.load(ctx.admin);
    expect(ctx.status('pack')).toBe('pending');
    ctx.room.hold(huu, 100);
    ctx.run(12);
    expect(ctx.status('pack')).toBe('done');
    ctx.room.dispose();
  });
});

describe('leaving', () => {
  test('one friend at the gate takes everybody after 5 s, and can call it off', async () => {
    const ctx = await saturday();
    ctx.useGate();
    expect(ctx.state().leavingIn).toBe(5);
    expect(ctx.toasts()).toContain('Leaving for the airport in 5 s. Use the gate again to stay.');
    ctx.useGate(ctx.players[1]!);
    expect(ctx.toasts()).toContain('Staying at the villa for now');
    ctx.seconds(8);
    expect(ctx.world().course.id).toBe('villa');
    ctx.leave();
    ctx.room.dispose();
  });

  test('unpacked: the goal is missed, the cases are in the car, and nothing is charged yet', async () => {
    const ctx = await saturday();
    const happy = ctx.week().friends.huu.happiness;
    ctx.take(ctx.admin);
    ctx.leave();
    expect(ctx.status('pack')).toBe('missed');
    expect(ctx.cases().luiz).toBe('car');
    expect(ctx.cases().huu).toBe('car');
    expect(ctx.snapOf(ctx.admin).hands).toBeNull();
    expect(ctx.week().friends.huu.happiness).toBeCloseTo(happy, 0);
    ctx.arrive();
    expect(ctx.status('pack')).toBe('missed');
    expect(ctx.week().friends.huu.happiness).toBeCloseTo(happy, 0);
    ctx.room.dispose();
  });

  test('after 240 s of running time everyone is put in the car, warned at 210 s; a pause stops the count', async () => {
    const ctx = await saturday();
    ctx.seconds(200);
    ctx.room.pause(ctx.admin, true);
    ctx.seconds(100);
    expect(ctx.world().course.id).toBe('villa');
    ctx.room.pause(ctx.admin, false);
    expect(ctx.toasts()).not.toContain('Leaving for the airport in 30 s');
    // The game runs again 3 s after the pause is lifted.
    ctx.seconds(13);
    expect(ctx.toasts().filter((text) => text === 'Leaving for the airport in 30 s')).toHaveLength(1);
    ctx.seconds(28);
    expect(ctx.world().course.id).toBe('villa');
    ctx.seconds(3);
    expect(ctx.world().course.id).toBe('airport-road');
    expect(ctx.status('pack')).toBe('missed');
    ctx.room.dispose();
  });
});

describe('the drive', () => {
  test('starts seated on the airport road: half a tank, full condition, a kit each, clear day, the clock stopped', async () => {
    const ctx = await saturday();
    ctx.leave();
    const clock = ctx.state().clock;
    expect(ctx.snapOf(ctx.admin).seat).toBe('driver');
    expect(ctx.snapOf(ctx.players[1]!).seat).toBe('seat1');
    const { vehicle } = ctx.world().snapshot();
    expect(vehicle.fuel).toBeCloseTo(0.5, 2);
    expect(vehicle.health).toBeCloseTo(1, 2);
    for (const player of ctx.players) expect(ctx.snapOf(player).inventory.filter((item) => item === 'healthKit')).toHaveLength(1);
    expect(ctx.lastOf('lobby')).toMatchObject({ timeOfDay: 'midday', weather: 'clear' });
    ctx.seconds(30);
    expect(ctx.state().clock).toBe(clock);
    expect(ctx.ofType('raceResult')).toHaveLength(0);
    ctx.room.dispose();
  });

  test('burns fuel when driven', async () => {
    const ctx = await saturday({ characters: ['luiz'] });
    ctx.leave();
    ctx.holding.set(ctx.admin.playerId, { moveY: 1 });
    ctx.seconds(8);
    expect(ctx.world().snapshot().vehicle.fuel).toBeLessThan(0.497);
    ctx.room.dispose();
  });

  test('ends when the car stands a second in the return bay, and waits 6 s before the villa', async () => {
    const ctx = await saturday();
    ctx.leave();
    const clock = ctx.state().clock;
    ctx.park();
    ctx.seconds(0.5);
    expect(ctx.state().saturday!.soon).toBeUndefined();
    ctx.seconds(2);
    expect(ctx.toasts()).toContain('The car return is coming soon');
    expect(ctx.state().saturday!.soon).toBe(true);
    expect(ctx.room.debugCarReturn()!.fuel).toBeCloseTo(0.5, 2);
    expect(ctx.room.debugCarReturn()!.condition).toBeCloseTo(1, 2);
    expect(ctx.world().status().state).toBe('running');
    ctx.seconds(3);
    expect(ctx.world().course.id).toBe('airport-road');
    expect(ctx.status('returnCar')).toBe('pending');
    const happiness = ctx.week().friends.huu.happiness;
    ctx.seconds(3);
    expect(ctx.room.debugWorld()).toBeNull();
    expect(ctx.ofType('stage').at(-1)).toEqual({ type: 'stage', side: 'trolley' });
    expect(ctx.status('returnCar')).toBe('done');
    expect(ctx.week().friends.huu.happiness).toBe(happiness);
    expect(ctx.state().clock).toBeCloseTo(clock, 1);
    ctx.room.dispose();
  });

  test('cannot drive through the terminal behind the bay', async () => {
    const ctx = await saturday({ characters: ['luiz'] });
    ctx.leave();
    const { center, rot } = road().finish;
    const ahead = rotate(rot, vec3(0, 0, -1));
    ctx.world().parkVehicle({ pos: vec3(center.x, 0, center.z), rot });
    ctx.holding.set(ctx.admin.playerId, { moveY: 1 });
    let furthest = 0;
    for (let i = 0; i < 50; i += 1) {
      ctx.seconds(0.1);
      const { pos } = ctx.world().snapshot().vehicle;
      furthest = Math.max(furthest, (pos.x - center.x) * ahead.x + (pos.z - center.z) * ahead.z);
    }
    expect(furthest).toBeGreaterThan(12);
    expect(furthest).toBeLessThan(BAY_FRONT);
    ctx.room.dispose();
  });

  test('is not ended by a car that is elsewhere', async () => {
    const ctx = await saturday();
    ctx.leave();
    ctx.seconds(5);
    expect(ctx.state().saturday!.soon).toBeUndefined();
    ctx.room.dispose();
  });

  test('loses the day after a friend has been down 60 s, and Saturday starts again from the packing', async () => {
    const ctx = await saturday();
    ctx.pack();
    const huu = ctx.players[1]!;
    ctx.leave();
    ctx.press(huu, { interact: true });
    ctx.world().debugHurt(huu.playerId, 100);
    ctx.seconds(62);
    expect(ctx.toasts()).toContain('Day lost');
    expect(ctx.world().course.id).toBe('villa');
    expect(ctx.status('pack')).toBe('pending');
    expect(ctx.cases().huu).toBe('bed');
    ctx.room.dispose();
  });

  test('a day lost at the villa starts the packing again too, without anybody loading again', async () => {
    const ctx = await saturday();
    const [luiz, huu] = [ctx.admin, ctx.players[1]!];
    ctx.take(luiz);
    ctx.load(luiz);
    ctx.take(huu);
    ctx.world().debugHurt(huu.playerId, 100);
    ctx.seconds(62);
    expect(ctx.toasts()).toContain('Day lost');
    expect(ctx.world().course.id).toBe('villa');
    expect(ctx.cases()).toMatchObject({ luiz: 'bed', huu: 'bed' });
    expect(ctx.snapOf(huu).hands).toBeNull();
    ctx.take(huu);
    expect(ctx.cases().huu).toBe('hand');
    ctx.room.dispose();
  });

  test('puts a friend alone back on his feet after 5 s', async () => {
    const ctx = await saturday({ characters: ['luiz'] });
    ctx.leave();
    ctx.press(ctx.admin, { interact: true });
    ctx.world().debugHurt(ctx.admin.playerId, 100);
    ctx.seconds(7);
    expect(ctx.snapOf(ctx.admin).downed).toBeNull();
    ctx.seconds(70);
    expect(ctx.toasts()).not.toContain('Day lost');
    ctx.room.dispose();
  });

  test('seats a friend who joins on the way, his case in the car, and gives a reload his seat back', async () => {
    const ctx = await saturday({ characters: ['luiz'] });
    ctx.leave();
    const huu = ctx.join('huu');
    ctx.seconds(1);
    expect(ctx.snapOf(huu).seat).toBe('seat1');
    expect(ctx.cases().huu).toBe('car');
    expect(ctx.snapOf(huu).inventory).toContain('healthKit');
    ctx.room.hold(huu, 100);
    ctx.seconds(1);
    ctx.room.rejoin(huu, { send: () => {}, close: () => {} }, 101);
    ctx.seconds(1);
    expect(ctx.snapOf(huu).seat).toBe('seat1');
    ctx.room.dispose();
  });
});

test('six friends never start on one spot: at the start, on the road and after a lost day', async () => {
  const ctx = await saturday({ characters: CHARACTER_IDS });
  const apart = () => {
    const at = ctx.players.map((player) => ctx.snapOf(player).pos);
    for (let i = 0; i < at.length; i++) {
      for (let j = i + 1; j < at.length; j++) expect(Math.hypot(at[i]!.x - at[j]!.x, at[i]!.z - at[j]!.z), `${i} and ${j}`).toBeGreaterThanOrEqual(0.6);
    }
  };
  apart();
  ctx.leave();
  ctx.seconds(1);
  expect(new Set(ctx.players.map((player) => ctx.snapOf(player).seat)).size).toBe(6);
  const fallen = ctx.players[1]!;
  ctx.press(fallen, { interact: true });
  ctx.world().debugHurt(fallen.playerId, 100);
  ctx.seconds(62);
  expect(ctx.toasts()).toContain('Day lost');
  apart();
  ctx.room.dispose();
});

describe('saving', () => {
  test('a Saturday reopened after the packing is at the villa, packed, and its gate leads to the drive', async () => {
    const ctx = await saturday({ week: (w) => { w.clock = 90; w.goals = [{ id: 'pack', status: 'done' }, { id: 'returnCar', status: 'pending' }]; } });
    expect(ctx.world().course.id).toBe('villa');
    expect(ctx.status('pack')).toBe('done');
    expect(ctx.cases().luiz).toBe('car');
    ctx.leave();
    ctx.room.dispose();
  });

  test('a week saved on day 7 before there was a Saturday starts it from the morning', async () => {
    const ctx = await saturday({ week: (w) => { w.clock = 200; w.goals = [{ id: 'vibecode', status: 'done' }, { id: 'eat', status: 'done' }, { id: 'outing', status: 'pending' }]; } });
    expect(ctx.state().clock).toBeLessThan(2);
    expect(ctx.state().goals.map((goal) => goal.id)).toEqual(['pack', 'returnCar', 'plane', 'flightHome', 'walkHome']);
    expect(ctx.cases().luiz).toBe('bed');
    ctx.room.dispose();
  });

  test('a week saved on day 6 before this step still opens on Friday', async () => {
    const saved = JSON.stringify({ ...newWeek(), day: 6, finishedDays: [1, 2, 3, 4], morning: null });
    const ctx = await saturday({ saved });
    expect(ctx.week().day).toBe(6);
    expect(ctx.state().saturday).toBeUndefined();
    ctx.room.dispose();
  });
});

const onThePlane = async (characters: readonly CharacterId[] = ['luiz', 'huu']) => {
  const ctx = await saturday({ characters });
  ctx.leave();
  ctx.arrive();
  return ctx;
};
const happy = (ctx: Awaited<ReturnType<typeof saturday>>) => ctx.players.map((player) => ctx.week().friends[player.appearance.characterId].happiness);

describe('the trolley run', () => {
  test('is the goal after the car: no world, side snapshots to each friend, the clock and the needs standing', async () => {
    const ctx = await onThePlane();
    expect(ctx.state().goals.map((goal) => [goal.id, goal.status])).toEqual([['pack', 'missed'], ['returnCar', 'done'], ['plane', 'pending'], ['flightHome', 'pending'], ['walkHome', 'pending']]);
    const worlds = ctx.ofType('snapshot').length;
    const clock = ctx.state().clock;
    const food = ctx.week().friends.huu.food;
    ctx.seconds(10);
    expect(ctx.ofType('snapshot').length).toBe(worlds);
    expect(ctx.lastOf('sideSnapshot').side.kind).toBe('trolley');
    expect(ctx.lastOf('sideSnapshot').tick).toBeGreaterThan(ctx.ofType('snapshot').at(-1)!.tick);
    expect(ctx.state().clock).toBeCloseTo(clock, 2);
    expect(ctx.week().friends.huu.food).toBe(food);
    expect(ctx.state().gateOpen).toBeUndefined();
    ctx.room.dispose();
  });

  test("the game's own input walks him", async () => {
    const ctx = await onThePlane();
    const huu = ctx.players[1]!;
    const from = ctx.lane().friend('huu')!.x;
    ctx.holding.set(huu.playerId, { moveX: -1 });
    ctx.seconds(1);
    expect(ctx.lane().friend('huu')!.x).toBeLessThan(from - 1);
    ctx.room.dispose();
  });

  test('on time: each friend 5 happiness and the goal; 6 s at the plane\'s door; saved, then the flight', async () => {
    const ctx = await onThePlane();
    const before = happy(ctx);
    ctx.nearPlane();
    ctx.press(ctx.players[1]!);
    ctx.holding.set(ctx.players[1]!.playerId, { moveX: 1 });
    for (let i = 0; i < 300 && ctx.status('plane') !== 'done'; i++) ctx.run(1);
    expect(ctx.status('plane')).toBe('done');
    expect(happy(ctx)).toEqual(before.map((value) => Math.min(100, value + GOAL_DONE_HAPPINESS + 5)));
    expect(ctx.week().moments).toEqual([{ day: 'saturday', kind: 'planeOnTime', friends: ['luiz', 'huu'], numbers: { seconds: expect.any(Number) } }]);
    ctx.seconds(1);
    expect((ctx.lastOf('sideSnapshot').side as TrolleyView).run.done).toBe(true);
    ctx.seconds(4.8);
    expect(ctx.room.debugSide()!.kind).toBe('trolley');
    ctx.seconds(0.4);
    expect(ctx.room.debugSide()!.kind).toBe('flight');
    expect(ctx.ofType('stage').at(-1)).toEqual({ type: 'stage', side: 'flight' });
    await flush();
    const saved = await ctx.saved();
    expect(saved.day).toBe(7);
    expect(saved.goals.map((goal) => goal.status)).toEqual(['missed', 'done', 'done', 'pending', 'pending']);
    ctx.room.dispose();
  });

  test('late: the goal all the same, and nothing more', async () => {
    const ctx = await onThePlane();
    const before = happy(ctx);
    ctx.lane().run.time = 1000;
    ctx.nearPlane();
    ctx.seconds(3);
    expect(ctx.status('plane')).toBe('done');
    expect(happy(ctx)).toEqual(before.map((value) => Math.min(100, value + GOAL_DONE_HAPPINESS)));
    expect(ctx.week().moments.map((m) => m.kind)).toEqual(['planeLate']);
    ctx.room.dispose();
  });

  test('a pause stops it, and a friend who joins meanwhile is shown it', async () => {
    const ctx = await onThePlane();
    expect(ctx.room.pause(ctx.admin, true)).toBeNull();
    const time = ctx.lane().run.time;
    const late = ctx.join_('nandan');
    ctx.seconds(5);
    expect(ctx.lane().run.time).toBe(time);
    expect(ctx.ownOf(late).some((message) => message.type === 'sideSnapshot')).toBe(true);
    ctx.room.pause(ctx.admin, false);
    ctx.seconds(5);
    expect(ctx.lane().run.time).toBeGreaterThan(time + 1);
    ctx.room.dispose();
  });

  test("joining is beside the trolley; who leaves is gone, Luiz's figure stays on; a reload is back where he was", async () => {
    const ctx = await onThePlane();
    const late = ctx.join_('sounile');
    ctx.room.catchUp(late);
    ctx.seconds(1);
    expect(ctx.ownOf(late)).toContainEqual({ type: 'stage', side: 'trolley' });
    expect(Math.abs(ctx.lane().friend('sounile')!.x - ctx.lane().run.trolley.x)).toBeLessThan(2.5);
    const huu = ctx.players[1]!;
    ctx.holding.set(huu.playerId, { moveX: -1 });
    ctx.seconds(2);
    ctx.holding.set(huu.playerId, {});
    ctx.seconds(1);
    const at = ctx.lane().friend('huu')!.x;
    ctx.room.hold(huu, ctx.now());
    ctx.seconds(1);
    expect(ctx.lane().friend('huu')).toBeUndefined();
    ctx.room.rejoin(huu, ctx.connectionOf(huu), ctx.now());
    expect(ctx.lane().friend('huu')!.x).toBeCloseTo(at, 1);
    ctx.room.hold(ctx.admin, ctx.now());
    ctx.seconds(1);
    expect(ctx.lane().present()).not.toContain('luiz');
    ctx.room.dispose();
  });

  test("chat, emotes and Luiz's complaints work, the complaint again after its wait", async () => {
    const ctx = await onThePlane();
    ctx.room.chat(ctx.admin, 'vite', ctx.now());
    ctx.room.emote(ctx.players[1]!, 'wave', ctx.now());
    expect(ctx.lastOf('chat').text).toBe('vite');
    expect(ctx.lastOf('emote').playerId).toBe(ctx.players[1]!.playerId);
    ctx.room.complain(ctx.admin);
    ctx.seconds(60);
    ctx.room.complain(ctx.admin);
    expect(ctx.ofType('complain')).toHaveLength(2);
    ctx.room.dispose();
  });

  test('with six friends a side snapshot is no bigger than one of the villa', async () => {
    const ctx = await saturday({ characters: CHARACTER_IDS });
    ctx.seconds(1);
    const villaSize = JSON.stringify(ctx.lastOf('snapshot')).length;
    ctx.leave();
    ctx.arrive();
    ctx.seconds(1);
    expect(JSON.stringify(ctx.lastOf('sideSnapshot')).length).toBeLessThan(villaSize);
    ctx.room.dispose();
  });

  test('reopened with the car given back: the villa, whose gate leads straight to the run', async () => {
    const ctx = await saturday({ week: (w) => { w.clock = 90; w.goals = [{ id: 'pack', status: 'done' }, { id: 'returnCar', status: 'done' }, { id: 'plane', status: 'pending' }]; } });
    expect(ctx.world().course.id).toBe('villa');
    expect(ctx.state().gateOpen).toBe(true);
    ctx.seconds(250);
    expect(ctx.world().course.id).toBe('villa');
    ctx.useGate();
    expect(ctx.state().leavingIn).toBe(5);
    ctx.seconds(5.2);
    expect(ctx.ofType('stage').at(-1)).toEqual({ type: 'stage', side: 'trolley' });
    ctx.room.dispose();
  });

  test('reopened with the car given back: suitcases missed stay missed', async () => {
    const ctx = await saturday({ week: (w) => { w.clock = 90; w.goals = [{ id: 'pack', status: 'missed' }, { id: 'returnCar', status: 'done' }, { id: 'plane', status: 'pending' }]; } });
    expect(ctx.status('pack')).toBe('missed');
    expect(ctx.cases().luiz).toBe('car');
    ctx.room.dispose();
  });

  test('reopened with Luiz at the plane: the gate leads straight to the flight', async () => {
    const ctx = await saturday({ week: (w) => { w.clock = 90; w.goals = [{ id: 'pack', status: 'done' }, { id: 'returnCar', status: 'done' }, { id: 'plane', status: 'done' }]; } });
    ctx.useGate();
    expect(ctx.state().leavingIn).toBe(5);
    ctx.seconds(5.2);
    expect(ctx.room.debugSide()!.kind).toBe('flight');
    ctx.room.dispose();
  });
});

describe('the whole of Saturday', () => {
  for (const characters of [CHARACTER_IDS, ['huu', 'nandan'], ['sounile'], ['luiz']] as const) {
    test(`played to the plane by ${characters.join(' ')}`, async () => {
      const ctx = await saturday({ characters });
      ctx.pack();
      expect(ctx.status('pack')).toBe('done');
      ctx.leave();
      expect(ctx.players.map((player) => ctx.snapOf(player).seat).every((seat) => seat !== null)).toBe(true);
      ctx.arrive();
      // The run's own scripted friends, through the game's input.
      const group = createScriptedGroup(ctx.lane());
      for (let i = 0; i < 400 / TICK_DT && ctx.room.debugSide()?.kind === 'trolley'; i++) {
        const lane = group.inputs();
        for (const player of ctx.players) {
          const input = lane[player.appearance.characterId];
          ctx.holding.set(player.playerId, input ? { moveX: input.move, jump: input.jump, crouch: input.crouch, use: input.use } : {});
        }
        ctx.run(1);
      }
      expect(ctx.room.debugSide()!.kind).toBe('flight');
      await flush();
      expect((await ctx.saved()).goals.find((goal) => goal.id === 'plane')!.status).toBe('done');
      expect((await ctx.saved()).day).toBe(7);
      ctx.room.dispose();
    });
  }
});
