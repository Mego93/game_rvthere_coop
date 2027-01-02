import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { photoAt } from '@lodgy/shared';
import { createStreetPictures } from './streetPictures';

const SEED = 7;
const blob = (name: string) => new Blob([name], { type: 'image/jpeg' });
const settle = () => new Promise((done) => setTimeout(done, 0));

function fakes(broken: (source: Blob | string) => boolean = () => false) {
  const asked: (Blob | string)[] = [];
  const closed: (Blob | string)[] = [];
  const decode = async (source: Blob | string) => {
    asked.push(source);
    if (broken(source)) throw new Error('unreadable');
    return { image: { source } as unknown as CanvasImageSource, width: 400, height: 300, close: () => void closed.push(source) };
  };
  return { asked, closed, decode };
}

type Shown = { texture: THREE.Texture; aspect: number };
const sourceOf = (shown: Shown) => (shown.texture.image as { source: Blob | string }).source;

function watch(texture: THREE.Texture) {
  const seen = { disposed: 0 };
  texture.addEventListener('dispose', () => void seen.disposed++);
  return seen;
}

const album = (photos: (Blob | null)[], group: Blob | null = null) => ({ photos: () => photos, group: () => group });

describe('the pictures of the street (rules 8 and 10)', () => {
  it('shows the made-up pictures in their order when there is no album', async () => {
    for (const source of [null, album([])]) {
      const f = fakes();
      const pictures = createStreetPictures({ album: source, seed: SEED, decode: f.decode });
      const shown: Shown[] = [];
      pictures.want(2, (p) => shown.push(p));
      await settle();
      expect(f.asked).toEqual([`/pictures/trip/${photoAt(2, 8, SEED) + 1}.jpg`]);
      expect(shown[0]!.aspect).toBeCloseTo(4 / 3);
      expect(shown[0]!.texture.colorSpace).toBe(THREE.SRGBColorSpace);
      expect(shown[0]!.texture.anisotropy).toBe(4);
      expect(shown[0]!.texture.generateMipmaps).toBe(true);
    }
  });

  it('shares a texture between holders and frees it with its bitmap when the last lets go', async () => {
    const photos = [blob('a'), blob('b'), blob('c')];
    const f = fakes();
    const pictures = createStreetPictures({ album: album(photos), seed: SEED, decode: f.decode });
    const n = [1, 2, 3, 4, 5, 6].find((m) => photoAt(m, 3, SEED) === photoAt(0, 3, SEED))!;
    const shown: Shown[] = [];
    const first = pictures.want(0, (p) => shown.push(p));
    const second = pictures.want(n, (p) => shown.push(p));
    await settle();
    expect(f.asked).toEqual([photos[photoAt(0, 3, SEED)]]);
    expect(shown[1]!.texture).toBe(shown[0]!.texture);
    const seen = watch(shown[0]!.texture);
    first();
    first();
    expect([seen.disposed, f.closed.length]).toEqual([0, 0]);
    second();
    expect([seen.disposed, f.closed.length]).toEqual([1, 1]);
    pictures.want(0, () => {});
    await settle();
    expect(f.asked).toHaveLength(2);
  });

  it('never calls back after a release, and closes what arrives late', async () => {
    const f = fakes();
    const pictures = createStreetPictures({ album: null, seed: SEED, decode: f.decode });
    const show = vi.fn();
    pictures.want(0, show)();
    await settle();
    expect(show).not.toHaveBeenCalled();
    expect(f.closed).toHaveLength(1);
  });

  it('reads the album anew at every ask', async () => {
    const photos: (Blob | null)[] = [];
    const f = fakes();
    const pictures = createStreetPictures({ album: album(photos), seed: SEED, decode: f.decode });
    pictures.want(0, () => {});
    photos.push(blob('late'));
    pictures.want(1, () => {});
    await settle();
    expect(f.asked).toEqual([`/pictures/trip/${photoAt(0, 8, SEED) + 1}.jpg`, photos[0]]);
  });

  it('puts a made-up picture where a photo is missing or cannot be read', async () => {
    for (const photo of [null, blob('bad')]) {
      const f = fakes((source) => source instanceof Blob);
      const pictures = createStreetPictures({ album: album([photo]), seed: SEED, decode: f.decode });
      const shown: Shown[] = [];
      pictures.want(10, (p) => shown.push(p));
      await settle();
      expect(sourceOf(shown[0]!)).toBe('/pictures/trip/3.jpg');
    }
  });

  it('hangs a plain gradient when nothing at all can be read', async () => {
    const f = fakes(() => true);
    const pictures = createStreetPictures({ album: album([blob('bad')]), seed: SEED, decode: f.decode });
    const shown: Shown[] = [];
    const release = pictures.want(0, (p) => shown.push(p));
    await settle();
    expect(shown[0]!.texture).toBeInstanceOf(THREE.DataTexture);
    expect(shown[0]!.aspect).toBeGreaterThan(0);
    const seen = watch(shown[0]!.texture);
    release();
    expect(seen.disposed).toBe(1);
  });

  it('gives the group photo of the album, else the made-up one, and something even then', async () => {
    const group = blob('group');
    const f = fakes();
    const own = createStreetPictures({ album: album([], group), seed: SEED, decode: f.decode });
    expect(((await own.group()).image as unknown as { source: unknown }).source).toBe(group);
    const bad = fakes((source) => source instanceof Blob);
    const fallen = createStreetPictures({ album: album([], group), seed: SEED, decode: bad.decode });
    await fallen.group();
    expect(bad.asked).toEqual([group, '/pictures/trip/group.jpg']);
    const none = createStreetPictures({ album: null, seed: SEED, decode: fakes(() => true).decode });
    expect((await none.group()).width).toBeGreaterThan(0);
  });

  it('frees everything at once when disposed, and asks for nothing after', async () => {
    const f = fakes();
    const pictures = createStreetPictures({ album: null, seed: SEED, decode: f.decode });
    const shown: Shown[] = [];
    const release = pictures.want(0, (p) => shown.push(p));
    pictures.want(1, (p) => shown.push(p));
    await settle();
    const seen = shown.map((p) => watch(p.texture));
    pictures.dispose();
    release();
    expect(seen.map((s) => s.disposed)).toEqual([1, 1]);
    expect(f.closed).toHaveLength(2);
    pictures.want(2, () => {});
    expect(f.asked).toHaveLength(2);
  });

  it('frees the group photo when disposed, also one that arrives after', async () => {
    const f = fakes();
    const pictures = createStreetPictures({ album: album([], blob('group')), seed: SEED, decode: f.decode });
    await pictures.group();
    expect(f.closed).toHaveLength(0);
    const late = pictures.group();
    pictures.dispose();
    await late;
    expect(f.closed).toHaveLength(2);
  });
});

