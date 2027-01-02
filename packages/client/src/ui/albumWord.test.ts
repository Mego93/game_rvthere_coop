import { describe, expect, it, vi } from 'vitest';
import { WORD, albumFixture } from './albumFixture';
import { albumLine, createAlbumWord } from './albumWord';

const make = (remembered: string | null = null) => {
  const fixture = albumFixture(remembered);
  return { ...fixture, word: createAlbumWord(fixture.album) };
};
const line = (word: ReturnType<typeof createAlbumWord>) => albumLine(word.view());

describe('the remembered word', () => {
  it('asks for nothing without one', async () => {
    const { word, fetch } = make();
    await word.first();
    await word.first();
    expect(fetch).not.toHaveBeenCalled();
    expect(line(word)).toBe('Your album is closed.');
  });

  it('is tried once, however often a field shows', async () => {
    const { word, fetch, server } = make(WORD);
    server.down = true;
    await Promise.all([word.first(), word.first()]);
    await word.first();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(line(word)).toBe('No connection. Try again.');
  });
});

describe('a typed word', () => {
  it('says that it is checking, then that the album is open', async () => {
    const { word, stored } = make();
    const seen: string[] = [];
    word.subscribe(() => seen.push(line(word)));
    await word.submit(WORD);
    expect(seen).toEqual(['Checking…', 'Your album is open.']);
    expect(word.view().open).toBe(true);
    expect(stored.get('lodgy.album')).toBe(WORD);
  });

  it('is wrong, and an open album stays open', async () => {
    const { word } = make();
    await word.submit('not it');
    expect(line(word)).toBe('That word is wrong.');
    await word.submit(WORD);
    await word.submit('not it');
    expect(line(word)).toBe('That word is wrong. Your album is still open.');
    expect(word.view().open).toBe(true);
  });

  it('is not sent when blank', async () => {
    const { word, fetch } = make();
    await word.submit('   ');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('names the minutes left, and that there is no album here', async () => {
    const { word, server } = make();
    server.status = 429;
    server.retry = 541;
    await word.submit(WORD);
    expect(line(word)).toBe('Too many tries. Wait 10 min.');
    expect(word.view().minutes).toBe(10);
    server.status = 404;
    await word.submit(WORD);
    expect(line(word)).toBe('There is no album on this server.');
  });

  it('is forgotten', async () => {
    const { word, stored } = make();
    await word.submit(WORD);
    word.forget();
    expect(stored.size).toBe(0);
    expect(line(word)).toBe('Your album is closed.');
  });

  it('is in no log, no address, no shown text and nowhere kept but under its key', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((name) => vi.spyOn(console, name));
    const { word, fetch, stored, server } = make();
    const shown: string[] = [];
    word.subscribe(() => shown.push(line(word)));
    await word.submit(WORD);
    server.down = true;
    await word.submit(WORD);
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    for (const [url, init] of fetch.mock.calls) {
      expect(url).not.toContain('teapot');
      expect(JSON.stringify(init.headers)).not.toContain('teapot');
    }
    expect(shown.join()).not.toContain('teapot');
    expect([...stored.keys()]).toEqual(['lodgy.album']);
    spies.forEach((spy) => spy.mockRestore());
  });
});
