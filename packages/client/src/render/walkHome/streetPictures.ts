import * as THREE from 'three';
import type { Album } from '../../net/album';
import { photoAt } from '@lodgy/shared';

export interface StreetPicture {
  image: CanvasImageSource | null;
  aspect: number;
}

interface Decoded {
  image: CanvasImageSource;
  width: number;
  height: number;
  close(): void;
}

type Show = (picture: { texture: THREE.Texture; aspect: number }) => void;

const MADE_UP = 8;
const LONGEST = 1024;
const madeUp = (n: number) => `/pictures/trip/${n + 1}.jpg`;
const GROUP_URL = '/pictures/trip/group.jpg';

// ImageBitmap ignores flipY, so only canvases and images leave here, which plain plane UVs show upright.
async function decodePicture(source: Blob | string): Promise<Decoded> {
  if (typeof source === 'string') {
    const image = new Image();
    image.src = source;
    await image.decode();
    return { image, width: image.naturalWidth, height: image.naturalHeight, close: () => {} };
  }
  const bitmap = await createImageBitmap(source);
  try {
    const scale = Math.min(1, LONGEST / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    const width = (canvas.width = Math.round(bitmap.width * scale));
    const height = (canvas.height = Math.round(bitmap.height * scale));
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, width, height);
    const close = () => {
      canvas.width = canvas.height = 0;
    };
    return { image: canvas, width, height, close };
  } finally {
    bitmap.close();
  }
}

const [TOP, BOTTOM] = [[90, 116, 150], [232, 178, 140]] as const;

function gradientTexture(): THREE.DataTexture {
  const rows = 16;
  const data = new Uint8Array(rows * 4);
  for (let row = 0; row < rows; row++) {
    const t = row / (rows - 1);
    data.set([...BOTTOM.map((low, i) => Math.round(low + (TOP[i]! - low) * t)), 255], row * 4);
  }
  const texture = new THREE.DataTexture(data, 1, rows);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function gradientPicture(): Decoded {
  const [width, height] = [640, 480];
  const canvas = typeof document === 'undefined' ? null : document.createElement('canvas');
  const context = canvas?.getContext('2d');
  if (canvas && context) {
    canvas.width = width;
    canvas.height = height;
    const fill = context.createLinearGradient(0, 0, 0, height);
    fill.addColorStop(0, `rgb(${TOP.join()})`);
    fill.addColorStop(1, `rgb(${BOTTOM.join()})`);
    context.fillStyle = fill;
    context.fillRect(0, 0, width, height);
  }
  return { image: canvas ?? ({} as CanvasImageSource), width, height, close: () => {} };
}

interface Entry {
  holders: number;
  ready: Promise<{ texture: THREE.Texture; aspect: number }>;
  free: (() => void) | null;
}

export function createStreetPictures(options: {
  album: Pick<Album, 'photos' | 'group'> | null;
  seed: number;
  decode?: (source: Blob | string) => Promise<Decoded>;
}): { want(n: number, show: Show): () => void; group(): Promise<Decoded>; dispose(): void } {
  const { album, seed, decode = decodePicture } = options;
  const entries = new Map<Blob | string, Entry>();
  const groups: Decoded[] = [];
  let disposed = false;

  const attempt = async (sources: (Blob | string)[]): Promise<Decoded | null> => {
    for (const source of sources) {
      try {
        return await decode(source);
      } catch {
        continue;
      }
    }
    return null;
  };

  function hang(sources: (Blob | string)[]): Entry {
    const key = sources[0]!;
    const held = entries.get(key);
    if (held) return held;
    const entry: Entry = { holders: 0, free: null, ready: undefined as never };
    entry.ready = attempt(sources).then((decoded) => {
      const texture = decoded ? new THREE.Texture(decoded.image as HTMLImageElement) : gradientTexture();
      if (decoded) {
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = 4;
        texture.needsUpdate = true;
      }
      entry.free = () => {
        texture.dispose();
        decoded?.close();
      };
      if (!entry.holders) entry.free();
      return { texture, aspect: decoded ? decoded.width / decoded.height : 4 / 3 };
    });
    entries.set(key, entry);
    return entry;
  }

  return {
    want(n, show) {
      if (disposed) return () => {};
      const photos = album?.photos() ?? [];
      const index = photoAt(n, photos.length || MADE_UP, seed);
      const photo = photos[index];
      const spare = madeUp(((n % MADE_UP) + MADE_UP) % MADE_UP);
      const sources = !photos.length ? [madeUp(index)] : photo ? [photo, spare] : [spare];
      const entry = hang(sources);
      entry.holders++;
      let released = false;
      void entry.ready.then((picture) => {
        if (!released && !disposed) show(picture);
      });
      return () => {
        if (released || disposed) return;
        released = true;
        if (--entry.holders) return;
        entries.delete(sources[0]!);
        entry.free?.();
      };
    },
    async group() {
      const own = album?.group() ?? null;
      const picture = (await attempt(own ? [own, GROUP_URL] : [GROUP_URL])) ?? gradientPicture();
      if (disposed) picture.close();
      else groups.push(picture);
      return picture;
    },
    dispose() {
      disposed = true;
      for (const entry of entries.values()) {
        entry.holders = 0;
        entry.free?.();
      }
      entries.clear();
      for (const picture of groups.splice(0)) picture.close();
    },
  };
}
