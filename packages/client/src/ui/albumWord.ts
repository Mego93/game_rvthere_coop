import type { Album, AlbumStatus } from '../net/album';

// What the fields for the secret word show and do, whichever of them is on screen.

export interface AlbumWordView {
  state: AlbumStatus | 'checking';
  open: boolean;
  minutes: number;
}

export interface AlbumWord {
  view(): AlbumWordView;
  // The remembered word, tried once a page.
  first(): Promise<void>;
  submit(word: string): Promise<void>;
  forget(): void;
  subscribe(listener: () => void): void;
}

export function createAlbumWord(album: Album): AlbumWord {
  const listeners = new Set<() => void>();
  const tell = () => listeners.forEach((listener) => listener());
  let checking = 0;
  // The last try, where it says more than the album does.
  let note: AlbumStatus | null = null;
  let tried: Promise<void> | null = null;

  const attempt = async (word?: string) => {
    checking += 1;
    tell();
    const result = await album.check(word);
    checking -= 1;
    note = result === album.status() ? null : result;
    tell();
  };

  return {
    view() {
      let state: AlbumWordView['state'] = checking > 0 ? 'checking' : (note ?? album.status());
      if (state === 'wait' && album.waitSeconds() === 0) state = album.status() === 'open' ? 'open' : 'closed';
      return { state, open: album.status() === 'open', minutes: Math.ceil(album.waitSeconds() / 60) };
    },
    first: () => (tried ??= attempt()),
    async submit(word) {
      if (!word.trim()) return;
      tried ??= Promise.resolve();
      await attempt(word);
    },
    forget() {
      album.forget();
      note = null;
      tell();
    },
    subscribe: (listener) => void listeners.add(listener),
  };
}

export function albumLine({ state, open, minutes }: AlbumWordView): string {
  switch (state) {
    case 'checking':
      return 'Checking…';
    case 'open':
      return 'Your album is open.';
    case 'wrong':
      return open ? 'That word is wrong. Your album is still open.' : 'That word is wrong.';
    case 'wait':
      return `Too many tries. Wait ${minutes} min.`;
    case 'none':
      return 'There is no album on this server.';
    case 'offline':
      return 'No connection. Try again.';
    default:
      return 'Your album is closed.';
  }
}
