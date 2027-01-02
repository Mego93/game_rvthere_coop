import * as THREE from 'three';
import type { Album } from '../../net/album';
import { canvasTexture } from '../signTexture';
import { drawGroup, MADE_PICTURES } from './walkMade';
import { pictureAt } from './shared';

// The pictures on the walls: the album's, or where one is missing a made-up one of the trip, taken inside the game; a drawn one if that cannot be had either. None is kept longer than its stretch is near, and none is stored.

export interface WalkPicture {
  texture: THREE.Texture | null;
  aspect: number; // width over height
}

export interface WalkPhotos {
  // The slots near the camera: theirs are made, all others are freed.
  want(slots: readonly number[]): void;
  // Null while a photo is being decoded, and for a slot not wanted.
  at(slot: number): WalkPicture | null;
  // The group photo for the whole screen, as an address for an <img>; free() when it goes away.
  group(): Promise<{ url: string; free(): void }>;
  dispose(): void;
}

export interface DecodedPhoto {
  image: TexImageSource;
  width: number;
  height: number;
  close?(): void;
}

export interface WalkPhotosOptions {
  album: Pick<Album, 'photos' | 'group'> | null;
  seed: number;
  most?: number; // the longest side of a texture, in pixels
  decode?: (blob: Blob, most: number) => Promise<DecodedPhoto>;
  trip?: (name: number | 'group') => Promise<Blob | null>;
}

export const TRIP_PICTURES = 8;
const MADE_SIDE = 768;
const GROUP_SIDE = 1600;

async function decodePhoto(blob: Blob, most: number): Promise<DecodedPhoto> {
  const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  try {
    const scale = Math.min(1, most / Math.max(bitmap.width, bitmap.height));
    // A canvas, not the bitmap: WebGL ignores flipY on a bitmap.
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return {
      image: canvas,
      width: canvas.width,
      height: canvas.height,
      close: () => {
        canvas.width = canvas.height = 0;
      },
    };
  } finally {
    bitmap.close();
  }
}

async function fetchTrip(name: number | 'group'): Promise<Blob | null> {
  const answer = await fetch(`/pictures/trip/${name === 'group' ? name : name + 1}.jpg`);
  return answer.ok ? answer.blob() : null;
}

interface Entry {
  picture: WalkPicture | null;
  close?: () => void;
}

export function createWalkPhotos({ album, seed, most = 1024, decode = decodePhoto, trip = fetchTrip }: WalkPhotosOptions): WalkPhotos {
  const held = new Map<number, Entry>();
  let gone = false;

  const made = (index: number): WalkPicture => {
    const { aspect, draw } = MADE_PICTURES[index % MADE_PICTURES.length]!;
    const side = Math.min(most, MADE_SIDE);
    const width = Math.round(aspect >= 1 ? side : side * aspect);
    const height = Math.round(aspect >= 1 ? side / aspect : side);
    return { texture: canvasTexture(width, height, draw), aspect };
  };

  // The first of these that can be had and read.
  const firstOf = async (sources: readonly (() => Promise<Blob | null> | Blob | null)[], wanted: () => boolean): Promise<{ blob: Blob; photo: DecodedPhoto } | null> => {
    for (const source of sources) {
      try {
        const had = source();
        const blob = had instanceof Promise ? await had : had;
        if (!wanted()) return null;
        if (blob) return { blob, photo: await decode(blob, most) };
      } catch {
        // The next one takes its place, while it is still wanted.
        if (!wanted()) return null;
      }
    }
    return null;
  };

  const hang = (slot: number): void => {
    const entry: Entry = { picture: null };
    held.set(slot, entry);
    const photos = album?.photos() ?? [];
    const index = Math.max(0, pictureAt(slot, photos.length || TRIP_PICTURES, seed));
    const wanted = () => !gone && held.get(slot) === entry;
    void firstOf([() => photos[index] ?? null, () => trip(index % TRIP_PICTURES)], wanted).then((found) => {
      if (!wanted()) return found?.photo.close?.();
      if (!found) {
        entry.picture = made(index);
        return;
      }
      const { photo } = found;
      const texture = new THREE.Texture(photo.image as HTMLCanvasElement);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      texture.needsUpdate = true;
      entry.picture = { texture, aspect: photo.width / photo.height };
      entry.close = photo.close?.bind(photo);
    });
  };

  const free = (entry: Entry) => {
    entry.picture?.texture?.dispose();
    entry.close?.();
    entry.picture = null;
  };

  const address = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    return { url, free: () => URL.revokeObjectURL(url) };
  };

  return {
    want(slots) {
      if (gone) return;
      const wanted = new Set(slots);
      for (const [slot, entry] of held) {
        if (wanted.has(slot)) continue;
        held.delete(slot);
        free(entry);
      }
      for (const slot of wanted) if (!held.has(slot)) hang(slot);
    },
    at: (slot) => held.get(slot)?.picture ?? null,
    async group() {
      const found = await firstOf([() => album?.group() ?? null, () => trip('group')], () => true);
      if (found) {
        found.photo.close?.();
        return address(found.blob);
      }
      const nothing = { url: '', free: () => {} };
      if (typeof document === 'undefined') return nothing;
      const canvas = document.createElement('canvas');
      canvas.width = GROUP_SIDE;
      canvas.height = (GROUP_SIDE * 3) / 4;
      const context = canvas.getContext('2d');
      if (!context) return nothing;
      drawGroup(context, canvas.width, canvas.height);
      const drawn = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.92));
      canvas.width = canvas.height = 0;
      return drawn ? address(drawn) : nothing;
    },
    dispose() {
      gone = true;
      for (const entry of held.values()) free(entry);
      held.clear();
    },
  };
}
