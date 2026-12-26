import * as THREE from 'three';
import { canvasTexture } from '../signTexture';

// Small helpers of the metro's own: soft light sheets drawn without a canvas, and flat shapes cut finely enough to hold baked light.

export type Fade = (u: number, v: number) => number;

export const ROUND: Fade = (u, v) => Math.max(0, 1 - Math.hypot(u * 2 - 1, v * 2 - 1)) ** 1.6;

export function softTexture(fade: Fade, size = 64): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const a = Math.min(1, Math.max(0, fade((i + 0.5) / size, (j + 0.5) / size)));
      data.set([255, 255, 255, Math.round(a * 255)], (j * size + i) * 4);
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function lightSheet(map: THREE.Texture, colour: THREE.ColorRepresentation, opacity: number, additive = true): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ map, color: colour, opacity, transparent: true, depthWrite: false, toneMapped: false, fog: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide });
}

export function roundedPath<T extends THREE.Path>(path: T, x0: number, y0: number, x1: number, y1: number, r: number): T {
  path.moveTo(x0 + r, y0);
  path.lineTo(x1 - r, y0);
  path.quadraticCurveTo(x1, y0, x1, y0 + r);
  path.lineTo(x1, y1 - r);
  path.quadraticCurveTo(x1, y1, x1 - r, y1);
  path.lineTo(x0 + r, y1);
  path.quadraticCurveTo(x0, y1, x0, y1 - r);
  path.lineTo(x0, y0 + r);
  path.quadraticCurveTo(x0, y0, x0 + r, y0);
  return path;
}

export const roundedShape = (x0: number, y0: number, x1: number, y1: number, r: number): THREE.Shape => roundedPath(new THREE.Shape(), x0, y0, x1, y1, r);

// A flat shape facing +z, its triangles split until no side is longer than `step`.
export function flat(shape: THREE.Shape, step = 0.3): THREE.BufferGeometry {
  const source = new THREE.ShapeGeometry(shape, 8);
  const plain = source.toNonIndexed();
  const at = plain.getAttribute('position');
  const out: number[] = [];
  const split = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    const ab = a.distanceTo(b);
    const bc = b.distanceTo(c);
    const ca = c.distanceTo(a);
    const longest = Math.max(ab, bc, ca);
    if (longest <= step) {
      out.push(a.x, a.y, 0, b.x, b.y, 0, c.x, c.y, 0);
      return;
    }
    if (longest === ab) {
      const m = a.clone().lerp(b, 0.5);
      split(a, m, c);
      split(m, b, c);
    } else if (longest === bc) {
      const m = b.clone().lerp(c, 0.5);
      split(a, b, m);
      split(a, m, c);
    } else {
      const m = c.clone().lerp(a, 0.5);
      split(a, b, m);
      split(m, b, c);
    }
  };
  for (let i = 0; i < at.count; i += 3) split(new THREE.Vector3().fromBufferAttribute(at, i), new THREE.Vector3().fromBufferAttribute(at, i + 1), new THREE.Vector3().fromBufferAttribute(at, i + 2));
  source.dispose();
  plain.dispose();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(out.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3));
  return geometry;
}

// Text on a clear ground; null where there is no canvas.
export function lettering(text: string, colour: string, width = 512, height = 128): THREE.CanvasTexture | null {
  return canvasTexture(width, height, (context, w, h) => {
    context.fillStyle = colour;
    context.font = `600 ${Math.round(h * 0.6)}px system-ui, sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(text, w / 2, h / 2 + 2, w * 0.92);
  });
}
