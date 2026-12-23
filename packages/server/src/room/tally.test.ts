import RAPIER from '@dimforge/rapier3d-compat';
import { TICK_DT, type ServerMessage, type WorldEvent } from '@lodgy/shared';
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { createRoomServer } from './server';
import { connectFakeClient, createFakeDeps, startRun, type FakeClient } from './testing';

beforeAll(async () => {
  await RAPIER.init();
});

const token = (n: number) => `token-${n}-abcdefghij`;

function setup() {
  const fake = createFakeDeps(RAPIER);
  const server = createRoomServer(fake.deps, { campaign: ['test', 'segment-demo'] });
  const host = connectFakeClient(server);
  host.send({ type: 'create', name: 'Amal', token: token(1) });
  const room = host.last('welcome').room;
  const guest = connectFakeClient(server);
  guest.send({ type: 'join', room, name: 'Badr', token: token(2) });
  guest.send({ type: 'ready', ready: true });
  // Keeps both connections alive while the clock runs.
  const advance = (seconds: number, clients: FakeClient[] = [host, guest]) => {
    for (let left = seconds; left > 1e-9; left -= 1) {
      fake.advance(Math.min(1, left));
      for (const client of clients) client.send({ type: 'pong' });
    }
  };
  // The next step of the world also reports these events.
  const happen = (...events: WorldEvent[]) => {
    const world = server.debugWorld(room)!;
    const step = world.step.bind(world);
    vi.spyOn(world, 'step').mockImplementationOnce((inputs) => [...step(inputs), ...events]);
    advance(2 * TICK_DT);
  };
  return { ...fake, server, host, guest, room, advance, happen };
}

const tallies = (client: FakeClient) => client.ofType('tally') as Extract<ServerMessage, { type: 'tally' }>[];
const counts = (client: FakeClient, id: string) => {
  const { knockouts, revives, downs } = client.last('tally').players[id]!;
  return { knockouts, revives, downs };
};
const none = { knockouts: 0, revives: 0, downs: 0 };

describe('step 46: the tally', () => {
  test('nothing is sent in the lobby; a run starts at zero for everyone', () => {
    const { host, guest, advance } = setup();
    advance(5);
    expect(tallies(host)).toHaveLength(0);
    startRun(host);
    advance(0.1);
    for (const client of [host, guest]) {
      expect(client.last('tally').players).toEqual({ p1: { ...none, ping: 0 }, p2: { ...none, ping: expect.any(Number) } });
    }
  });

  test('a knockout counts for the shooter, a revive for the reviver and a down for the downed', () => {
    const { host, advance, happen } = setup();
    startRun(host);
    advance(2);
    happen(
      { kind: 'shot', tick: 1, playerId: 'p2', hit: true, killed: true },
      { kind: 'shot', tick: 1, playerId: 'p2', hit: true },
      { kind: 'downed', tick: 1, playerId: 'p1' },
      { kind: 'revive', tick: 1, playerId: 'p1', byId: 'p2' },
    );
    advance(1.1);
    expect(counts(host, 'p1')).toEqual({ ...none, downs: 1 });
    expect(counts(host, 'p2')).toEqual({ ...none, knockouts: 1, revives: 1 });
  });

  test('a change goes out at once after a quiet second, further changes at most once per second, the rest every 3 s', () => {
    const { host, advance, happen } = setup();
    startRun(host);
    advance(1.5);
    let before = tallies(host).length;
    happen({ kind: 'downed', tick: 1, playerId: 'p1' });
    expect(tallies(host)).toHaveLength(before + 1);
    happen({ kind: 'downed', tick: 1, playerId: 'p1' });
    happen({ kind: 'downed', tick: 1, playerId: 'p1' });
    expect(tallies(host)).toHaveLength(before + 1);
    advance(1);
    expect(tallies(host)).toHaveLength(before + 2);
    expect(counts(host, 'p1').downs).toBe(3);
    before = tallies(host).length;
    advance(9);
    expect(tallies(host).length - before).toBe(3);
  });

  test('it survives a stage change and a reconnect, and a new run resets it', () => {
    const { host, guest, server, room, advance, happen } = setup();
    host.send({ type: 'configure', courseId: 'test', vehicleId: 'lodgy', timeOfDay: 'midday', weather: 'clear', chain: true, mode: 'race' });
    guest.send({ type: 'ready', ready: true });
    startRun(host);
    advance(2);
    happen({ kind: 'downed', tick: 1, playerId: 'p2' });
    guest.close();
    advance(1.5, [host]);
    expect(counts(host, 'p2').downs).toBe(1);
    const again = connectFakeClient(server);
    again.send({ type: 'join', room, name: 'Badr', token: token(2) });
    expect(counts(again, 'p2').downs).toBe(1);

    const first = server.debugWorld(room)!;
    vi.spyOn(first, 'status').mockReturnValueOnce({ ...first.status(), state: 'won' });
    advance(0.1, [host, again]);
    expect(server.debugWorld(room)).not.toBe(first);
    advance(3.1, [host, again]);
    expect(counts(host, 'p2').downs).toBe(1);

    host.send({ type: 'toLobby' });
    again.send({ type: 'ready', ready: true });
    advance(6, [host, again]);
    startRun(host);
    advance(0.1, [host, again]);
    expect(counts(host, 'p2')).toEqual(none);
  });

  test('restarting the course is a new run', () => {
    const { host, advance, happen } = setup();
    startRun(host);
    advance(6);
    happen({ kind: 'downed', tick: 1, playerId: 'p1' });
    host.send({ type: 'restartCourse' });
    advance(1.1);
    expect(counts(host, 'p1')).toEqual(none);
  });

  test('ping is the time from the ping to the pong, in ms', () => {
    const { host, advance } = setup();
    startRun(host);
    advance(0.1);
    const before = host.ofType('ping').length;
    while (host.ofType('ping').length === before) advance(TICK_DT, []);
    advance(0.12, []);
    host.send({ type: 'pong' });
    // A second pong for the same ping changes nothing.
    advance(0.5, []);
    host.send({ type: 'pong' });
    advance(3.1, []);
    const ping = host.last('tally').players.p1!.ping;
    expect(Number.isInteger(ping)).toBe(true);
    expect(ping).toBeGreaterThanOrEqual(120);
    expect(ping).toBeLessThanOrEqual(137);
  });
});
