import RAPIER from '@dimforge/rapier3d-compat';
import {
  BAY_FRONT,
  CASE_SPOTS,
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
  LOUIS_COMPLAIN_COOLDOWN,
  LOUNGE_FIRST_ASK,
  LOUNGE_HAPPINESS,
  LOUNGE_INTRO_SECONDS,
  LOUNGE_SLIDE_SECONDS,
  RETURN_FREE_HAPPINESS,
  returnBill,
  splitBill,
  type CarReturnSideView,
  type CharacterId,
  type InputFields,
  type LoungeSideView,
  type ServerMessage,
  type Week,
  type World,
  type WorldEvent,
  TROLLEY_END,
  type TrolleyView,
  createScriptedGroup,
} from '@lodgy/shared';
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { createRoom, type RoomPlayer } from './room';
import type { TrolleyStage } from './trolleyStage';
import type { LoungeStage } from './loungeStage';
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
  const stage = () => room.debugSide()?.kind ?? null;
  // Every game has drawn the stage it was sent.
  const drawn = () => {
    for (const player of players) if (player.connected) room.loaded(player);
  };
  const drive = () => {
    park();
    seconds(1.5);
    expect(stage()).toBe('carReturn');
  };
  const inspect = () => {
    drawn();
    seconds(45.1);
    expect(stage()).toBe('lounge');
  };
  const film = () => {
    drawn();
    for (let i = 0; i < 200 && stage() === 'lounge'; i++) seconds(1);
    expect(stage()).toBe('trolley');
  };
  const arrive = () => {
    drive();
    inspect();
    film();
  };
  const inspection = () => (lastOf('sideSnapshot').side as CarReturnSideView).inspection;
  const carReturn = () => lastOf('sideSnapshot').side as CarReturnSideView;
  const lounge = () => (room.debugSide() as LoungeStage).debugLounge();
  // The road's car with this much in the tank and this much left of it.
  const car = (fuel: number, health: number) => world().applyCarry({ ...world().carryOut(), fuel, health });
  const lane = () => (room.debugSide() as TrolleyStage).debugLane();
  // The doors all open and the trolley nearly there, the friends behind it.
  const nearPlane = () => {
    const { run } = lane();
    for (const obstacle of Object.values(run.obstacles)) obstacle.open = true;
    run.trolley.x = TROLLEY_END - 0.5;
    for (const friend of lane().friends()) lane().place(friend.id, TROLLEY_END - 2);
  };

  return { room, store, players, admin, join, run, seconds, ofType, lastOf, world, snapOf, week: week_, status, state, cases, toasts, toastsOf, saved, tp, press, holding, useGate, take, behind, load: load_, pack, leave, park, arrive, effectsSeen: () => ofType('sideSnapshot').flatMap((message) => (message.effects ?? []).map((effect) => effect.kind)), drive, inspect, film, drawn, stage, inspection, carReturn, lounge, car, lane, nearPlane, join_: join, now: () => time, ownOf: (player: RoomPlayer) => own.get(player.playerId)!, connectionOf: (player: RoomPlayer) => connections.get(player.playerId)! };
}

