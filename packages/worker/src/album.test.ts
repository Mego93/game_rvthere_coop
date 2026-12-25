import { ALBUM_LIST_PATH, ALBUM_PHOTO_PATH } from '@lodgy/shared';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { albumResponse, type AlbumBucket, type AlbumDeps } from './album';

const WORD = 'Fake Test Wörd';
const BYTES = new Uint8Array([255, 216, 1, 2, 3, 255, 217]);
const logs: unknown[][] = [];

beforeEach(() => {
  logs.length = 0;
  for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => void logs.push(args));
  }
});
afterEach(() => {
  expect(JSON.stringify(logs.map((args) => args.map(String))).toLowerCase()).not.toContain('fake test');
  vi.restoreAllMocks();
});

function fakeBucket(names: string[], pageSize = 3) {
  const stored = new Map(names.map((name) => [name, BYTES]));
  const calls: string[] = [];
  const bucket: AlbumBucket = {
    list: async (options) => {
      calls.push('list');
      const keys = [...stored.keys()].sort();
      const start = Number(options?.cursor ?? 0);
      const truncated = start + pageSize < keys.length;
      return { objects: keys.slice(start, start + pageSize).map((key) => ({ key })), truncated, cursor: truncated ? String(start + pageSize) : undefined };
    },
    get: async (key) => {
      calls.push('get');
      const bytes = stored.get(key);
      return bytes ? { arrayBuffer: async () => bytes.slice().buffer } : null;
    },
  };
  return { bucket, stored, calls };
}

function setup(names: string[] = ['1.jpg'], deps: Partial<AlbumDeps> = {}) {
  const fake = fakeBucket(names);
  const tries: boolean[] = [];
  const full: AlbumDeps = {
    word: WORD,
    bucket: fake.bucket,
    attempt: async (right) => {
      tries.push(right);
      return 0;
    },
    ...deps,
  };
  return { ...fake, tries, deps: full };
}

interface Init {
  method?: string;
  type?: string | null;
  body?: BodyInit;
}

const request = (path: string, data: unknown = { word: WORD }, init: Init = {}) => {
  const method = init.method ?? 'POST';
  const headers = new Headers();
  if (init.type !== null) headers.set('Content-Type', init.type ?? 'application/json');
  const body = method === 'GET' || method === 'HEAD' ? undefined : (init.body ?? new TextEncoder().encode(JSON.stringify(data)));
  return new Request('https://x.test' + path, { method, headers, body, duplex: 'half' } as RequestInit);
};

const common = (response: Response) => {
  expect(response.headers.get('Cache-Control')).toBe('no-store');
  expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
  expect(response.headers.get('Cross-Origin-Resource-Policy')).toBe('same-origin');
};

test('without a bucket or a word every request is 404, before anything else', async () => {
  for (const missing of [{ bucket: undefined }, { word: undefined }, { word: '' }, { word: ' \t\n' }]) {
    const { deps, tries, calls } = setup(['1.jpg'], missing);
    for (const incoming of [request(ALBUM_LIST_PATH), request(ALBUM_LIST_PATH, {}, { method: 'GET', type: null }), request('/album/x', 'nonsense')]) {
      const response = await albumResponse(incoming, deps);
      expect(response.status).toBe(404);
      common(response);
    }
    expect(tries).toEqual([]);
    expect(calls).toEqual([]);
  }
});

test('only a POST of JSON is heard, and neither refusal is a try', async () => {
  const { deps, tries, calls } = setup();
  for (const method of ['GET', 'HEAD', 'PUT', 'DELETE', 'OPTIONS']) {
    const response = await albumResponse(request(ALBUM_LIST_PATH, { word: WORD }, { method }), deps);
    expect(response.status, method).toBe(405);
    expect(response.headers.get('Allow')).toBe('POST');
    common(response);
  }
  for (const type of [null, 'text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data', 'application/jsonx']) {
    const response = await albumResponse(request(ALBUM_LIST_PATH, { word: WORD }, { type }), deps);
    expect(response.status, String(type)).toBe(415);
    common(response);
  }
  expect(tries).toEqual([]);
  expect(calls).toEqual([]);
  expect((await albumResponse(request(ALBUM_LIST_PATH, { word: WORD }, { type: 'Application/JSON; charset=utf-8' }), deps)).status).toBe(200);
});

