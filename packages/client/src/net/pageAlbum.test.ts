import { describe, expect, it, vi } from 'vitest';
import type { Album, AlbumStatus } from './album';
import { createPageAlbum } from './pageAlbum';

const fake = () => {
  let answer: AlbumStatus = 'open';
  const album = {
    status: () => answer, waitSeconds: () => 0, check: vi.fn(async () => answer), load: vi.fn(async () => {}), photos: () => [], group: () => null, forget: vi.fn(),
  } satisfies Album;
  return { album, answer: (next: AlbumStatus) => (answer = next) };
};

describe('the page album', () => {
  it('does not load before anybody asked for the pictures', async () => {
    const { album } = fake();
    await createPageAlbum(album).check('made-up words');
    expect(album.load).not.toHaveBeenCalled();
  });

  it('loads again when a word opens the album after the ending asked', async () => {
    const { album, answer } = fake();
    const page = createPageAlbum(album);
    answer('closed');
    await page.load();
    await page.check('wrong words');
    expect(album.load).toHaveBeenCalledTimes(1);
    answer('open');
    await page.check('made-up words');
    expect(album.load).toHaveBeenCalledTimes(2);
  });

  it('passes everything else on', () => {
    const { album } = fake();
    const page = createPageAlbum(album);
    page.forget();
    expect(album.forget).toHaveBeenCalled();
    expect(page.status()).toBe('open');
  });
});
