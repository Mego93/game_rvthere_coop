import {
  ALBUM_GROUP,
  ALBUM_LIST_PATH,
  ALBUM_MAX_PHOTOS,
  ALBUM_MAX_WORD,
  ALBUM_NAME,
  ALBUM_PHOTO_PATH,
  compareAlbumNames,
  type AlbumList,
} from '@lodgy/shared';

const MAX_BODY = 2048; // bytes

// The part of an R2 bucket the album uses.
export interface AlbumBucket {
  list(options?: { cursor?: string }): Promise<{ objects: { key: string }[]; truncated: boolean; cursor?: string }>;
  get(key: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer> } | null>;
}

export interface AlbumDeps {
  word: string | undefined;
  bucket: AlbumBucket | undefined;
  // Counts a try and returns the seconds to wait, 0 when it was accepted.
  attempt: (right: boolean) => Promise<number>;
}

const HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

const answer = (body: BodyInit, status: number, type: string, headers?: Record<string, string>) =>
  new Response(body, { status, headers: { ...HEADERS, 'Content-Type': type, ...headers } });

// A refusal's body is fixed, so that it says nothing about the album.
const refuse = (body: string, status: number, headers?: Record<string, string>) => answer(`${body}\n`, status, 'text/plain; charset=utf-8', headers);

const notFound = () => refuse('Not found', 404);
const badRequest = () => refuse('Bad request', 400);

async function readBody(request: Request): Promise<{ word: string; name?: unknown } | null> {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const bytes = new Uint8Array(MAX_BODY);
  let length = 0;
  try {
    for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
      const value = chunk.value as Uint8Array;
      if (length + value.length > MAX_BODY) {
        await reader.cancel();
        return null;
      }
      bytes.set(value, length);
      length += value.length;
    }
    const data = JSON.parse(new TextDecoder().decode(bytes.subarray(0, length))) as { word?: unknown; name?: unknown } | null;
    const word = data?.word;
    if (typeof word !== 'string' || word.length > ALBUM_MAX_WORD || word.trim() === '') return null;
    return { word, name: data!.name };
  } catch {
    return null;
  }
}

// Phones change capitals, the encoding of accents, spaces, apostrophes and dashes.
const plain = (word: string) =>
  word
    .normalize('NFC')
    .toLowerCase()
    .normalize('NFC')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();

const digest = async (word: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(plain(word))));

async function sameWord(given: string, word: string): Promise<boolean> {
  const [a, b] = await Promise.all([digest(given), digest(word)]);
  let different = 0;
  for (let i = 0; i < a.length; i++) different |= a[i]! ^ b[i]!;
  return different === 0;
}

async function list(bucket: AlbumBucket): Promise<AlbumList> {
  const names: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await bucket.list({ cursor });
    for (const { key } of page.objects) if (ALBUM_NAME.test(key)) names.push(key);
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor !== undefined);
  return {
    photos: names.filter((name) => name !== ALBUM_GROUP).sort(compareAlbumNames).slice(0, ALBUM_MAX_PHOTOS),
    group: names.includes(ALBUM_GROUP) ? ALBUM_GROUP : null,
  };
}

export async function albumResponse(request: Request, { word, bucket, attempt }: AlbumDeps): Promise<Response> {
  if (!bucket || !word?.trim()) return notFound();
  if (request.method !== 'POST') return refuse('Method not allowed', 405, { Allow: 'POST' });
  // A JSON type needs a preflight, so another website cannot use up a visitor's tries.
  if (request.headers.get('Content-Type')?.split(';')[0]!.trim().toLowerCase() !== 'application/json') return refuse('Unsupported type', 415);
  const body = await readBody(request);
  if (!body) return badRequest();

  try {
    const right = await sameWord(body.word, word);
    const wait = await attempt(right);
    if (wait > 0) return refuse('Too many tries', 429, { 'Retry-After': String(wait) });
    if (!right) return refuse('Forbidden', 403);

    const path = new URL(request.url).pathname;
    if (path === ALBUM_LIST_PATH) return answer(JSON.stringify(await list(bucket)), 200, 'application/json');
    if (path !== ALBUM_PHOTO_PATH) return notFound();
    if (typeof body.name !== 'string' || !ALBUM_NAME.test(body.name)) return badRequest();
    const photo = await bucket.get(body.name);
    return photo ? answer(await photo.arrayBuffer(), 200, 'image/jpeg') : notFound();
  } catch {
    // Only a fixed line: an error could carry the request.
    console.error('album: the storage or the count of tries failed');
    return refuse('Unavailable', 503);
  }
}
