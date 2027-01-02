import RAPIER from '@dimforge/rapier3d-compat';
import { TICK_DT, defaultAppearance, getCourse, newWeek, type ServerMessage, type Week, type World, type WorldEvent } from '@lodgy/shared';
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { createRoom } from './room';
import { createMemoryWeekStore } from './weekStore';

vi.setConfig({ testTimeout: 60000 });
beforeAll(async () => {
  await RAPIER.init();
});

const flush = async () => {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
};

// Saturday, up to the car return: out of the villa, and the car in the return bay.
async function inTheCarReturn() {
  const store = createMemoryWeekStore();
  const week = newWeek();
  week.day = 7;
  week.morning = JSON.parse(JSON.stringify({ ...week, clock: 0, goals: [], morning: null })) as Week;
  await store.save('home', JSON.stringify(week));
  const room = createRoom(RAPIER, { noun: 'home', weekStore: store, random: () => 0.4, log: () => {} }, 0);
  const messages: ServerMessage[] = [];
  const admin = room.add('P1', 'token-1-abcdefghij', { send: (data) => void messages.push(JSON.parse(data) as ServerMessage), close: () => {} });
  room.setAppearance(admin, defaultAppearance('huu'));
  const pending: WorldEvent[] = [];
  const patched = new WeakSet<World>();
  let time = 0;
  const seconds = (s: number) => {
    for (let i = 0; i < Math.round(s / TICK_DT); i++) {
      const world = room.debugWorld();
      if (world && !patched.has(world)) {
        patched.add(world);
        const step = world.step.bind(world);
        world.step = (...args) => [...step(...args), ...pending.splice(0)];
      }
      time += TICK_DT;
      room.update(time);
    }
  };
  room.configure(admin, { courseId: 'desert', vehicleId: 'lodgy', timeOfDay: 'midday', weather: 'clear', chain: false, mode: 'story' });
  await flush();
  expect(room.start(admin)).toBeNull();
  seconds(0.1);
  room.loaded(admin);
  seconds(1);
  pending.push({ kind: 'spot', tick: 0, playerId: admin.playerId, spotId: 'gate', spotKind: 'gate' });
  seconds(6);
  const { finish } = getCourse('airport-road');
  room.debugWorld()!.parkVehicle({ pos: { x: finish.center.x, y: 0, z: finish.center.z }, rot: finish.rot });
  seconds(9);
  expect(room.debugSide()!.kind).toBe('carReturn');
  return { room, admin };
}

describe('the run menu on a stage seen from the side', () => {
  test('has no checkpoint: the server refuses a restart from one and a skip, and allows the rest', async () => {
    const { room, admin } = await inTheCarReturn();
    expect(room.restartCheckpoint(admin)).toBe('bad_phase');
    expect(room.adminTool(admin, 'skipCheckpoint')).toBe('bad_phase');
    expect(room.pause(admin, true)).toBeNull();
    room.dispose();
  });
});
