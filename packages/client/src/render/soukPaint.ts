import * as THREE from 'three';
import { seeded } from './soukDressing';

export type Paint = (context: CanvasRenderingContext2D, size: number, random: () => number) => void;

// A picture painted on a canvas; null where there is no page (tests).
export function painted(size: number, seed: number, paint: Paint, repeat = true): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) return null;
  paint(context, size, seeded(seed));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}
