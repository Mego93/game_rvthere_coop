import * as THREE from 'three';
import { onOneTile } from '../arrivalTiles';
import { canvasTexture } from '../signTexture';

// The small pictures of the terminal's models (labels, screens, the seats) on one sheet in their own size, so that they are all drawn in one go.

const WIDTH = 1040;
const ROOM = 3;
const LARGEST = 1024 * 512;

// Shelf by shelf, the tallest first.
export function packed(sizes: readonly (readonly [number, number])[], width: number, room: number): { places: [number, number][]; height: number } {
  const places: [number, number][] = [];
  const order = sizes.map((_, i) => i).sort((a, b) => sizes[b]![1] - sizes[a]![1]);
  let x = 0;
  let y = 0;
  let shelf = 0;
  for (const i of order) {
    const [w, h] = sizes[i]!;
    if (x + w + 2 * room > width) {
      x = 0;
      y += shelf;
      shelf = 0;
    }
    places[i] = [x + room, y + room];
    x += w + 2 * room;
    shelf = Math.max(shelf, h + 2 * room);
  }
  return { places, height: y + shelf };
}

// Where a picture lies on the sheet: the corner and the size, in the sheet's uvs.
export type Cell = readonly [number, number, number, number];

export interface PictureSheet {
  texture: THREE.Texture;
  cellOf(map: THREE.Texture): Cell | null;
  // The geometry with its uvs on one tile of the picture; null where they are not.
  fitted(geometry: THREE.BufferGeometry): THREE.BufferGeometry | null;
}

export function pictureSheet(roots: readonly THREE.Object3D[]): PictureSheet | null {
  const pictures = new Map<THREE.Texture, HTMLImageElement>();
  for (const root of roots) {
    root.traverse((object) => {
      const material = (object as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      const map = material?.map;
      const image = map?.image as HTMLImageElement | undefined;
      if (map && image && !material.transparent && !(material.alphaTest > 0) && !map.flipY && image.width <= WIDTH - 2 * ROOM && image.width * image.height < LARGEST) pictures.set(map, image);
    });
  }
  if (pictures.size < 2) return null;
  const sizes = [...pictures.values()].map((image) => [image.width, image.height] as const);
  const { places, height } = packed(sizes, WIDTH, ROOM);
  const texture = canvasTexture(WIDTH, height, (context) => {
    [...pictures.values()].forEach((image, i) => {
      const [x, y] = places[i]!;
      const [w, h] = sizes[i]!;
      // Its own edge drawn on round it keeps its neighbours out when it is seen small.
      context.drawImage(image, x - ROOM, y - ROOM, w + 2 * ROOM, h + 2 * ROOM);
      context.drawImage(image, x, y, w, h);
    });
  });
  if (!texture) return null;
  texture.flipY = false;
  const cells = new Map([...pictures.keys()].map((map, i): [THREE.Texture, Cell] => [map, [(places[i]![0] + 0.5) / WIDTH, (places[i]![1] + 0.5) / height, (sizes[i]![0] - 1) / WIDTH, (sizes[i]![1] - 1) / height]]));
  const fits = new Map<THREE.BufferGeometry, THREE.BufferGeometry | null>();
  return {
    texture,
    cellOf: (map) => cells.get(map) ?? null,
    fitted: (geometry) => {
      if (!fits.has(geometry)) fits.set(geometry, onOneTile(geometry));
      return fits.get(geometry)!;
    },
  };
}
