import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAlbum, type AlbumStore } from './album';

const GOOD = 'fake-good-word';
const OTHER = 'fake-other-word';
const BAD = 'fake-bad-word';

interface Call {
  url: string;
  init: RequestInit;
  body: { word: string; name?: string };
}

type Handler = (call: Call) => Response | Promise<Response>;

function fake(handler: Handler) {
  const calls: Call[] = [];
  const fetch = (url: string, init: RequestInit): Promise<Response> => {
    const call = { url, init, body: JSON.parse(init.body as string) as Call['body'] };
    calls.push(call);
    return Promise.resolve(handler(call));
  };
  return { calls, fetch };
}

function memory(initial?: string) {
  const values = new Map<string, string>(initial === undefined ? [] : [['lodgy.album', initial]]);
  const store: AlbumStore = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
  };
  return { values, store };
}

const list = (photos: string[] = ['1.jpg', '2.jpg'], group: string | null = 'group.jpg') => Response.json({ photos, group });
const status = (code: number, headers: Record<string, string> = {}) => new Response('no', { status: code, headers });
const jpeg = (byte = 1) => new Response(new Blob([new Uint8Array([byte, 2, 3])]), { headers: { 'Content-Type': 'image/jpeg' } });
const bytes = async (blob: Blob | null | undefined) => (blob ? Array.from(new Uint8Array(await blob.arrayBuffer())) : null);

const server =
  (photos?: string[], group?: string | null): Handler =>
  ({ url, body }) => {
    if (body.word !== GOOD && body.word !== OTHER) return status(403);
    return url === '/album/list' ? list(photos, group) : jpeg(body.word === GOOD ? 1 : 9);
  };

