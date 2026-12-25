export const ALBUM_LIST_PATH = '/album/list';
export const ALBUM_PHOTO_PATH = '/album/photo';
export const ALBUM_MAX_PHOTOS = 40;
export const ALBUM_MAX_WORD = 200;
export const ALBUM_GROUP = 'group.jpg';
// The only names stored or served.
export const ALBUM_NAME = /^[a-z0-9][a-z0-9_-]{0,79}\.jpg$/;

export interface AlbumList {
  photos: string[];
  group: string | null;
}

// 2.jpg comes before 10.jpg, as in a folder window.
export const compareAlbumNames = (a: string, b: string): number =>
  a.localeCompare(b, 'en', { numeric: true }) || (a < b ? -1 : a > b ? 1 : 0);
