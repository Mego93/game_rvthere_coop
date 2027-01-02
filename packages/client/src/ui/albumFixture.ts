import { ALBUM_LIST_PATH } from '@lodgy/shared';
import { vi } from 'vitest';
import { createAlbum } from '../net/album';

// A made-up word, a faked server and a picture made by code, for the tests of the album's field.
export const WORD = 'purple teapot nine';

export function albumFixture(remembered: string | null = null) {
  const stored = new Map<string, string>(remembered === null ? [] : [['lodgy.album', remembered]]);
  const server = { status: 200, retry: 0, down: false };
  const fetch = vi.fn(async (url: string, init: RequestInit) => {
    if (server.down) throw new Error('offline');
    if (server.status !== 200) return new Response('no', { status: server.status, headers: { 'Retry-After': String(server.retry) } });
    if (JSON.parse(init.body as string).word !== WORD) return new Response('no', { status: 403 });
    return url === ALBUM_LIST_PATH
      ? new Response(JSON.stringify({ photos: ['1.jpg'], group: null }))
      : new Response(new Blob([new Uint8Array([255, 216, 255])]), { headers: { 'Content-Type': 'image/jpeg' } });
  });
  const store = { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v), removeItem: (k: string) => void stored.delete(k) };
  return { album: createAlbum({ fetch, store }), fetch, stored, server };
}
