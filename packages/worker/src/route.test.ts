import { expect, test, vi } from 'vitest';
import { addressGroup as addressGroup } from './address';
import { createAlbumGate } from './albumGate';
import { CREATE_HEADER, route, type RouteEnv } from './route';

const upgrade = { Upgrade: 'websocket' };

function fakeEnv(claims: (noun: string) => Response = () => new Response('free')) {
  const seen: { noun: string; url: string; headers: Headers }[] = [];
  const env = {
    ASSETS: { fetch: async () => new Response('asset') },
    ROOM: {
      idFromName: (noun: string) => noun,
      get: (noun: string) => ({
        fetch: async (request: Request) => {
          seen.push({ noun, url: request.url, headers: request.headers });
          if (new URL(request.url).pathname === '/claim') return claims(noun);
          return new Response('routed:' + noun);
        },
      }),
    },
  } as unknown as RouteEnv;
  return { env, seen };
}

const req = (path: string, headers: Record<string, string> = {}) => new Request('https://x.test' + path, { headers });

test('anything but the socket path goes to the assets', async () => {
  const { env } = fakeEnv();
  expect(await (await route(req('/almond'), env)).text()).toBe('asset');
});

test('the socket path without an upgrade is 426', async () => {
  const { env } = fakeEnv();
  const response = await route(req('/ws'), env);
  expect(response.status).toBe(426);
  expect(response.headers.get('Upgrade')).toBe('websocket');
});

test('a bare /ws, a bad noun and a reserved or long noun are 400', async () => {
  const { env, seen } = fakeEnv();
  for (const query of ['', '?noun=Bad!', '?noun=assets', '?noun=' + 'a'.repeat(33)]) {
    expect((await route(req('/ws' + query, upgrade), env)).status, query).toBe(400);
  }
  expect(seen).toEqual([]);
});

test('a join goes to the Object of its noun, without the create header even if the client sent one', async () => {
  const { env, seen } = fakeEnv();
  expect(await (await route(req('/ws?noun=camel', { ...upgrade, [CREATE_HEADER]: '1' }), env)).text()).toBe('routed:camel');
  expect(seen[0]!.noun).toBe('camel');
  expect(seen[0]!.headers.get(CREATE_HEADER)).toBeNull();
  expect(seen[0]!.headers.get('Upgrade')).toBe('websocket');
});

test('a create claims a noun, then forwards the upgrade there with ?noun= and the create header', async () => {
  const taken = new Set(['tagine']);
  const { env, seen } = fakeEnv((noun) => new Response(taken.has(noun) ? 'taken' : 'free'));
  const draws = [0, 0.02];
  const response = await route(req('/ws?create=1', upgrade), env, () => draws.shift() ?? 0);
  expect(await response.text()).toBe('routed:camel');
  expect(seen.map((s) => s.noun)).toEqual(['tagine', 'camel', 'camel']);
});

test('a create retries on taken, and answers 503 after 20 failures', async () => {
  const draws = [0, 0, 0.5];
  let i = 0;
  const { env, seen } = fakeEnv((noun) => new Response(seen.filter((s) => s.url.includes('/claim')).length < 3 ? 'taken' : 'free'));
  const ok = await route(req('/ws?create=1', upgrade), env, () => draws[i++] ?? 0);
  expect(await ok.text()).toMatch(/^routed:/);
  const last = seen[seen.length - 1]!;
  expect(new URL(last.url).searchParams.get('noun')).toBe(last.noun);
  expect(new URL(last.url).searchParams.has('create')).toBe(false);
  expect(last.headers.get(CREATE_HEADER)).toBe('1');

  const full = fakeEnv(() => new Response('taken'));
  expect((await route(req('/ws?create=1', upgrade), full.env)).status).toBe(503);
  expect(full.seen).toHaveLength(20);
});

test('a failing claim is an error, not a taken noun', async () => {
  const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { env, seen } = fakeEnv(() => new Response('boom', { status: 500 }));
  expect((await route(req('/ws?create=1', upgrade), env)).status).toBe(500);
  expect(seen).toHaveLength(1);
  expect(spy).toHaveBeenCalled();
  spy.mockRestore();
});