test('the word in the address or a header is not read', async () => {
  const { deps, tries } = setup();
  const incoming = new Request('https://x.test/album/list?word=fake', { method: 'POST', headers: { 'Content-Type': 'application/json', Word: 'fake' }, body: '{}' });
  expect((await albumResponse(incoming, deps)).status).toBe(400);
  expect(tries).toEqual([]);
});

test('a body that is not a small JSON object with a word is 400 and not a try', async () => {
  const { deps, tries, calls } = setup();
  const bodies = ['', 'nonsense', 'null', '[]', '"fake"', '{}', '{"word":1}', '{"word":["fake"]}', '{"word":""}', '{"word":"  \\n "}', JSON.stringify({ word: 'f'.repeat(201) })];
  bodies.push(JSON.stringify({ word: 'fake', name: 'n'.repeat(2048) }));
  for (const body of bodies) {
    const response = await albumResponse(request(ALBUM_LIST_PATH, undefined, { body }), deps);
    expect(response.status, body.slice(0, 40)).toBe(400);
    common(response);
  }
  expect(tries).toEqual([]);
  expect(calls).toEqual([]);
});

test('2048 bytes are read and one more is refused, counted while reading', async () => {
  const { deps } = setup();
  const json = JSON.stringify({ word: WORD });
  const size = new TextEncoder().encode(json).length;
  const at = (bytes: number) => albumResponse(request(ALBUM_LIST_PATH, undefined, { body: json + ' '.repeat(bytes - size) }), deps);
  expect((await at(2048)).status).toBe(200);
  expect((await at(2049)).status).toBe(400);

  let pulled = 0;
  let cancelled = false;
  const endless = new ReadableStream<Uint8Array>({
    pull: (controller) => {
      pulled++;
      controller.enqueue(new Uint8Array(512).fill(32));
    },
    cancel: () => void (cancelled = true),
  });
  expect((await albumResponse(request(ALBUM_LIST_PATH, undefined, { body: endless }), deps)).status).toBe(400);
  expect(pulled).toBeLessThan(10);
  expect(cancelled).toBe(true);
});

test('a word of 200 characters is a try', async () => {
  const { deps, tries } = setup();
  expect((await albumResponse(request(ALBUM_LIST_PATH, { word: 'f'.repeat(200) }), deps)).status).toBe(403);
  expect(tries).toEqual([false]);
});

test('capitals, the encoding of accents and extra spaces do not matter', async () => {
  for (const word of [WORD, 'fake test wörd', '  FAKE \t TEST\u00a0 WÖRD \n', WORD.normalize('NFD')]) {
    const { deps, tries } = setup();
    expect((await albumResponse(request(ALBUM_LIST_PATH, { word }), deps)).status, JSON.stringify(word)).toBe(200);
    expect(tries).toEqual([true]);
  }
  const stored = setup(['1.jpg'], { word: `  ${WORD.normalize('NFD').toUpperCase()}  ` });
  expect((await albumResponse(request(ALBUM_LIST_PATH), stored.deps)).status).toBe(200);
});

test('the curly apostrophes and long dashes a phone types do not matter', async () => {
  for (const word of ["fake l'arbre-test", 'fake l\u2019arbre\u2013test', 'fake l\u2018arbre\u2014test']) {
    const { deps } = setup(['1.jpg'], { word: 'Fake l\u2019arbre-test' });
    expect((await albumResponse(request(ALBUM_LIST_PATH, { word }), deps)).status, word).toBe(200);
  }
});