describe('the default decoder', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('draws a large album photo onto a canvas of 1024 px at most, without any address, and drops the bitmap', async () => {
    const bitmap = { width: 3000, height: 2000, close: vi.fn() };
    const drawn: unknown[][] = [];
    const canvas = { width: 0, height: 0, getContext: () => ({ drawImage: (...args: unknown[]) => void drawn.push(args) }) };
    vi.stubGlobal('createImageBitmap', async () => bitmap);
    vi.stubGlobal('document', { createElement: () => canvas });
    const url = vi.spyOn(URL, 'createObjectURL');
    const pictures = createStreetPictures({ album: album([], blob('big')), seed: SEED });
    const picture = await pictures.group();
    expect([picture.width, picture.height]).toEqual([1024, 683]);
    expect(picture.image).toBe(canvas);
    expect(drawn).toEqual([[bitmap, 0, 0, 1024, 683]]);
    expect(bitmap.close).toHaveBeenCalled();
    expect(url).not.toHaveBeenCalled();
    picture.close();
    expect([canvas.width, canvas.height]).toEqual([0, 0]);
  });

  it('reads a made-up picture through an image element', async () => {
    class FakeImage {
      src = '';
      naturalWidth = 640;
      naturalHeight = 480;
      decode = async () => {};
    }
    vi.stubGlobal('Image', FakeImage);
    const picture = await createStreetPictures({ album: null, seed: SEED }).group();
    expect((picture.image as unknown as FakeImage).src).toBe('/pictures/trip/group.jpg');
    expect([picture.width, picture.height]).toEqual([640, 480]);
  });
});
