import { expect, test } from 'vitest';
import { ALBUM_GROUP, ALBUM_NAME, compareAlbumNames } from './album';

test('only plain lower-case jpg names are album names', () => {
  for (const name of [ALBUM_GROUP, '1.jpg', 'by-the-pool_2.jpg']) expect(ALBUM_NAME.test(name), name).toBe(true);
  for (const name of ['', '.jpg', 'A.jpg', 'a.png', 'a/b.jpg', '../a.jpg', 'a.jpg\n', '-a.jpg', 'a b.jpg', `${'a'.repeat(81)}.jpg`]) {
    expect(ALBUM_NAME.test(name), JSON.stringify(name)).toBe(false);
  }
});

test('names sort as people number them', () => {
  expect(['10.jpg', 'b.jpg', '2.jpg', 'a-10.jpg', 'a-9.jpg', '1.jpg'].sort(compareAlbumNames)).toEqual(['1.jpg', '2.jpg', '10.jpg', 'a-9.jpg', 'a-10.jpg', 'b.jpg']);
});

test('two names that number alike still have a fixed order', () => {
  expect(['1.jpg', '01.jpg'].sort(compareAlbumNames)).toEqual(['01.jpg', '1.jpg']);
  expect(['01.jpg', '1.jpg'].sort(compareAlbumNames)).toEqual(['01.jpg', '1.jpg']);
});
