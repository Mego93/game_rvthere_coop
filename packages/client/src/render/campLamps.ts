import * as THREE from 'three';
import { CAMP } from './campLayout';

// The camp's lamplight by night, baked into the vertices: it costs no light and no draw, so that a phone has it too.

export interface Lamp {
  x: number;
  y: number;
  z: number;
  strength: number;
  // Nothing beyond this many metres is lit.
  reach: number;
  // The fire flickers and is redder; the lamps are steady.
  fire?: boolean;
  // The size of the soft glow drawn round it, in metres.
  halo: number;
}

export const LAMP_COLOUR = 0xffb45e;
export const FIRE_COLOUR = 0xff8a3c;
// Light comes a little round corners, as it does off sand and cloth.
const WRAP = 0.35;
// Many lamps together never burn a surface out.
const MOST = 1.7;
const DOOR_TOP = 2.9;

export const insideTent = (x: number, z: number): boolean => x > CAMP.tent.x0 && x < CAMP.tent.x1 && z > CAMP.tent.z0 && z < CAMP.tent.z1;

// The great tent's cloth is between the two unless the line goes out by its door.
export function sees(lamp: Lamp, x: number, y: number, z: number, inside: boolean): boolean {
  if (insideTent(lamp.x, lamp.z) === inside) return true;
  if ((lamp.z - CAMP.tent.z1) * (z - CAMP.tent.z1) >= 0) return false;
  const t = (CAMP.tent.z1 - lamp.z) / (z - lamp.z);
  const across = lamp.x + (x - lamp.x) * t;
  return across > CAMP.door.x0 && across < CAMP.door.x1 && lamp.y + (y - lamp.y) * t < DOOR_TOP;
}

const settled = (v: number) => MOST * (1 - Math.exp(-v / MOST));

// What reaches a point facing (nx, ny, nz): the lamps' light and the fire's. A cloth's side is in or out by the sheet it belongs to, not by where it hangs.
export function lampLight(lamps: readonly Lamp[], x: number, y: number, z: number, nx: number, ny: number, nz: number, inside = insideTent(x, z), bothSides = false): [number, number] {
  let steady = 0;
  let fire = 0;
  for (const lamp of lamps) {
    const dx = lamp.x - x;
    const dy = lamp.y - y;
    const dz = lamp.z - z;
    const square = dx * dx + dy * dy + dz * dz;
    if (square >= lamp.reach * lamp.reach || !sees(lamp, x, y, z, inside)) continue;
    const distance = Math.sqrt(square);
    const facing = distance < 1e-4 ? 1 : (nx * dx + ny * dy + nz * dz) / distance;
    const lit = Math.max(0, ((bothSides ? Math.abs(facing) : facing) + WRAP) / (1 + WRAP));
    const light = (lamp.strength * lit * (1 - square / (lamp.reach * lamp.reach)) ** 2) / (0.35 + square);
    if (lamp.fire) fire += light;
    else steady += light;
  }
  return [settled(steady), settled(fire)];
}

export type Side = 'in' | 'out' | 'where it stands';

// The lamps that can reach any point of the square metres round a place, looked up once a square: most of the camp's corners are near few lamps.
const SQUARE = 2;
function nearby(lamps: readonly Lamp[]): (x: number, z: number) => readonly Lamp[] {
  const squares = new Map<number, Lamp[]>();
  return (x, z) => {
    const i = Math.floor(x / SQUARE);
    const j = Math.floor(z / SQUARE);
    const key = i * 65_536 + j;
    let found = squares.get(key);
    if (!found) {
      const cx = (i + 0.5) * SQUARE;
      const cz = (j + 0.5) * SQUARE;
      found = lamps.filter((lamp) => Math.hypot(lamp.x - cx, lamp.z - cz) < lamp.reach + SQUARE);
      squares.set(key, found);
    }
    return found;
  };
}

// Writes the light on a geometry standing at `matrix` into its `lamp` attribute.
export function bakeLamps(geometry: THREE.BufferGeometry, matrix: THREE.Matrix4, lamps: readonly Lamp[], side: Side, bothSides: boolean): void {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const out = new Uint8Array(position.count * 2);
  const near = nearby(lamps);
  const p = new THREE.Vector3();
  const n = new THREE.Vector3(0, 1, 0);
  const turn = new THREE.Matrix3().getNormalMatrix(matrix);
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i).applyMatrix4(matrix);
    const lit = near(p.x, p.z);
    if (lit.length === 0) continue;
    if (normal) n.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize();
    const [steady, fire] = lampLight(lit, p.x, p.y, p.z, n.x, n.y, n.z, side === 'where it stands' ? insideTent(p.x, p.z) : side === 'in', bothSides);
    out[i * 2] = Math.round((steady / MOST) * 255);
    out[i * 2 + 1] = Math.round((fire / MOST) * 255);
  }
  geometry.setAttribute('lamp', new THREE.BufferAttribute(out, 2, true));
}

export interface LampUniforms {
  lampColour: { value: THREE.Color };
  fireColour: { value: THREE.Color };
}
export const lampUniforms = (): LampUniforms => ({ lampColour: { value: new THREE.Color(LAMP_COLOUR).multiplyScalar(MOST) }, fireColour: { value: new THREE.Color(FIRE_COLOUR).multiplyScalar(MOST) } });
// The fire's light at a moment, 1 on average.
export const fireAt = (now: number): number => 1 + 0.11 * Math.sin(now * 11) + 0.06 * Math.sin(now * 23) + 0.05 * Math.sin(now * 3.7);

// The material's own copy that adds the baked light to its colour.
export function lampLit<M extends THREE.MeshStandardMaterial | THREE.MeshLambertMaterial>(source: M, uniforms: LampUniforms): M {
  const material = source.clone() as M;
  material.userData = { ...source.userData, shared: false };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 lamp;\nvarying vec2 vLamp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLamp = lamp;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vLamp;\nuniform vec3 lampColour;\nuniform vec3 fireColour;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (vLamp.x * lampColour + vLamp.y * fireColour);');
  };
  material.customProgramCacheKey = () => 'camp-lamps';
  return material;
}
