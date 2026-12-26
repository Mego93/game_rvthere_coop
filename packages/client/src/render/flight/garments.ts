import { CHARACTER_IDS, PLAYER_COLOURS, type CharacterId } from '@lodgy/shared';
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CHARACTER_LOOKS } from '../characterLooks';
import type { Garment } from './shared';

// The nine things as soft cushions about half a metre across, facing +z; white takes the material's or the vertex colour.

const JACKETS: Record<CharacterId, number> = { sounile: 0x8c4a32, rafael: 0x39414f, nandan: 0x35604a, alexander: 0xb3262e, luiz: 0x5a3d7a, huu: 0xc07a1e };

export function garmentColour(owner: CharacterId, garment: Garment): number {
  if (garment === 'jacket') return JACKETS[owner];
  if (garment === 'top' || garment === 'trousers') return new THREE.Color(CHARACTER_LOOKS[owner][garment]).getHex();
  return new THREE.Color(PLAYER_COLOURS[CHARACTER_IDS.indexOf(owner)]!).getHex();
}

export const SHADE = 0.68;

// One part in a shade of the cloth: indexed, smooth, without uv.
export function cloth(source: THREE.BufferGeometry, shade = 1): THREE.BufferGeometry {
  source.deleteAttribute('uv');
  source.deleteAttribute('normal');
  const geometry = mergeVertices(source);
  if (geometry !== source) source.dispose();
  geometry.computeVertexNormals();
  geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 3).fill(shade), 3));
  return geometry;
}

export function joined(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  return out;
}

// A flat silhouette puffed into a cushion.
function puffed(outline: readonly (readonly [number, number])[], depth = 0.05): THREE.BufferGeometry {
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ExtrudeGeometry(shape, { depth, bevelThickness: 0.035, bevelSize: 0.025, bevelSegments: 3 }).translate(0, 0, -depth / 2);
}

const bar = (points: readonly (readonly [number, number, number])[], radius: number, sides = 6) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), points.length * 5, radius, sides);
const ball = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 12, 9).scale(sx, sy, sz).translate(x, y, z);

const TOP = [[-0.1, 0.24], [-0.28, 0.16], [-0.34, 0.0], [-0.22, -0.04], [-0.17, 0.04], [-0.17, -0.26], [0.17, -0.26], [0.17, 0.04], [0.22, -0.04], [0.34, 0.0], [0.28, 0.16], [0.1, 0.24], [0.05, 0.19], [-0.05, 0.19]] as const;
const JACKET = [[-0.1, 0.26], [-0.25, 0.18], [-0.33, -0.22], [-0.22, -0.25], [-0.17, 0.0], [-0.19, -0.26], [0.19, -0.26], [0.17, 0.0], [0.22, -0.25], [0.33, -0.22], [0.25, 0.18], [0.1, 0.26], [0, 0.12]] as const;
const TROUSERS = [[-0.16, 0.3], [0.16, 0.3], [0.21, -0.32], [0.07, -0.32], [0, 0.06], [-0.07, -0.32], [-0.21, -0.32]] as const;

function top(): THREE.BufferGeometry[] {
  return [cloth(puffed(TOP)), cloth(bar([[-0.1, 0.24, 0.05], [0, 0.17, 0.07], [0.1, 0.24, 0.05]], 0.022), SHADE), cloth(bar([[-0.17, -0.25, 0.055], [0, -0.26, 0.07], [0.17, -0.25, 0.055]], 0.022), SHADE)];
}

function jacket(): THREE.BufferGeometry[] {
  return [
    cloth(puffed(JACKET, 0.07)),
    ...[-1, 1].map((s) => cloth(bar([[s * 0.1, 0.27, 0.06], [s * 0.07, 0.19, 0.09], [s * 0.012, 0.08, 0.095]], 0.03), SHADE)),
    cloth(bar([[0, 0.09, 0.085], [0, -0.1, 0.09], [0, -0.26, 0.075]], 0.014), SHADE),
    ...[0.02, -0.09, -0.19].map((y) => cloth(ball(0.022, 0.04, y, 0.082, 1, 1, 0.6), 0.35)),
    ...[-1, 1].map((s) => cloth(bar([[s * 0.06, -0.12, 0.085], [s * 0.14, -0.14, 0.085]], 0.014), SHADE)),
  ];
}

function trousers(): THREE.BufferGeometry[] {
  return [cloth(puffed(TROUSERS)), cloth(bar([[-0.16, 0.29, 0.055], [0, 0.29, 0.07], [0.16, 0.29, 0.055]], 0.026), SHADE), ...[-1, 1].map((s) => cloth(bar([[s * 0.075, -0.31, 0.055], [s * 0.2, -0.31, 0.055]], 0.022), SHADE))];
}