test('any other word is 403 and reads nothing', async () => {
  for (const word of ['fake', 'Fake Test Word', 'FakeTestWörd', `${WORD}s`]) {
    const { deps, tries, calls } = setup();
    const response = await albumResponse(request(ALBUM_LIST_PATH, { word }), deps);
    expect(response.status, word).toBe(403);
    common(response);
    expect(tries).toEqual([false]);
    expect(calls).toEqual([]);
  }
});

test('the try is counted before the storage is read', async () => {
  const order: string[] = [];
  const fake = fakeBucket(['1.jpg']);
  const deps: AlbumDeps = {
    word: WORD,
    bucket: { list: (options) => (order.push('list'), fake.bucket.list(options)), get: fake.bucket.get },
    attempt: async () => {
      await new Promise((resolve) => setTimeout(resolve, 1));
      order.push('try');
      return 0;
    },
  };
  await albumResponse(request(ALBUM_LIST_PATH), deps);
  expect(order).toEqual(['try', 'list']);
});

test('a wait is 429 with Retry-After, also for the right word', async () => {
  for (const [path, word] of [[ALBUM_LIST_PATH, WORD], [ALBUM_PHOTO_PATH, 'fake'], ['/album/other', WORD]] as const) {
    const { deps, calls } = setup(['1.jpg'], { attempt: async () => 37 });
    const response = await albumResponse(request(path, { word, name: '1.jpg' }), deps);
    expect(response.status).toBe(429);
    expect(response.headers.get('Retry-After')).toBe('37');
    common(response);
    expect(calls).toEqual([]);
  }
});

test('a failing count or storage is 503, never the photo', async () => {
  const down = () => Promise.reject(new Error('down'));
  const gateless = setup(['1.jpg'], { attempt: down });
  const broken = setup(['1.jpg'], { bucket: { list: down, get: down } });
  const unreadable = setup(['1.jpg'], { bucket: { list: down, get: async () => ({ arrayBuffer: down }) } });
  for (const { deps } of [gateless, broken, unreadable]) {
    for (const path of [ALBUM_LIST_PATH, ALBUM_PHOTO_PATH]) {
      const response = await albumResponse(request(path, { word: WORD, name: '1.jpg' }), deps);
      expect(response.status).toBe(503);
      expect(response.headers.get('Content-Type')).toMatch(/^text\/plain/);
      common(response);
    }
  }
  expect(gateless.calls).toEqual([]);
});

test('every refusal has the same body with an empty album and a full one', async () => {
  const cases: [string, () => Request, Partial<AlbumDeps>][] = [
    ['off', () => request(ALBUM_LIST_PATH), { word: undefined }],
    ['method', () => request(ALBUM_LIST_PATH, {}, { method: 'GET' }), {}],
    ['type', () => request(ALBUM_LIST_PATH, {}, { type: 'text/plain' }), {}],
    ['body', () => request(ALBUM_LIST_PATH, {}), {}],
    ['wrong list', () => request(ALBUM_LIST_PATH, { word: 'fake' }), {}],
    ['wrong photo', () => request(ALBUM_PHOTO_PATH, { word: 'fake', name: '1.jpg' }), {}],
    ['wrong name', () => request(ALBUM_PHOTO_PATH, { word: 'fake', name: '../x' }), {}],
    ['waiting', () => request(ALBUM_PHOTO_PATH, { word: WORD, name: '1.jpg' }), { attempt: async () => 5 }],
    ['count down', () => request(ALBUM_LIST_PATH), { attempt: () => Promise.reject(new Error('down')) }],
  ];
  for (const [label, make, extra] of cases) {
    const answers: string[] = [];
    for (const names of [[], ['1.jpg', '2.jpg', 'group.jpg']]) {
      const { deps, calls } = setup(names, extra);
      const response = await albumResponse(make(), deps);
      expect(response.status, label).toBeGreaterThanOrEqual(400);
      answers.push(JSON.stringify([response.status, [...response.headers], await response.text()]));
      expect(calls, label).toEqual([]);
    }
    expect(answers[0], label).toBe(answers[1]);
  }
});