function deferred() {
  let resolve!: (response: Response) => void;
  const promise = new Promise<Response>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const names = (calls: Call[]) => calls.filter((c) => c.url === '/album/photo').map((c) => c.body.name);

afterEach(() => {
  vi.useRealTimers();
});

describe('the word', () => {
  it('is closed and asks nothing without a word', async () => {
    const { calls, fetch } = fake(server());
    const album = createAlbum({ fetch, store: memory().store });
    expect(album.status()).toBe('closed');
    expect(await album.check()).toBe('closed');
    expect(await album.check('   ')).toBe('closed');
    await album.load();
    expect(calls).toHaveLength(0);
    expect(album.photos()).toEqual([]);
    expect(album.group()).toBeNull();
  });

  it('sends the word only in the body of an uncached POST', async () => {
    const { calls, fetch } = fake(server());
    await createAlbum({ fetch, store: null }).check(GOOD);
    const call = calls[0]!;
    expect(call.url).toBe('/album/list');
    expect(call.body).toEqual({ word: GOOD });
    expect(call.init).toMatchObject({ method: 'POST', cache: 'no-store', credentials: 'omit', redirect: 'error' });
    expect(new Headers(call.init.headers).get('content-type')).toBe('application/json');
    expect(call.init.signal).toBeInstanceOf(AbortSignal);
  });

  it('calls fetch as a plain function', async () => {
    let self: unknown = 'unset';
    const fetch = function (this: unknown) {
      self = this;
      return Promise.resolve(list());
    };
    await createAlbum({ fetch, store: null }).check(GOOD);
    expect(self).toBeUndefined();
  });

  it('is kept only once accepted, and tried again later', async () => {
    const { values, store } = memory();
    const { calls, fetch } = fake(server());
    const album = createAlbum({ fetch, store });
    expect(await album.check(BAD)).toBe('wrong');
    expect(values.size).toBe(0);
    expect(await album.check(GOOD)).toBe('open');
    expect(values.get('lodgy.album')).toBe(GOOD);
    const later = createAlbum({ fetch, store });
    expect(await later.check()).toBe('open');
    expect(calls.at(-1)!.body.word).toBe(GOOD);
  });

  it('is removed when the server says it is wrong', async () => {
    const { values, store } = memory(BAD);
    const { calls, fetch } = fake(server());
    const album = createAlbum({ fetch, store });
    expect(await album.check()).toBe('wrong');
    expect(values.size).toBe(0);
    expect(await album.check()).toBe('closed');
    expect(calls).toHaveLength(1);
  });

  it('works when storage throws or is missing', async () => {
    const fail = () => {
      throw new Error('refused');
    };
    for (const store of [null, { getItem: fail, setItem: fail, removeItem: fail }]) {
      const { fetch } = fake(server());
      const album = createAlbum({ fetch, store });
      expect(await album.check()).toBe('closed');
      expect(await album.check(GOOD)).toBe('open');
      expect(await album.check()).toBe('open');
      expect(await album.check(BAD)).toBe('wrong');
      expect(() => album.forget()).not.toThrow();
      expect(album.status()).toBe('closed');
    }
  });

  it('keeps the good album open when a new wrong word is typed', async () => {
    const { values, store } = memory();
    const { calls, fetch } = fake(server());
    const album = createAlbum({ fetch, store });
    await album.check(GOOD);
    await album.load();
    expect(await album.check(BAD)).toBe('wrong');
    expect(album.status()).toBe('open');
    expect(values.get('lodgy.album')).toBe(GOOD);
    expect(album.group()).not.toBeNull();
    await album.check();
    expect(calls.at(-1)!.body.word).toBe(GOOD);
  });

  it('is wrong once the open word is refused', async () => {
    const { values, store } = memory();
    let changed = false;
    const { fetch } = fake((call) => (changed ? status(403) : server()(call)));
    const album = createAlbum({ fetch, store });
    await album.check(GOOD);
    changed = true;
    expect(await album.check()).toBe('wrong');
    expect(album.status()).toBe('wrong');
    expect(values.size).toBe(0);
  });
});

describe('answers', () => {
  const cases: [string, () => Response | Promise<Response>, string][] = [
    ['403', () => status(403), 'wrong'],
    ['429', () => status(429, { 'Retry-After': '30' }), 'wait'],
    ['404', () => status(404), 'none'],
    ['405', () => status(405), 'none'],
    ['a page', () => new Response('<!doctype html>'), 'none'],
    ['a wrong shape', () => Response.json({ photos: 'x', group: null }), 'none'],
    ['null', () => Response.json(null), 'none'],
    ['a bad name', () => list(['../secret.jpg']), 'none'],
    ['a bad group', () => list([], 'no.png'), 'none'],
    ['500', () => status(500), 'offline'],
    ['503', () => status(503), 'offline'],
    ['no network', () => Promise.reject(new Error('network')), 'offline'],
  ];
  it.each(cases)('%s', async (_, answer, expected) => {
    const album = createAlbum({ fetch: fake(answer).fetch, store: null });
    expect(await album.check(GOOD)).toBe(expected);
    expect(album.status()).toBe(expected);
    await expect(album.load()).resolves.toBeUndefined();
  });

  it('keeps at most 40 photos', async () => {
    const many = Array.from({ length: 45 }, (_, i) => `${i}.jpg`);
    const album = createAlbum({ fetch: fake(server(many)).fetch, store: null });
    await album.check(GOOD);
    expect(album.photos()).toHaveLength(40);
  });

  it('counts the wait down and still asks the server while waiting', async () => {
    let time = 1000;
    const { calls, fetch } = fake(() => status(429, { 'Retry-After': '30' }));
    const album = createAlbum({ fetch, store: null, now: () => time });
    expect(album.waitSeconds()).toBe(0);
    await album.check(GOOD);
    expect(album.waitSeconds()).toBe(30);
    time += 10_500;
    expect(album.waitSeconds()).toBe(20);
    await album.check(GOOD);
    expect(calls).toHaveLength(2);
    time += 60_000;
    expect(album.waitSeconds()).toBe(0);
  });

  it.each(['the answer', 'the body'])('is offline after 20 s without %s', async (stuck) => {
    vi.useFakeTimers();
    const fetch = (_: string, init: RequestInit): Promise<Response> => {
      const aborted = new Promise<never>((_, reject) => init.signal!.addEventListener('abort', () => reject(new Error('aborted'))));
      if (stuck === 'the answer') return aborted;
      return Promise.resolve({ status: 200, headers: new Headers(), text: () => aborted } as unknown as Response);
    };
    const album = createAlbum({ fetch, store: null });
    const checked = album.check(GOOD);
    await vi.advanceTimersByTimeAsync(19_999);
    expect(album.status()).toBe('closed');
    await vi.advanceTimersByTimeAsync(1);
    expect(await checked).toBe('offline');
  });
});

describe('loading', () => {
  it('checks first, asks for the group photo first, then 3 at a time', async () => {
    const photos = ['1.jpg', '2.jpg', '3.jpg', '4.jpg', '5.jpg'];
    const waiting: ReturnType<typeof deferred>[] = [];
    const { calls, fetch } = fake(({ url }) => {
      if (url === '/album/list') return list(photos);
      const d = deferred();
      waiting.push(d);
      return d.promise;
    });
    const album = createAlbum({ fetch, store: memory(GOOD).store });
    const loading = album.load();
    await settle();
    expect(names(calls)).toEqual(['group.jpg']);
    expect(album.photos()).toEqual([null, null, null, null, null]);
    waiting.shift()!.resolve(jpeg(7));
    await settle();
    expect(names(calls)).toEqual(['group.jpg', '1.jpg', '2.jpg', '3.jpg']);
    expect(await bytes(album.group())).toEqual([7, 2, 3]);
    waiting[1]!.resolve(jpeg(5));
    await settle();
    expect(names(calls).at(-1)).toBe('4.jpg');
    expect(await bytes(album.photos()[1])).toEqual([5, 2, 3]);
    expect(album.photos()[0]).toBeNull();
    for (let i = 0; i < 6; i++) {
      waiting.forEach((d) => d.resolve(jpeg()));
      await settle();
    }
    await loading;
    expect(album.photos().every((p) => p !== null)).toBe(true);
  });

  it('is shared, and afterwards asks only for what is missing', async () => {
    let broken = true;
    const { calls, fetch } = fake((call) => {
      if (broken && call.body.name === '1.jpg') return status(500);
      if (broken && call.body.name === '2.jpg') return new Response('<html>', { headers: { 'Content-Type': 'text/html' } });
      if (broken && call.body.name === '3.jpg') return new Response('', { headers: { 'Content-Type': 'image/jpeg' } });
      return server(['1.jpg', '2.jpg', '3.jpg', '4.jpg'], null)(call);
    });
    const album = createAlbum({ fetch, store: null });
    await album.check(GOOD);
    const first = album.load();
    const second = album.load();
    await Promise.all([first, second]);
    expect(names(calls)).toHaveLength(4);
    expect(album.photos().map((p) => p !== null)).toEqual([false, false, false, true]);
    broken = false;
    calls.length = 0;
    await album.load();
    expect(names(calls)).toEqual(['1.jpg', '2.jpg', '3.jpg']);
    expect(album.group()).toBeNull();
  });

  it.each([
    [403, 'wrong'],
    [429, 'wait'],
  ])('stops at a %i and keeps what is loaded', async (code, expected) => {
    const { values, store } = memory();
    const photos = ['1.jpg', '2.jpg', '3.jpg', '4.jpg', '5.jpg'];
    const { calls, fetch } = fake((call) => (call.body.name === '1.jpg' ? status(code, { 'Retry-After': '9' }) : server(photos)(call)));
    const album = createAlbum({ fetch, store });
    await album.check(GOOD);
    await album.load();
    expect(album.status()).toBe(expected);
    expect(album.group()).not.toBeNull();
    expect(names(calls).length).toBeLessThan(6);
    expect(values.has('lodgy.album')).toBe(code === 429);
  });

  it('forget empties everything and drops what was still loading', async () => {
    const { values, store } = memory();
    const late = deferred();
    const { calls, fetch } = fake((call) => (call.url === '/album/photo' ? late.promise : server()(call)));
    const album = createAlbum({ fetch, store });
    await album.check(GOOD);
    const loading = album.load();
    await settle();
    album.forget();
    late.resolve(jpeg());
    await loading;
    expect(album.status()).toBe('closed');
    expect(values.size).toBe(0);
    expect(album.photos()).toEqual([]);
    expect(album.group()).toBeNull();
    expect(names(calls)).toHaveLength(1);
  });

  it('goes on when a wrong word is typed meanwhile', async () => {
    const photo = deferred();
    const { fetch } = fake((call) => (call.body.name === 'group.jpg' ? photo.promise : server()(call)));
    const album = createAlbum({ fetch, store: null });
    await album.check(GOOD);
    const loading = album.load();
    await settle();
    expect(await album.check(BAD)).toBe('wrong');
    photo.resolve(jpeg());
    await loading;
    expect(album.status()).toBe('open');
    expect(album.group()).not.toBeNull();
    expect(album.photos().every((p) => p !== null)).toBe(true);
  });

  it('drops the photos of the old word when a new word opens the album', async () => {
    const { fetch } = fake(server());
    const album = createAlbum({ fetch, store: null });
    await album.check(GOOD);
    await album.load();
    await album.check(OTHER);
    expect(album.photos()).toEqual([null, null]);
    expect(album.group()).toBeNull();
    await album.load();
    expect(await bytes(album.group())).toEqual([9, 2, 3]);
  });
});

describe('late answers', () => {
  it.each([
    ['open', () => list(['9.jpg'])],
    ['wrong', () => status(403)],
    ['wait', () => status(429, { 'Retry-After': '30' })],
  ])('an older check answering %s changes nothing', async (_, answer) => {
    const { values, store } = memory(BAD);
    const old = deferred();
    const { fetch } = fake((call) => (call.body.word === BAD ? old.promise : server()(call)));
    const album = createAlbum({ fetch, store });
    const first = album.check();
    expect(await album.check(GOOD)).toBe('open');
    old.resolve(answer());
    expect(await first).toBe('open');
    expect(album.status()).toBe('open');
    expect(values.get('lodgy.album')).toBe(GOOD);
    expect(album.photos()).toHaveLength(2);
    expect(album.waitSeconds()).toBe(0);
  });

  it.each([
    ['a photo', () => jpeg()],
    ['a refusal', () => status(403)],
  ])('an older load answering %s changes nothing', async (_, answer) => {
    const { values, store } = memory();
    const old = deferred();
    const { calls, fetch } = fake((call) => (call.url === '/album/photo' && call.body.word === GOOD ? old.promise : server()(call)));
    const album = createAlbum({ fetch, store });
    await album.check(GOOD);
    const loading = album.load();
    await settle();
    await album.check(OTHER);
    const next = album.load();
    old.resolve(answer());
    await Promise.all([loading, next]);
    expect(album.status()).toBe('open');
    expect(values.get('lodgy.album')).toBe(OTHER);
    expect(await bytes(album.group())).toEqual([9, 2, 3]);
    expect(calls.filter((c) => c.url === '/album/photo' && c.body.word === GOOD)).toHaveLength(1);
  });

  it('a load waits for the check under way instead of replacing it', async () => {
    const answer = deferred();
    const { calls, fetch } = fake((call) => (call.url === '/album/list' ? answer.promise : jpeg()));
    const album = createAlbum({ fetch, store: memory(BAD).store });
    const checked = album.check(GOOD);
    const loading = album.load();
    answer.resolve(list());
    expect(await checked).toBe('open');
    await loading;
    expect(calls.filter((c) => c.url === '/album/list')).toHaveLength(1);
    expect(album.photos().every((p) => p !== null)).toBe(true);
  });
});