describe('Saturday begins', () => {
  test('at 8:00 at the villa in clear daylight, whatever the lobby says, with a suitcase by each bed', async () => {
    const ctx = await saturday();
    expect(ctx.world().course.id).toBe('villa');
    expect(ctx.state()).toMatchObject({ day: 7, night: false });
    expect(ctx.state().clock).toBeLessThan(2);
    expect(ctx.lastOf('lobby')).toMatchObject({ timeOfDay: 'midday', weather: 'clear' });
    expect(ctx.state().goals.map((goal) => [goal.label, goal.status])).toEqual([['Pack the suitcases', 'pending'], ['Give back the rental car', 'pending'], ['Film in the lounge', 'pending'], ['Get Luiz to the plane', 'pending'], ['Fly home', 'pending'], ['Go home', 'pending']]);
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
    ctx.drive();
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

  test('ends when the car stands a second in the return bay: then the car return', async () => {
    const ctx = await saturday();
    ctx.leave();
    const clock = ctx.state().clock;
    const happiness = ctx.week().friends.huu.happiness;
    ctx.park();
    ctx.seconds(0.5);
    expect(ctx.world().course.id).toBe('airport-road');
    ctx.seconds(1);
    expect(ctx.room.debugWorld()).toBeNull();
    expect(ctx.ofType('stage').at(-1)).toEqual({ type: 'stage', side: 'carReturn' });
    expect(ctx.room.debugCarReturn()!.fuel).toBeCloseTo(0.5, 2);
    expect(ctx.room.debugCarReturn()!.condition).toBeCloseTo(1, 2);
    expect(ctx.toasts()).not.toContain('The car return is coming soon');
    expect(ctx.status('returnCar')).toBe('pending');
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
    expect(ctx.state().goals.map((goal) => goal.id)).toEqual(['pack', 'returnCar', 'lounge', 'plane', 'flightHome', 'walkHome']);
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
    expect(ctx.state().goals.map((goal) => [goal.id, goal.status])).toEqual([['pack', 'missed'], ['returnCar', 'done'], ['lounge', 'done'], ['plane', 'pending'], ['flightHome', 'pending'], ['walkHome', 'pending']]);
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
    expect(ctx.week().moments.filter((m) => m.kind.startsWith('plane'))).toEqual([{ day: 'saturday', kind: 'planeOnTime', friends: ['luiz', 'huu'], numbers: { seconds: expect.any(Number) } }]);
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
    expect(saved.goals.map((goal) => goal.status)).toEqual(['missed', 'done', 'done', 'done', 'pending', 'pending']);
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
    expect(ctx.week().moments.map((m) => m.kind).filter((kind) => kind.startsWith('plane'))).toEqual(['planeLate']);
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

  test('with six friends a snapshot of the car return or the lounge is no bigger than one of the villa', async () => {
    const ctx = await saturday({ characters: CHARACTER_IDS });
    ctx.seconds(1);
    const villaSize = JSON.stringify(ctx.lastOf('snapshot')).length;
    ctx.leave();
    const largest = (seconds: number) => {
      let most = 0;
      for (let i = 0; i < seconds * 4; i++) {
        ctx.seconds(0.25);
        most = Math.max(most, JSON.stringify(ctx.lastOf('sideSnapshot')).length);
      }
      return most;
    };
    ctx.drive();
    ctx.drawn();
    const returning = largest(44);
    ctx.seconds(2);
    ctx.drawn();
    const filming = largest(90);
    expect(ctx.stage()).toBe('lounge');
    expect(Math.max(returning, filming)).toBeLessThan(villaSize);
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

  test('reopened with the car given back: the villa, whose gate leads to the lounge', async () => {
    const ctx = await saturday({ week: (w) => { w.clock = 90; w.goals = [{ id: 'pack', status: 'done' }, { id: 'returnCar', status: 'done' }, { id: 'plane', status: 'pending' }]; } });
    expect(ctx.world().course.id).toBe('villa');
    expect(ctx.state().gateOpen).toBe(true);
    ctx.seconds(250);
    expect(ctx.world().course.id).toBe('villa');
    ctx.useGate();
    expect(ctx.state().leavingIn).toBe(5);
    ctx.seconds(5.2);
    expect(ctx.ofType('stage').at(-1)).toEqual({ type: 'stage', side: 'lounge' });
    expect(ctx.toasts().filter((text) => text === 'Sounile is at the WC')).toHaveLength(1);
    ctx.film();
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

// After each `stage` message, no snapshot of an earlier stage.
const onlyItsOwnStage = (messages: readonly ServerMessage[]) => {
  let stage: string | null = null;
  let seen = 0;
  for (const message of messages) {
    if (message.type === 'stage') stage = message.side ?? null;
    else if (message.type === 'sideSnapshot') {
      expect(message.side.kind).toBe(stage);
      seen += 1;
    } else if (message.type === 'snapshot') expect(stage).toBeNull();
  }
  expect(seen).toBeGreaterThan(0);
};

const banks = (ctx: Awaited<ReturnType<typeof saturday>>) => ctx.players.map((player) => {
  const { cash, bank } = ctx.week().friends[player.appearance.characterId];
  return cash + bank;
});

test('a stage follows a stage on a snapshot tick and off it', async () => {
  for (const off of [0, 1, 2]) {
    const ctx = await saturday();
    ctx.leave();
    ctx.run(off);
    ctx.drive();
    ctx.run(off);
    ctx.inspect();
    ctx.run(off);
    ctx.film();
    onlyItsOwnStage(ctx.ownOf(ctx.admin));
    ctx.room.dispose();
  }
});

describe('the car return', () => {
  test('stands the friends at places; no world, the clock and the needs standing, everyone may emote', async () => {
    const ctx = await saturday();
    ctx.leave();
    const clock = ctx.state().clock;
    const food = ctx.week().friends.huu.food;
    ctx.drive();
    ctx.drawn();
    ctx.seconds(5);
    expect(ctx.carReturn().friends).toEqual([{ id: 'luiz', place: 0 }, { id: 'huu', place: 1 }]);
    expect(ctx.inspection().t).toBeGreaterThan(4.8);
    expect(ctx.state().clock).toBeCloseTo(clock, 1);
    expect(ctx.week().friends.huu.food).toBe(food);
    expect(ctx.state().gateOpen).toBeUndefined();
    ctx.room.emote(ctx.players[1]!, 'wave', ctx.now());
    expect(ctx.lastOf('emote').playerId).toBe(ctx.players[1]!.playerId);
    expect(ctx.room.pause(ctx.admin, true)).toBeNull();
    const { t } = ctx.inspection();
    ctx.seconds(20);
    expect((ctx.room.debugSide()!.viewFor(ctx.admin.playerId) as CarReturnSideView).inspection.t).toBe(t);
    ctx.room.dispose();
  });

  test('half a tank and a dented car charge exactly the bill: cash before the bank, nobody under zero, and Alexander counts it', async () => {
    const ctx = await saturday({
      week: (w) => {
        Object.assign(w.friends.luiz, { cash: 50, bank: 1000 });
        Object.assign(w.friends.huu, { cash: 10, bank: 20 });
      },
    });
    ctx.leave();
    ctx.car(0.5, 0.4);
    ctx.drive();
    const bill = returnBill({ fuel: ctx.room.debugCarReturn()!.fuel, health: ctx.room.debugCarReturn()!.condition });
    expect(bill.condition).toBe(300);
    expect(bill.fuel).toBeGreaterThan(100);
    const happiness = happy(ctx);
    ctx.inspect();
    const shares = splitBill(bill.total, ['luiz', 'huu']);
    expect(ctx.week().moments).toEqual([{ day: 'saturday', kind: 'carCost', friends: ['luiz', 'huu'], numbers: { dh: bill.total } }]);
    expect(ctx.week().friends.luiz).toMatchObject({ cash: 0, bank: 1050 - shares.luiz! });
    expect(ctx.week().friends.huu).toMatchObject({ cash: 0, bank: 0 });
    expect(ctx.week().friends.alexander.lastSpend).toBe(ctx.week().clock);
    expect(happy(ctx)).toEqual(happiness.map((value) => Math.min(100, value + GOAL_DONE_HAPPINESS)));
    ctx.room.dispose();
  });

  test('a full and clean car charges nothing and gives 5 besides the goal', async () => {
    const ctx = await saturday({ week: (w) => { for (const id of CHARACTER_IDS) w.friends[id].happiness = 40; } });
    ctx.leave();
    ctx.car(1, 1);
    ctx.drive();
    const [money, happiness] = [banks(ctx), happy(ctx)];
    ctx.inspect();
    expect(banks(ctx)).toEqual(money);
    expect(ctx.week().friends.alexander.lastSpend).toBeNull();
    expect(ctx.week().moments.at(-1)).toMatchObject({ kind: 'carCost', numbers: { dh: 0 } });
    expect(happy(ctx)).toEqual(happiness.map((value) => value + GOAL_DONE_HAPPINESS + RETURN_FREE_HAPPINESS));
    ctx.room.dispose();
  });

  test('a total that does not divide is paid as the sheet shows it, after a reload too', async () => {
    const ctx = await saturday({ characters: ['huu', 'sounile', 'luiz'] });
    ctx.leave();
    ctx.car(0.35, 0.4);
    ctx.drive();
    ctx.drawn();
    ctx.seconds(10);
    ctx.room.hold(ctx.players[1]!, ctx.now());
    ctx.seconds(1);
    ctx.room.rejoin(ctx.players[1]!, ctx.connectionOf(ctx.players[1]!), ctx.now());
    const before = banks(ctx);
    ctx.seconds(33);
    const { shares, total } = ctx.inspection().bill;
    expect(total! % 3).not.toBe(0);
    ctx.seconds(2);
    expect(ctx.stage()).toBe('lounge');
    expect(banks(ctx)).toEqual(before.map((value, i) => value - shares![ctx.players[i]!.appearance.characterId]!));
    ctx.room.dispose();
  });

  test('a room closed in the middle of the inspection has charged nothing', async () => {
    const ctx = await saturday();
    ctx.leave();
    ctx.car(0.1, 0.1);
    ctx.drive();
    ctx.drawn();
    const money = banks(ctx);
    ctx.seconds(30);
    expect(ctx.room.toLobby(ctx.admin)).toBeNull();
    await flush();
    const saved = await ctx.saved();
    expect(ctx.players.map((player) => { const f = saved.friends[player.appearance.characterId]; return f.cash + f.bank; })).toEqual(money);
    expect(saved.goals.find((goal) => goal.id === 'returnCar')?.status ?? 'pending').toBe('pending');
    ctx.room.dispose();
  });
});

describe('the lounge', () => {
  for (const [score, extra] of [[60, LOUNGE_HAPPINESS], [59, 0]] as const) {
    test(`a mean of ${score} gives ${extra} happiness besides the goal`, async () => {
      const ctx = await saturday({ week: (w) => { for (const id of CHARACTER_IDS) w.friends[id].happiness = 40; } });
      ctx.leave();
      ctx.drive();
      ctx.inspect();
      ctx.drawn();
      ctx.run(2);
      const result = { kind: 'guide' as const, star: 'huu' as const, likes: 1, comment: 'x' };
      Object.assign(ctx.lounge(), { phase: 'slide', t: LOUNGE_SLIDE_SECONDS - 0.5, results: [{ ...result, score: score - 10, likes: 900 }, { ...result, score: score + 10, likes: 70 }], trolley: { x: 5, by: 'staff', holding: false, shown: true } });
      const happiness = happy(ctx);
      ctx.seconds(1);
      expect(ctx.stage()).toBe('trolley');
      expect(happy(ctx)).toEqual(happiness.map((value) => value + GOAL_DONE_HAPPINESS + extra));
      // His best one.
      expect(ctx.week().moments.filter((m) => m.kind === 'video')).toEqual([{ day: 'saturday', kind: 'video', friends: ['huu'], numbers: { likes: 900 } }]);
      ctx.room.dispose();
    });
  }

  test("the star's poses through the room count; another's and one out of time do not", async () => {
    const ctx = await saturday({ characters: ['huu', 'nandan'] });
    const [huu, nandan] = [ctx.players[0]!, ctx.players[1]!];
    ctx.leave();
    ctx.drive();
    ctx.inspect();
    ctx.drawn();
    ctx.seconds(LOUNGE_INTRO_SECONDS + LOUNGE_FIRST_ASK + 0.2);
    const { choice } = (ctx.lastOf('sideSnapshot').side as LoungeSideView).lounge.asked!;
    ctx.room.pose(huu, choice, 0.2);
    ctx.room.pose(nandan, choice, 99);
    ctx.run(2);
    expect(ctx.lounge().good).toBe(0);
    expect(ctx.lounge().open).toBe(0);
    ctx.room.pose(nandan, choice, 0.2);
    ctx.run(2);
    expect(ctx.lounge().good).toBe(1);
    expect(ctx.effectsSeen()).toContain('pose');
    ctx.room.dispose();
  });

  test('a star who leaves ends the video; with nobody there it stands; back, it goes on', async () => {
    const ctx = await saturday({ characters: ['huu', 'nandan'] });
    const [huu, nandan] = [ctx.players[0]!, ctx.players[1]!];
    ctx.leave();
    ctx.drive();
    ctx.inspect();
    ctx.drawn();
    ctx.seconds(LOUNGE_INTRO_SECONDS + 2);
    ctx.room.hold(nandan, ctx.now());
    ctx.run(2);
    expect(ctx.lounge().results.map((result) => result.star)).toEqual(['nandan']);
    ctx.room.hold(huu, ctx.now());
    const at = JSON.stringify(ctx.lounge());
    ctx.seconds(20);
    expect(JSON.stringify(ctx.lounge())).toBe(at);
    ctx.room.rejoin(huu, ctx.connectionOf(huu), ctx.now());
    ctx.seconds(1);
    expect(JSON.stringify(ctx.lounge())).not.toBe(at);
    const late = ctx.join_('sounile');
    ctx.room.catchUp(late);
    ctx.seconds(1);
    expect(ctx.ownOf(late)).toContainEqual({ type: 'stage', side: 'lounge' });
    expect(ctx.ownOf(late).some((message) => message.type === 'sideSnapshot' && message.side.kind === 'lounge')).toBe(true);
    ctx.room.dispose();
  });
});

test('who leaves the car return frees his place; with nobody there it stands', async () => {
  const ctx = await saturday();
  const [luiz, huu] = [ctx.admin, ctx.players[1]!];
  ctx.leave();
  ctx.drive();
  ctx.drawn();
  ctx.seconds(2);
  ctx.room.hold(huu, ctx.now());
  ctx.seconds(1);
  expect(ctx.carReturn().friends).toEqual([{ id: 'luiz', place: 0 }]);
  const late = ctx.join_('sounile');
  ctx.room.rejoin(huu, ctx.connectionOf(huu), ctx.now());
  ctx.seconds(1);
  expect(ctx.carReturn().friends).toEqual(expect.arrayContaining([{ id: 'sounile', place: 1 }, { id: 'huu', place: 2 }]));
  const { t } = ctx.inspection();
  for (const player of [luiz, huu, late]) ctx.room.hold(player, ctx.now());
  ctx.seconds(20);
  ctx.room.rejoin(luiz, ctx.connectionOf(luiz), ctx.now());
  ctx.seconds(1);
  expect(ctx.inspection().t).toBeCloseTo(t + 1, 0);
  ctx.room.dispose();
});

describe('a stage that waits for the games', () => {
  const waiting = async () => {
    const ctx = await saturday();
    ctx.leave();
    ctx.drive();
    return ctx;
  };

  test('stands still, answering inputs, until all have drawn it', async () => {
    const ctx = await waiting();
    const ack = ctx.lastOf('sideSnapshot').ackSeq;
    ctx.holding.set(ctx.admin.playerId, { moveX: 1 });
    ctx.seconds(2);
    expect(ctx.inspection().t).toBe(0);
    expect(ctx.lastOf('sideSnapshot').ackSeq).toBeGreaterThan(ack);
    ctx.room.loaded(ctx.admin);
    ctx.seconds(1);
    expect(ctx.inspection().t).toBe(0);
    ctx.room.loaded(ctx.players[1]!);
    ctx.run(6);
    expect(ctx.inspection().t).toBeGreaterThan(0);
    ctx.room.dispose();
  });

  test('begins after 10 s of running time when one never says so; a pause stops the count', async () => {
    const ctx = await waiting();
    ctx.room.loaded(ctx.admin);
    ctx.seconds(5);
    ctx.room.pause(ctx.admin, true);
    ctx.seconds(30);
    ctx.room.pause(ctx.admin, false);
    ctx.seconds(3 + 3.5);
    expect(ctx.inspection().t).toBe(0);
    ctx.seconds(2);
    expect(ctx.inspection().t).toBeGreaterThan(0);
    ctx.room.dispose();
  });

  test('hears `loaded` in a pause, and forgets it of one who reloads', async () => {
    const ctx = await waiting();
    const huu = ctx.players[1]!;
    ctx.room.pause(ctx.admin, true);
    ctx.room.loaded(huu);
    ctx.room.hold(huu, ctx.now());
    ctx.room.rejoin(huu, ctx.connectionOf(huu), ctx.now());
    ctx.room.loaded(ctx.admin);
    ctx.room.pause(ctx.admin, false);
    ctx.seconds(4);
    expect(ctx.inspection().t).toBe(0);
    ctx.room.loaded(huu);
    ctx.run(6);
    expect(ctx.inspection().t).toBeGreaterThan(0);
    ctx.room.dispose();
  });

  test('does not wait again for one who joins after the start', async () => {
    const ctx = await waiting();
    ctx.drawn();
    ctx.seconds(2);
    const { t } = ctx.inspection();
    ctx.join_('nandan');
    ctx.seconds(2);
    expect(ctx.inspection().t).toBeCloseTo(t + 2, 0);
    ctx.room.dispose();
  });
});

describe('Saturday saved in the airport', () => {
  const reopen = async (ctx: Awaited<ReturnType<typeof saturday>>) => {
    ctx.room.dispose();
    await flush();
    return saturday({ saved: (await ctx.store.load('home'))! });
  };
  const throughTheGate = (ctx: Awaited<ReturnType<typeof saturday>>) => {
    ctx.useGate();
    ctx.seconds(5.2);
    return ctx.stage();
  };

  test('after the car return it opens before the lounge, after the lounge before the trolley', async () => {
    const first = await saturday();
    first.leave();
    first.drive();
    first.inspect();
    const second = await reopen(first);
    expect([second.status('returnCar'), second.status('lounge')]).toEqual(['done', 'pending']);
    expect(throughTheGate(second)).toBe('lounge');
    second.film();
    const third = await reopen(second);
    expect([third.status('lounge'), third.status('plane')]).toEqual(['done', 'pending']);
    expect(throughTheGate(third)).toBe('trolley');
    third.room.dispose();
  });

  test('a week saved with the plane done and no lounge has filmed, with nothing given', async () => {
    const ctx = await saturday({ week: (w) => { w.clock = 90; w.friends.luiz.happiness = 40; w.goals = [{ id: 'pack', status: 'done' }, { id: 'returnCar', status: 'done' }, { id: 'plane', status: 'done' }]; } });
    expect(ctx.status('lounge')).toBe('done');
    expect(ctx.week().friends.luiz.happiness).toBeCloseTo(40, 0);
    ctx.room.dispose();
  });

  test('a week that already holds a complaint later than its clock does not silence Luiz', async () => {
    const ctx = await saturday({ week: (w) => { w.clock = 90; w.friends.luiz.lastComplain = 400; w.goals = [{ id: 'returnCar', status: 'done' }]; } });
    ctx.seconds(LOUIS_COMPLAIN_COOLDOWN + 1);
    ctx.room.complain(ctx.admin);
    expect(ctx.ofType('complain')).toHaveLength(1);
    ctx.room.dispose();
  });

  test('Luiz, who complained in the car return, can complain again in a new room', async () => {
    const first = await saturday();
    first.leave();
    first.seconds(60);
    first.drive();
    first.drawn();
    first.room.complain(first.admin);
    expect(first.ofType('complain')).toHaveLength(1);
    first.inspect();
    const saved = (await first.saved()).friends.luiz.lastComplain!;
    expect(saved).toBeLessThanOrEqual((await first.saved()).clock);
    const second = await reopen(first);
    second.seconds(LOUIS_COMPLAIN_COOLDOWN + 1);
    second.room.complain(second.admin);
    expect(second.ofType('complain')).toHaveLength(1);
    second.room.dispose();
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
      expect(ctx.ofType('stage').slice(-3).map((message) => message.side)).toEqual(['carReturn', 'lounge', 'trolley']);
      const absent = CHARACTER_IDS.filter((id) => !(characters as readonly CharacterId[]).includes(id));
      expect(ctx.toasts().filter((text) => text.endsWith(' is at the WC'))).toHaveLength(absent.length);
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
      onlyItsOwnStage(ctx.ownOf(ctx.admin));
      await flush();
      expect((await ctx.saved()).goals.find((goal) => goal.id === 'lounge')!.status).toBe('done');
      expect((await ctx.saved()).goals.find((goal) => goal.id === 'plane')!.status).toBe('done');
      expect((await ctx.saved()).day).toBe(7);
      ctx.room.dispose();
    });
  }
});