test('the list reads all pages, keeps only album names, sets the group apart and sorts', async () => {
  const names = ['10.jpg', '2.jpg', '1.jpg', 'group.jpg', 'notes.txt', 'Upper.jpg', 'sub/3.jpg', '.hidden.jpg', 'pool.jpg'];
  const { deps, calls } = setup(names);
  const response = await albumResponse(request(ALBUM_LIST_PATH), deps);
  expect(response.status).toBe(200);
  expect(response.headers.get('Content-Type')).toMatch(/^application\/json/);
  common(response);
  expect(await response.json()).toEqual({ photos: ['1.jpg', '2.jpg', '10.jpg', 'pool.jpg'], group: 'group.jpg' });
  expect(calls).toEqual(['list', 'list', 'list']);
});

test('the list holds at most 40 photos besides the group', async () => {
  const names = Array.from({ length: 45 }, (_, i) => `${i + 1}.jpg`);
  const { deps } = setup([...names, 'group.jpg']);
  expect(await (await albumResponse(request(ALBUM_LIST_PATH), deps)).json()).toEqual({ photos: names.slice(0, 40), group: 'group.jpg' });
});

test('an empty storage is an empty list', async () => {
  const { deps } = setup([]);
  expect(await (await albumResponse(request(ALBUM_LIST_PATH), deps)).json()).toEqual({ photos: [], group: null });
});

test('an unknown album path is 404 after the checks', async () => {
  const { deps, tries, calls } = setup();
  for (const path of ['/album/', '/album/list/', '/album/photo/1.jpg', '/album/1.jpg']) {
    expect((await albumResponse(request(path), deps)).status, path).toBe(404);
  }
  expect(tries).toHaveLength(4);
  expect(calls).toEqual([]);
  expect((await albumResponse(request('/album/1.jpg', { word: 'fake' }), deps)).status).toBe(403);
});

test('a photo is the stored bytes as a jpeg', async () => {
  const { deps } = setup(['1.jpg']);
  const response = await albumResponse(request(ALBUM_PHOTO_PATH, { word: WORD, name: '1.jpg' }), deps);
  expect(response.status).toBe(200);
  expect(response.headers.get('Content-Type')).toBe('image/jpeg');
  common(response);
  expect(new Uint8Array(await response.arrayBuffer())).toEqual(BYTES);
});

test('a name that is not an album name is 400 and never reaches the storage', async () => {
  const { deps, calls } = setup(['1.jpg']);
  for (const name of [undefined, 1, null, '', '../1.jpg', 'A.jpg', '1.png', '1.jpg/']) {
    const response = await albumResponse(request(ALBUM_PHOTO_PATH, { word: WORD, name }), deps);
    expect(response.status, String(name)).toBe(400);
    common(response);
  }
  expect(calls).toEqual([]);
});

test('a photo that is not there, or was removed, is 404', async () => {
  const { deps, stored } = setup(['1.jpg']);
  const get = async (name: string) => (await albumResponse(request(ALBUM_PHOTO_PATH, { word: WORD, name }), deps)).status;
  expect(await get('2.jpg')).toBe(404);
  expect(await get('1.jpg')).toBe(200);
  stored.delete('1.jpg');
  expect(await get('1.jpg')).toBe(404);
});

test('a storage failure leaves a fixed line in the logs, without the error or the word', async () => {
  const { deps } = setup();
  deps.bucket!.list = async () => {
    throw new Error(`broken for ${WORD}`);
  };
  expect((await albumResponse(request(ALBUM_LIST_PATH), deps)).status).toBe(503);
  expect(logs).toEqual([['album: the storage or the count of tries failed']]);
});
