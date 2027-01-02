import { statSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MADE_PICTURES } from './walkMade';
import { TRIP_PICTURES, createWalkPhotos, type DecodedPhoto } from './walkPhotos';

const blobs = (n: number) => Array.from({ length: n }, (_, i) => new Blob([`made up ${i}`]));
const album = (photos: (Blob | null)[], group: Blob | null = null) => ({ photos: () => photos, group: () => group });
const tick = () => new Promise((done) => setTimeout(done, 0));
const noTrip = async () => null;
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
    const walls = createWalkPhotos({ album: album(photos), seed: 1, decode: d.decode, trip: noTrip });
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
    const walls = createWalkPhotos({ album: album(blobs(3)), seed: 1, decode: d.decode, trip: noTrip });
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
    const walls = createWalkPhotos({ album: album(blobs(3)), seed: 1, decode: d.decode, trip: noTrip });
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

  it('puts a picture of the trip where a photo is missing or broken', async () => {
    const d = decoder();
    const asked: unknown[] = [];
    const trip = async (name: number | 'group') => (asked.push(name), new Blob([`trip ${name}`]));
    const walls = createWalkPhotos({ album: album([null, new Blob(['x'])]), seed: 1, decode: d.decode, trip });
    walls.want([0, 1]);
    d.pending[0]!.fail();
    await tick();
    expect(asked).toEqual([0, 1]);
    d.pending.slice(1).forEach((p) => p.finish());
    await tick();
    for (const slot of [0, 1]) expect(walls.at(slot)!.aspect).toBeCloseTo(4 / 3);
  });

  it.each([null, album([])])('shows the pictures of the trip without an album (%o)', async (none) => {
    const d = decoder();
    const asked: unknown[] = [];
    const walls = createWalkPhotos({ album: none, seed: 5, decode: d.decode, trip: async (name) => (asked.push(name), new Blob(['t'])) });
    const slots = Array.from({ length: TRIP_PICTURES }, (_, i) => i);
    walls.want(slots);
    expect(walls.at(0)).toBeNull();
    await tick();
    expect(asked).toEqual(slots);
    d.pending.forEach((p) => p.finish());
    await tick();
    for (const slot of slots) expect(walls.at(slot)!.texture).not.toBeNull();
  });

  it('draws a picture where the trip’s cannot be had or read', async () => {
    const d = decoder();
    const walls = createWalkPhotos({ album: null, seed: 1, decode: d.decode, trip: async (name) => (name === 0 ? null : new Blob(['t'])) });
    walls.want([0, 1]);
    await tick();
    d.pending[0]!.fail();
    await tick();
    for (const slot of [0, 1]) expect(walls.at(slot)!.aspect).toBe(MADE_PICTURES[slot]!.aspect);
  });

  it('has a file for every picture of the trip, and one of the group', () => {
    for (const name of [...Array.from({ length: TRIP_PICTURES }, (_, i) => i + 1), 'group']) expect(statSync(new URL(`../../../public/pictures/trip/${name}.jpg`, import.meta.url)).size).toBeGreaterThan(10_000);
  });

  it('gives the album’s group photo as an address that can be freed', async () => {
    const d = decoder();
    const revoke = vi.fn();
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:made-up', revokeObjectURL: revoke });
    const walls = createWalkPhotos({ album: album([], new Blob(['g'])), seed: 1, decode: d.decode, trip: noTrip });
    const asked = walls.group();
    d.pending[0]!.finish();
    const group = await asked;
    expect(group.url).toBe('blob:made-up');
    group.free();
    expect(revoke).toHaveBeenCalledWith('blob:made-up');
  });

  it('gives the trip’s group picture without an album, or where its photo is broken', async () => {
    vi.stubGlobal('URL', { createObjectURL: (blob: Blob) => `blob:${blob.size}`, revokeObjectURL: () => {} });
    for (const own of [null, album([], new Blob(['g']))]) {
      const d = decoder();
      const asked = createWalkPhotos({ album: own, seed: 1, decode: d.decode, trip: async (name) => new Blob([`trip ${name}`]) }).group();
      await tick();
      if (own) {
        d.pending[0]!.fail();
        await tick();
      }
      d.pending.at(-1)!.finish();
      expect((await asked).url).toBe(`blob:${'trip group'.length}`);
    }
  });

  it.each(['dropped', 'disposed'])('reads nothing for a slot %s while its picture is fetched', async (how) => {
    const d = decoder();
    let arrive!: (blob: Blob) => void;
    const walls = createWalkPhotos({ album: null, seed: 1, decode: d.decode, trip: () => new Promise((done) => (arrive = done)) });
    walls.want([0]);
    if (how === 'dropped') walls.want([]);
    else walls.dispose();
    arrive(new Blob(['t']));
    await tick();
    expect(d.pending).toHaveLength(0);
  });

  it('asks for the trip by its file names, and shrinks and frees what it reads', async () => {
    const asked: string[] = [];
    const bitmap = { width: 2048, height: 1536, close: vi.fn() };
    const canvas = { width: 0, height: 0, getContext: () => ({ drawImage: () => {} }) };
    vi.stubGlobal('fetch', async (url: string) => (asked.push(url), { ok: true, blob: async () => new Blob(['t']) }));
    vi.stubGlobal('createImageBitmap', async () => bitmap);
    vi.stubGlobal('document', { createElement: () => canvas });
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:t', revokeObjectURL: () => {} });
    const walls = createWalkPhotos({ album: null, seed: 1 });
    walls.want([0]);
    await tick();
    expect(asked).toEqual(['/pictures/trip/1.jpg']);
    expect([canvas.width, canvas.height]).toEqual([1024, 768]);
    expect(bitmap.close).toHaveBeenCalled();
    walls.want([]);
    expect([canvas.width, canvas.height]).toEqual([0, 0]);
    await walls.group();
    expect(asked[1]).toBe('/pictures/trip/group.jpg');
  });
});
