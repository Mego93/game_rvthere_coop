import { afterEach, describe, expect, it, vi } from 'vitest';
import { MADE_PICTURES } from './walkMade';
import { createWalkPhotos, type DecodedPhoto } from './walkPhotos';

const blobs = (n: number) => Array.from({ length: n }, (_, i) => new Blob([`made up ${i}`]));
const album = (photos: (Blob | null)[], group: Blob | null = null) => ({ photos: () => photos, group: () => group });
const tick = () => new Promise((done) => setTimeout(done, 0));
function decoder() {
  const closed: number[] = [];
  const pending: { blob: Blob; finish(): void; fail(): void }[] = [];
  const decode = (blob: Blob) =>
    new Promise<DecodedPhoto>((done, broken) => {
      const n = pending.length;
      pending.push({ blob, finish: () => done({ image: {} as TexImageSource, width: 800, height: 600, close: () => closed.push(n) }), fail: () => broken(new Error('broken')) });
    });
  return { closed, pending, decode };
}

afterEach(() => vi.unstubAllGlobals());

describe('createWalkPhotos', () => {
  it('shows each photo once in order, and nothing while it decodes', async () => {
    const d = decoder();
    const photos = blobs(3);
    const walls = createWalkPhotos({ album: album(photos), seed: 1, decode: d.decode });
    walls.want([0, 1, 2]);
    expect(walls.at(0)).toBeNull();
    expect(d.pending.map((p) => p.blob)).toEqual(photos);
    d.pending.forEach((p) => p.finish());
    await tick();
    expect(walls.at(0)!.aspect).toBeCloseTo(4 / 3);
    expect(walls.at(0)!.texture).not.toBeNull();
    expect(walls.at(9)).toBeNull();
  });

  it('frees what goes out of view, texture and source', async () => {
    const d = decoder();
    const walls = createWalkPhotos({ album: album(blobs(3)), seed: 1, decode: d.decode });
    walls.want([0, 1]);
    d.pending.forEach((p) => p.finish());
    await tick();
    const disposed = vi.fn();
    walls.at(0)!.texture!.addEventListener('dispose', disposed);
    walls.want([1, 2]);
    expect(disposed).toHaveBeenCalledOnce();
    expect(d.closed).toEqual([0]);
    expect(walls.at(0)).toBeNull();
    expect(walls.at(1)).not.toBeNull();
  });

  it('frees a decode that ends after its slot is gone, or after dispose', async () => {
    const d = decoder();
    const walls = createWalkPhotos({ album: album(blobs(3)), seed: 1, decode: d.decode });
    walls.want([0]);
    walls.want([1]);
    d.pending[0]!.finish();
    await tick();
    expect(d.closed).toEqual([0]);
    walls.dispose();
    d.pending[1]!.finish();
    await tick();
    expect(d.closed).toEqual([0, 1]);
    walls.want([2]);
    expect(d.pending).toHaveLength(2);
  });

  it('puts a made picture where a photo is missing or broken', async () => {
    const d = decoder();
    const walls = createWalkPhotos({ album: album([null, new Blob(['x'])]), seed: 1, decode: d.decode });
    walls.want([0, 1]);
    expect(walls.at(0)!.aspect).toBe(MADE_PICTURES[0]!.aspect);
    d.pending[0]!.fail();
    await tick();
    expect(walls.at(1)!.aspect).toBe(MADE_PICTURES[1]!.aspect);
  });

  it.each([null, album([])])('shows the game’s pictures without an album (%o)', (none) => {
    const walls = createWalkPhotos({ album: none, seed: 5 });
    const slots = MADE_PICTURES.map((_, i) => i);
    walls.want(slots);
    expect(slots.map((i) => walls.at(i)!.aspect)).toEqual(MADE_PICTURES.map((p) => p.aspect));
  });

  it('gives the album’s group photo as an address that can be freed', async () => {
    const d = decoder();
    const revoke = vi.fn();
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:made-up', revokeObjectURL: revoke });
    const walls = createWalkPhotos({ album: album([], new Blob(['g'])), seed: 1, decode: d.decode });
    const asked = walls.group();
    d.pending[0]!.finish();
    const group = await asked;
    expect(group.url).toBe('blob:made-up');
    group.free();
    expect(revoke).toHaveBeenCalledWith('blob:made-up');
  });
});

describe('without a group photo', () => {
  it('shows the game’s picture of the six, also when the album’s cannot be read', async () => {
    const none = createWalkPhotos({ album: album([]), seed: 1 });
    expect((await none.group()).url).toBe('/pictures/trip/group.jpg');
    const broken = createWalkPhotos({ album: album([], new Blob(['x'])), seed: 1, decode: () => Promise.reject(new Error('broken')) });
    expect((await broken.group()).url).toBe('/pictures/trip/group.jpg');
    const alone = createWalkPhotos({ album: null, seed: 1 });
    expect((await alone.group()).url).toBe('/pictures/trip/group.jpg');
  });
});
