import type { Album } from './album';

// The page's one album: a word that opens it after the ending has asked for the pictures loads them then.
export function createPageAlbum(album: Album): Album {
  let wanted = false;
  return {
    ...album,
    async check(word) {
      const result = await album.check(word);
      if (wanted && result === 'open') void album.load();
      return result;
    },
    load() {
      wanted = true;
      return album.load();
    },
  };
}
