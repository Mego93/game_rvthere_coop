import { expect, test } from 'vitest';
import { ALBUM_TRIES, ALBUM_WAIT, createAlbumGate, type GateStorage } from './albumGate';

function fakeStorage() {
  const data = new Map<string, unknown>();
  const seen = { alarm: null as number | null, reads: 0, writes: 0 };
  const tick = () => new Promise((resolve) => setTimeout(resolve, 1));
  const storage: GateStorage = {
    get: async (key) => {
      seen.reads++;
      await tick();
      return structuredClone(data.get(key));
    },
    put: async (key, value) => {
      await tick();
      seen.writes++;
      data.set(key, structuredClone(value));
    },
    deleteAll: async () => {
      data.clear();
    },
    setAlarm: async (time) => {
      seen.alarm = time;
    },
  };
  return { storage, data, seen };
}

function setup() {
  const fake = fakeStorage();
  const clock = { now: 1_000_000 };
  const gate = createAlbumGate(fake.storage, () => clock.now);
  const restart = () => createAlbumGate(fake.storage, () => clock.now);
  return { ...fake, clock, gate, restart };
}

const wrong = async (gate: ReturnType<typeof createAlbumGate>, times: number) => {
  for (let i = 0; i < times; i++) expect(await gate.attempt(false)).toBe(0);
};

test('the limit is five tries and ten minutes', () => {
  expect([ALBUM_TRIES, ALBUM_WAIT]).toEqual([5, 600]);
});

test('five wrong tries are accepted and the sixth is refused, right or wrong', async () => {
  const { gate } = setup();
  await wrong(gate, 5);
  expect(await gate.attempt(false)).toBe(600);
  expect(await gate.attempt(true)).toBe(600);
});

test('the seconds left are rounded up and a try during the wait does not lengthen it', async () => {
  const { gate, clock } = setup();
  await wrong(gate, 5);
  clock.now += 100_500;
  expect(await gate.attempt(false)).toBe(500);
  clock.now += 499_499;
  expect(await gate.attempt(true)).toBe(1);
  clock.now += 1;
  expect(await gate.attempt(false)).toBe(0);
  await wrong(gate, 4);
  expect(await gate.attempt(false)).toBe(600);
});

test('a right try clears the count', async () => {
  const { gate, data, restart } = setup();
  await wrong(gate, 4);
  expect(await gate.attempt(true)).toBe(0);
  expect(data.size).toBe(0);
  await wrong(restart(), 5);
});

test('a right try with no count writes nothing', async () => {
  const { gate, seen } = setup();
  expect(await gate.attempt(true)).toBe(0);
  expect(seen.writes).toBe(0);
  expect(seen.alarm).toBeNull();
});

test('a count is forgotten ten minutes after its last wrong try', async () => {
  const { gate, clock } = setup();
  await wrong(gate, 4);
  clock.now += 599_999;
  await wrong(gate, 1);
  expect(await gate.attempt(false)).toBe(600);
  clock.now += 600_000;
  await wrong(gate, 4);
  clock.now += 600_000;
  await wrong(gate, 5);
});

test('an alarm deletes the storage once the count is old', async () => {
  const { gate, data, seen, clock } = setup();
  await wrong(gate, 2);
  expect(seen.alarm).toBe(clock.now + 600_000);
  clock.now += 600_000;
  await gate.alarm();
  expect(data.size).toBe(0);
});

test('an early alarm keeps the count and sets itself again', async () => {
  const { gate, data, seen, clock } = setup();
  await wrong(gate, 5);
  const end = clock.now + 600_000;
  seen.alarm = null;
  clock.now += 1000;
  await gate.alarm();
  expect(data.size).toBe(1);
  expect(seen.alarm).toBe(end);
  expect(await gate.attempt(false)).toBe(599);
});

test('many wrong tries at the same instant cannot pass more than five', async () => {
  const { gate, seen } = setup();
  const waits = await Promise.all(Array.from({ length: 30 }, () => gate.attempt(false)));
  expect(waits.filter((wait) => wait === 0)).toHaveLength(5);
  expect(waits.filter((wait) => wait === 600)).toHaveLength(25);
  expect(seen.reads).toBe(1);
});

test('the state is stored before the answer, so a restarted gate still waits', async () => {
  const { gate, restart } = setup();
  await wrong(gate, 5);
  expect(await restart().attempt(true)).toBe(600);
});

test('a storage that fails rejects, and is read again the next time', async () => {
  const fake = fakeStorage();
  let down = true;
  const gate = createAlbumGate({ ...fake.storage, get: (key) => (down ? Promise.reject(new Error('down')) : fake.storage.get(key)) }, () => 0);
  await expect(gate.attempt(true)).rejects.toThrow('down');
  down = false;
  expect(await gate.attempt(true)).toBe(0);
  const full = createAlbumGate({ ...fake.storage, put: () => Promise.reject(new Error('full')) }, () => 0);
  await expect(full.attempt(false)).rejects.toThrow('full');
});
