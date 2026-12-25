import { ALBUM_LIST_PATH, ALBUM_MAX_PHOTOS, ALBUM_NAME, ALBUM_PHOTO_PATH, type AlbumList } from '@lodgy/shared';

const WORD_KEY = 'lodgy.album';
const TIMEOUT = 20_000;

export type AlbumStatus = 'closed' | 'open' | 'wrong' | 'wait' | 'none' | 'offline';

export interface AlbumStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface AlbumOptions {
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  store: AlbumStore | null;
  timeout?: number;
  now?: () => number;
}

export interface Album {
  status(): AlbumStatus;
  waitSeconds(): number;
  // The result is that of this try; a refused new word leaves an open album open.
  check(word?: string): Promise<AlbumStatus>;
  load(): Promise<void>;
  photos(): readonly (Blob | null)[];
  group(): Blob | null;
  forget(): void;
}

type Refusal = { status: 'wrong' | 'none' | 'offline' } | { status: 'wait'; seconds: number };

function refusal(response: Response): Refusal {
  if (response.status === 403) return { status: 'wrong' };
  if (response.status === 429) {
    const seconds = Number(response.headers.get('Retry-After'));
    return { status: 'wait', seconds: Number.isFinite(seconds) && seconds > 0 ? seconds : 0 };
  }
  return { status: response.status >= 500 ? 'offline' : 'none' };
}

const isName = (value: unknown): value is string => typeof value === 'string' && ALBUM_NAME.test(value);

function parseList(text: string): AlbumList | null {
  try {
    const { photos, group } = JSON.parse(text) as { photos?: unknown; group?: unknown };
    if (!Array.isArray(photos) || !photos.every(isName) || !(group === null || isName(group))) return null;
    return { photos: photos.slice(0, ALBUM_MAX_PHOTOS), group };
  } catch {
    return null;
  }
}

export function createAlbum({ fetch: send, store, timeout = TIMEOUT, now = Date.now }: AlbumOptions): Album {
  let status: AlbumStatus = 'closed';
  let waitUntil = 0;
  // The word the server last accepted, and the word the list and photos belong to.
  let word: string | null = null;
  let listWord: string | null = null;
  let list: AlbumList | null = null;
  const blobs = new Map<string, Blob>();
  let ticket = 0;
  let pending: { word: string; result: Promise<AlbumStatus> } | null = null;
  // `word` is null while the load is still waiting for a check.
  let loading: { word: string | null; dropped: boolean; done: Promise<void> } | null = null;

  const stored = (): string | null => {
    try {
      return store?.getItem(WORD_KEY) ?? null;
    } catch {
      return null;
    }
  };
  const keep = (value: string): void => {
    try {
      store?.setItem(WORD_KEY, value);
    } catch {
      return;
    }
  };
  const erase = (): void => {
    try {
      store?.removeItem(WORD_KEY);
    } catch {
      return;
    }
  };

  const dropLoading = (): void => {
    if (loading) loading.dropped = true;
    loading = null;
  };

  async function request<T>(path: string, body: { word: string; name?: string }, read: (response: Response) => Promise<T>) {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), timeout);
    try {
      const response = await send(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        cache: 'no-store',
        credentials: 'omit',
        redirect: 'error',
        signal: abort.signal,
      });
      return await read(response);
    } catch {
      return { status: 'offline' } as const;
    } finally {
      clearTimeout(timer);
    }
  }

  function refused(tried: string, answer: Refusal): void {
    if (answer.status === 'wait') waitUntil = now() + answer.seconds * 1000;
    if (answer.status === 'wrong') {
      if (stored() === tried) erase();
      if (word === tried) word = null;
      else if (status === 'open') return;
    } else if (status === 'open' && word !== tried) return;
    status = answer.status;
  }

  async function ask(tried: string, mine: number): Promise<AlbumStatus> {
    const answer = await request(ALBUM_LIST_PATH, { word: tried }, async (response) => {
      if (response.status !== 200) return refusal(response);
      const found = parseList(await response.text());
      return found ? ({ status: 'open', list: found } as const) : ({ status: 'none' } as const);
    });
    if (mine !== ticket) return status;
    pending = null;
    if (answer.status !== 'open') {
      refused(tried, answer);
      return answer.status;
    }
    if (listWord !== tried) {
      blobs.clear();
      if (loading && loading.word !== null) dropLoading();
    }
    word = listWord = tried;
    list = answer.list;
    status = 'open';
    waitUntil = 0;
    keep(tried);
    return status;
  }

  function check(typed?: string): Promise<AlbumStatus> {
    const tried = typed?.trim() ? typed : (word ?? stored());
    if (!tried?.trim()) return Promise.resolve((status = 'closed'));
    if (pending?.word === tried) return pending.result;
    if (loading && loading.word !== null && loading.word !== tried) dropLoading();
    const result = ask(tried, ++ticket);
    pending = { word: tried, result };
    return result;
  }

  async function fetchMissing(job: { word: string | null; dropped: boolean }): Promise<void> {
    if (!list || listWord === null) return;
    const used = (job.word = listWord);
    let stopped = false;

    const one = async (name: string): Promise<void> => {
      const answer = await request(ALBUM_PHOTO_PATH, { word: used, name }, async (response) => {
        if (response.status !== 200) return refusal(response);
        const blob = response.headers.get('Content-Type') === 'image/jpeg' ? await response.blob() : null;
        return blob && blob.size > 0 ? ({ status: 'open', blob } as const) : ({ status: 'none' } as const);
      });
      if (job.dropped) return;
      if (answer.status === 'open') blobs.set(name, answer.blob);
      else if (answer.status === 'wrong' || answer.status === 'wait') {
        stopped = true;
        refused(used, answer);
      }
    };

    const { group, photos } = list;
    if (group !== null && !blobs.has(group)) await one(group);
    const queue = photos.filter((name) => !blobs.has(name));
    const worker = async (): Promise<void> => {
      while (!stopped && !job.dropped) {
        const name = queue.shift();
        if (name === undefined) return;
        await one(name);
      }
    };
    await Promise.all([worker(), worker(), worker()]);
  }

  function load(): Promise<void> {
    if (loading) return loading.done;
    const job = { word: null as string | null, dropped: false, done: Promise.resolve() };
    loading = job;
    job.done = (async () => {
      if (status !== 'open') {
        if (!pending) await check();
        while (pending) await pending.result;
      }
      if (!job.dropped && status === 'open') await fetchMissing(job);
      if (loading === job) loading = null;
    })();
    return job.done;
  }

  return {
    status: () => status,
    waitSeconds: () => Math.max(0, Math.ceil((waitUntil - now()) / 1000)),
    check,
    load,
    photos: () => list?.photos.map((name) => blobs.get(name) ?? null) ?? [],
    group: () => (list?.group ? (blobs.get(list.group) ?? null) : null),
    forget: () => {
      ticket++;
      pending = null;
      dropLoading();
      word = listWord = null;
      list = null;
      blobs.clear();
      status = 'closed';
      waitUntil = 0;
      erase();
    },
  };
}