const WORD = 'fake route word';

function albumEnv(extra: Partial<RouteEnv> = {}) {
  const { env } = fakeEnv();
  const gates = new Map<string, ReturnType<typeof createAlbumGate>>();
  const asked: string[] = [];
  const gate = (name: string) => {
    let made = gates.get(name);
    if (!made) {
      const data = new Map<string, unknown>();
      made = createAlbumGate(
        { get: async (key) => data.get(key), put: async (key, value) => void data.set(key, value), deleteAll: async () => data.clear(), setAlarm: async () => {} },
        () => 0,
      );
      gates.set(name, made);
    }
    return made;
  };
  const ALBUM_GATE = {
    idFromName: (name: string) => name,
    get: (name: string) => ({
      fetch: async (request: Request) => {
        asked.push(request.url);
        expect(request.body).toBeNull();
        return new Response(String(await gate(name).attempt(new URL(request.url).searchParams.get('right') === '1')));
      },
    }),
  } as unknown as DurableObjectNamespace;
  const ALBUM = { list: async () => ({ objects: [{ key: '1.jpg' }], truncated: false }), get: async () => null };
  return { env: { ...env, ALBUM, ALBUM_WORD: WORD, ALBUM_GATE, ...extra } as RouteEnv, gates, asked };
}

const album = (word: string, address?: string, path = '/album/list') =>
  new Request('https://x.test' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(address ? { 'CF-Connecting-IP': address } : {}) },
    body: JSON.stringify({ word }),
  });

test('album paths are the album, and /album alone is a page', async () => {
  const { env } = albumEnv();
  expect(await (await route(req('/album'), env)).text()).toBe('asset');
  expect((await route(req('/album/list'), env)).status).toBe(405);
  expect((await route(req('/album/anything'), env)).status).toBe(405);
  expect(await (await route(album(WORD), env)).json()).toEqual({ photos: ['1.jpg'], group: null });
});

test('an env without an album answers 404 and the rest works', async () => {
  const { env } = fakeEnv();
  expect((await route(album(WORD), env)).status).toBe(404);
  expect(await (await route(req('/almond'), env)).text()).toBe('asset');
});

test('each address group has its own gate, and neither the word nor the address is sent to it', async () => {
  const spies = (['log', 'warn', 'error'] as const).map((method) => vi.spyOn(console, method).mockImplementation(() => {}));
  const { env, gates, asked } = albumEnv();
  for (let i = 0; i < 5; i++) expect((await route(album('wrong guess', `2001:db8:1:2::${i + 1}`), env)).status).toBe(403);
  expect((await route(album(WORD, '2001:db8:1:2:ffff::1'), env)).status).toBe(429);
  expect((await route(album(WORD, '2001:db8:1:3::1'), env)).status).toBe(200);
  expect((await route(album(WORD, '203.0.113.9'), env)).status).toBe(200);
  expect((await route(album(WORD), env)).status).toBe(200);
  expect([...gates.keys()]).toEqual(['2001:db8:1:2', '2001:db8:1:3', '203.0.113.9', '127.0.0.1'].map(addressGroup));
  for (const url of asked) expect(decodeURIComponent(url)).not.toMatch(/word|guess|2001|203\.0/);
  for (const spy of spies) {
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  }
});

test('a gate that is missing, fails or answers nonsense is 503', async () => {
  const gate = (fetch: () => Promise<Response>) => ({ idFromName: (name: string) => name, get: () => ({ fetch }) }) as unknown as DurableObjectNamespace;
  for (const ALBUM_GATE of [
    undefined,
    gate(() => Promise.reject(new Error('down'))),
    gate(async () => new Response('0', { status: 500 })),
    gate(async () => new Response('')),
    gate(async () => new Response('soon')),
    gate(async () => new Response('-1')),
  ]) {
    const { env } = albumEnv({ ALBUM_GATE });
    expect((await route(album(WORD), env)).status).toBe(503);
  }
});