// Toe towards +x for the right shoe and -x for the left, seen from the side.
export function shoe(side: 1 | -1): THREE.BufferGeometry {
  const parts = [
    cloth(new THREE.CapsuleGeometry(0.075, 0.24, 4, 12).rotateZ(Math.PI / 2).scale(1, 0.55, 1.05).translate(0.02, -0.06, 0), 1.35),
    cloth(ball(0.1, -0.03, 0.01, 0, 1.15, 0.95, 0.82)),
    cloth(ball(0.085, 0.11, -0.01, 0, 1.25, 0.72, 0.86)),
    cloth(new THREE.TorusGeometry(0.058, 0.02, 8, 16).rotateX(Math.PI / 2).translate(-0.07, 0.09, 0), SHADE),
    ...[0, 1, 2].map((i) => cloth(bar([[0.0 + i * 0.045, 0.1 - i * 0.022, -0.05], [0.015 + i * 0.045, 0.125 - i * 0.022, 0], [0.0 + i * 0.045, 0.1 - i * 0.022, 0.05]], 0.009, 5), 1.5)),
  ];
  const out = joined(parts);
  if (side < 0) {
    out.scale(-1, 1, 1);
    const index = out.index!.array as Uint16Array;
    for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2]!, index[i + 1]!];
    out.computeVertexNormals();
  }
  return out.translate(side * 0.02, 0, 0).scale(1.35, 1.35, 1.35);
}

function sock(lean: number): THREE.BufferGeometry[] {
  return [
    cloth(bar([[-0.05 * lean, 0.22, 0], [-0.05 * lean, 0.06, 0], [-0.045 * lean, -0.08, 0], [0.02 * lean, -0.15, 0], [0.13 * lean, -0.16, 0]], 0.082, 10)),
    cloth(ball(0.082, 0.13 * lean, -0.16, 0, 1.15, 1, 1), SHADE),
    cloth(ball(0.075, -0.035 * lean, -0.11, 0), SHADE),
    ...[0.22, 0.18].map((y) => cloth(new THREE.TorusGeometry(0.076, 0.022, 8, 18).rotateX(Math.PI / 2).translate(-0.05 * lean, y, 0), y > 0.2 ? SHADE : 1.5)),
  ];
}

function scarf(): THREE.BufferGeometry[] {
  const parts = [
    cloth(new THREE.TorusGeometry(0.13, 0.058, 10, 24).scale(1, 0.62, 1).translate(0, 0.14, 0)),
    cloth(bar([[0.06, 0.08, 0.05], [0.13, -0.08, 0.04], [0.11, -0.26, 0]], 0.052, 8)),
    cloth(bar([[-0.04, 0.07, 0.06], [-0.02, -0.06, 0.08], [-0.09, -0.18, 0.04]], 0.05, 8), SHADE),
  ];
  for (const [x, y] of [[0.11, -0.27], [-0.09, -0.19]] as const) for (const k of [-1, 0, 1]) parts.push(cloth(new THREE.CapsuleGeometry(0.012, 0.06, 3, 6).translate(x + k * 0.03, y - 0.075, 0.01), 1.4));
  return parts;
}

function glove(): THREE.BufferGeometry[] {
  return [
    cloth(ball(0.12, 0, -0.03, 0, 1, 1.1, 0.55)),
    ...[-0.078, -0.026, 0.026, 0.078].map((x, i) => cloth(new THREE.CapsuleGeometry(0.028, i === 0 || i === 3 ? 0.09 : 0.13, 4, 10).translate(x, i === 0 || i === 3 ? 0.14 : 0.16, 0))),
    cloth(new THREE.CapsuleGeometry(0.033, 0.09, 4, 10).rotateZ(0.95).translate(-0.135, -0.02, 0.01)),
    cloth(new THREE.CylinderGeometry(0.085, 0.092, 0.09, 18).scale(1, 1, 0.62).translate(0, -0.17, 0), SHADE),
  ];
}

const SHAPES: Record<Garment, () => THREE.BufferGeometry> = {
  top: () => joined(top()),
  trousers: () => joined(trousers()),
  jacket: () => joined(jacket()),
  leftShoe: () => shoe(-1),
  rightShoe: () => shoe(1),
  sock: () => joined(sock(1)),
  secondSock: () => joined(sock(-1)),
  scarf: () => joined(scarf()),
  glove: () => joined(glove()),
};

export function garmentGeometry(garment: Garment, colour = 0xffffff): THREE.BufferGeometry {
  const geometry = SHAPES[garment]();
  const tint = new THREE.Color(colour);
  const shades = geometry.getAttribute('color');
  for (let i = 0; i < shades.count; i++) {
    const s = shades.getX(i);
    // Dark cloth is lifted by its trim, or a black top would show no seams.
    const lift = s === 1 ? 0 : 0.035;
    shades.setXYZ(i, Math.min(1, tint.r * s + lift), Math.min(1, tint.g * s + lift), Math.min(1, tint.b * s + lift));
  }
  return geometry;
}
