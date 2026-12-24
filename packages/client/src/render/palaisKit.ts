import type { RoomLamp } from '@lodgy/shared';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createGlows, type Glow, type GlowDraw, type GlowKind } from './palaisGlow';
import type { LightWall } from './palaisLight';
import { SEE_THROUGH, type RoomMaterials } from './palaisMaterials';
import { roomModel, type RoomModelEntry } from './palaisModels';
import type { Layer } from './palaisSheet';

// How a surface looks: its painted layer, metres to one picture, and how it takes the light.
export interface Finish {
  layer: Layer;
  metres?: number;
  gloss?: number;
  metal?: number;
  glow?: number;
}

export interface Rect {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}
export const WHOLE: Rect = { u0: 0, u1: 1, v0: 0, v1: 1 };

interface Zone {
  // The height of the floor that mirrors it, or null.
  mirror: number | null;
  solid: THREE.BufferGeometry[];
  soft: THREE.BufferGeometry[];
  // Drawn in this order: floors, shadows, glass.
  floors: THREE.BufferGeometry[];
  shadows: THREE.BufferGeometry[];
  glass: THREE.BufferGeometry[];
}

interface Prop {
  matrix: THREE.Matrix4;
  mirror: number | null;
}

const tint = new THREE.Color();
const local = new THREE.Matrix4();

function planar(geometry: THREE.BufferGeometry, metres: number): THREE.BufferGeometry {
  const at = geometry.getAttribute('position');
  const facing = geometry.getAttribute('normal');
  const uv = new Float32Array(at.count * 2);
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const [nx, ny, nz] = [Math.abs(facing.getX(i)), Math.abs(facing.getY(i)), Math.abs(facing.getZ(i))];
    const [u, v] = ny >= nx && ny >= nz ? [x, -z] : nx >= nz ? [z, y] : [x, y];
    uv.set([u / metres, v / metres], i * 2);
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geometry;
}

function onto(geometry: THREE.BufferGeometry, { u0, u1, v0, v1 }: Rect): THREE.BufferGeometry {
  const uv = geometry.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
  return geometry;
}

// Builds a room from small shapes and draws each part of it as one mesh; models are drawn once per kind.
export class RoomKit {
  readonly lamps: RoomLamp[] = [];
  readonly blocks: LightWall[] = [];
  private readonly zones = new Map<string, Zone>();
  private readonly props = new Map<string, { entry: RoomModelEntry; glow: number; soft: boolean; list: Prop[] }>();
  private readonly glows: { glow: Glow; mirror: number | null }[] = [];
  private frame = new THREE.Matrix4();
  private current!: Zone;
  private loose = false;

  constructor(readonly materials: RoomMaterials) {}

  get lite(): boolean {
    return this.materials.lite;
  }

  // Runs `build` in one part of the place; `mirror` is the height of a floor polished enough to show it.
  zone(id: string, mirror: number | null, build: () => void): void {
    const before = this.current;
    let zone = this.zones.get(id);
    if (!zone) this.zones.set(id, (zone = { mirror, solid: [], soft: [], floors: [], shadows: [], glass: [] }));
    this.current = zone;
    build();
    this.current = before;
  }

  with(x: number, y: number, z: number, yaw: number, build: () => void): void {
    const outer = this.frame.clone();
    this.frame.multiply(new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z));
    build();
    this.frame.copy(outer);
  }

  // Cloth, leaves and other things one may brush through.
  softly(build: () => void): void {
    const before = this.loose;
    this.loose = true;
    build();
    this.loose = before;
  }

  private placed(geometry: THREE.BufferGeometry, finish: Finish, colour: number, x: number, y: number, z: number, turn: THREE.Euler | undefined, last: number): THREE.BufferGeometry {
    const count = geometry.getAttribute('position').count;
    const layer = this.materials.layers.indexOf(finish.layer);
    if (layer < 0) throw new Error(`the ${finish.layer} layer is not painted for this place`);
    const rgb = new Float32Array(count * 3);
    const how = new Uint8Array(count * 4);
    tint.setHex(colour);
    const old = geometry.getAttribute('color');
    for (let i = 0; i < count; i++) {
      const s = old ? old.getX(i) : 1;
      rgb.set([tint.r * s, tint.g * s, tint.b * s], i * 3);
      how.set([layer, (finish.gloss ?? 0.2) * 255, (finish.metal ?? 0) * 255, last], i * 4);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    geometry.setAttribute('aFinish', new THREE.BufferAttribute(how, 4));
    geometry.setAttribute('aUv', geometry.getAttribute('uv')!);
    for (const name of Object.keys(geometry.attributes)) if (!['position', 'normal', 'color', 'aFinish', 'aUv'].includes(name)) geometry.deleteAttribute(name);
    if (!geometry.index) geometry.setIndex(Array.from({ length: count }, (_, i) => i));
    if (turn) local.makeRotationFromEuler(turn);
    else local.identity();
    return geometry.applyMatrix4(local.setPosition(x, y, z).premultiply(this.frame));
  }

  // Takes the geometry over; its own `uv` says where on the layer it lies.
  add(geometry: THREE.BufferGeometry, finish: Finish, colour: number, x = 0, y = 0, z = 0, turn?: THREE.Euler): void {
    this.current[this.loose ? 'soft' : 'solid'].push(this.placed(geometry, finish, colour, x, y, z, turn, Math.min(255, (finish.glow ?? 0) * 40)));
  }

  // A box on (x, y, z) as the middle of its foot.
  box(w: number, h: number, d: number, finish: Finish, colour: number, x = 0, y = 0, z = 0, turn?: THREE.Euler, round = 0): void {
    const geometry = round > 0 ? new RoundedBoxGeometry(w, h, d, this.lite ? 1 : 2, Math.min(round, w / 2.01, h / 2.01, d / 2.01)) : new THREE.BoxGeometry(w, h, d);
    this.add(planar(geometry, finish.metres ?? 1), finish, colour, x, y + h / 2, z, turn);
  }

  cylinder(top: number, foot: number, h: number, finish: Finish, colour: number, x = 0, y = 0, z = 0, sides = 16, turn?: THREE.Euler): void {
    const n = this.lite ? Math.max(6, Math.ceil(sides * 0.6)) : sides;
    const metres = finish.metres ?? 1;
    const geometry = new THREE.CylinderGeometry(top, foot, h, n);
    onto(geometry, { u0: 0, u1: Math.max(1, Math.round((Math.max(top, foot) * 6.283) / metres)), v0: 0, v1: h / metres });
    this.add(geometry, finish, colour, x, y + h / 2, z, turn);
  }

  // A profile of [radius, height] turned about the vertical.
  lathe(profile: readonly (readonly [number, number])[], finish: Finish, colour: number, x = 0, y = 0, z = 0, sides = 20, turn?: THREE.Euler): void {
    const n = this.lite ? Math.max(8, Math.ceil(sides * 0.6)) : sides;
    const metres = finish.metres ?? 1;
    const geometry = new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(Math.max(r, 0.0001), h)), n);
    const most = Math.max(...profile.map(([r]) => r));
    onto(geometry, { u0: 0, u1: Math.max(1, Math.round((most * 6.283) / metres)), v0: 0, v1: Math.max(...profile.map(([, h]) => h)) / metres });
    this.add(geometry, finish, colour, x, y, z, turn);
  }

  ball(r: number, finish: Finish, colour: number, x = 0, y = 0, z = 0, squash = 1): void {
    const n = this.lite ? 8 : 14;
    this.add(new THREE.SphereGeometry(r, n, Math.ceil(n * 0.7)).scale(1, squash, 1), finish, colour, x, y, z);
  }

  // A round bar between two points.
  rod(a: readonly [number, number, number], b: readonly [number, number, number], r: number, finish: Finish, colour: number, sides = 6): void {
    const [from, to] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
    const length = from.distanceTo(to);
    const geometry = new THREE.CylinderGeometry(r, r, length, sides, 1, true);
    geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()));
    const middle = from.add(to).multiplyScalar(0.5);
    this.add(geometry, finish, colour, middle.x, middle.y, middle.z);
  }

  // An upright picture that faces -z, its foot at (x, y, z).
  panel(w: number, h: number, finish: Finish, colour: number, x: number, y: number, z: number, rect: Rect = WHOLE, turn?: THREE.Euler): void {
    this.add(onto(new THREE.PlaneGeometry(w, h).rotateY(Math.PI), rect), finish, colour, x, y + h / 2, z, turn);
  }

  // Something flat that lies face up; without `rect` its picture runs on from its neighbours'.
  lay(w: number, d: number, finish: Finish, colour: number, x: number, y: number, z: number, rect?: Rect, yaw = 0): void {
    const geometry = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
    if (rect) onto(geometry, rect);
    else planar(geometry.translate(x, 0, z), finish.metres ?? 1).translate(-x, 0, -z);
    this.add(geometry, finish, colour, x, y, z, yaw ? new THREE.Euler(0, yaw, 0) : undefined);
  }

  // A polished floor or water: the room shows in it as far as `shine` goes, 0..1.
  floor(w: number, d: number, finish: Finish, colour: number, x: number, y: number, z: number, shine: number, water = false): void {
    const geometry = planar(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, 0, z), finish.metres ?? 1).translate(-x, 0, -z);
    this.current.floors.push(this.placed(geometry, { ...finish, metal: this.current.mirror === null ? 0 : shine }, colour, x, y, z, undefined, water ? SEE_THROUGH.water : SEE_THROUGH.floor));
  }

  shadow(w: number, d: number, x: number, y: number, z: number): void {
    this.current.shadows.push(this.placed(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), { layer: 'plain' }, 0, x, y + 0.012, z, undefined, SEE_THROUGH.shadow));
  }

  glass(geometry: THREE.BufferGeometry, colour: number, x: number, y: number, z: number): void {
    this.current.glass.push(this.placed(geometry, { layer: 'plain', gloss: 1 }, colour, x, y, z, undefined, SEE_THROUGH.glass));
  }

  // A model with its foot at (x, y, z); `size` stretches it to a box, `scale` keeps its shape.
  prop(name: string, entry: RoomModelEntry, x: number, y: number, z: number, yaw = 0, how: { size?: readonly [number, number, number]; scale?: number; glow?: number; turn?: THREE.Euler } = {}): void {
    const scale = new THREE.Vector3().setScalar(how.scale ?? 1);
    if (how.size) {
      const model = roomModel(entry);
      if (model) scale.fromArray(how.size).divide(model.geometry.boundingBox!.getSize(new THREE.Vector3()));
      else scale.fromArray(how.size).divideScalar(entry.size);
    }
    const turn = new THREE.Quaternion().setFromEuler(how.turn ?? new THREE.Euler(0, yaw, 0));
    const matrix = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), turn, scale).premultiply(this.frame);
    const key = `${name}${this.loose ? '~' : ''}${how.glow ? `+${how.glow}` : ''}`;
    let kind = this.props.get(key);
    if (!kind) this.props.set(key, (kind = { entry, glow: how.glow ?? 0, soft: this.loose, list: [] }));
    kind.list.push({ matrix, mirror: this.current.mirror });
  }

  private point(x: number, y: number, z: number): THREE.Vector3 {
    return new THREE.Vector3(x, y, z).applyMatrix4(this.frame);
  }

  glow(kind: GlowKind, size: number, colour: number, strength: number, x: number, y: number, z: number): void {
    const p = this.point(x, y, z);
    this.glows.push({ glow: { kind, size, colour, strength, x: p.x, y: p.y, z: p.z }, mirror: this.current.mirror });
  }

  // Light for the baked picture; nothing of it is drawn.
  lamp(colour: number, radius: number, strength: number, x: number, y: number, z: number): void {
    const p = this.point(x, y, z);
    this.lamps.push({ at: { x: p.x, y: p.y, z: p.z }, colour, radius, strength });
  }

  // Something that holds the light back, in the world's frame.
  block(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void {
    this.blocks.push({ x0, x1, y0, y1, z0, z1 });
  }

  // Hands everything to `group`; the kit is empty afterwards.
  flush(group: THREE.Object3D): { glows: GlowDraw[]; dispose(): void } {
    const freed: { dispose(): void }[] = [];
    const keep = (name: string, geometry: THREE.BufferGeometry, material: THREE.Material, order: number, soft: boolean) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = name;
      mesh.renderOrder = order;
      mesh.userData.soft = soft;
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
      freed.push(geometry);
    };
    const merged = (list: THREE.BufferGeometry[]) => {
      const out = mergeGeometries(list)!;
      for (const g of list) g.dispose();
      out.computeBoundingSphere();
      return out;
    };
    for (const [id, zone] of this.zones) {
      for (const [name, list, soft] of [['solid', zone.solid, false], ['soft', zone.soft, true]] as const) {
        if (list.length === 0) continue;
        const one = merged(list);
        if (zone.mirror === null) keep(`${id}-${name}`, one, this.materials.solid, 0, soft);
        else {
          const under = one.clone().scale(1, -1, 1).translate(0, 2 * zone.mirror, 0);
          keep(`${id}-${name}`, merged([one, under]), this.materials.solid, 0, soft);
        }
      }
      const clear = [...zone.floors, ...zone.shadows, ...zone.glass];
      if (clear.length > 0) keep(`${id}-clear`, merged(clear), this.materials.clear, 2, true);
    }
    const flipped = new THREE.Matrix4();
    const position = new THREE.Vector3();
    for (const [key, { entry, glow, soft, list }] of this.props) {
      const model = roomModel(entry);
      const geometry = model?.geometry ?? new THREE.BoxGeometry(entry.size, entry.size, entry.size).translate(0, entry.size / 2, 0);
      if (!model) freed.push(geometry);
      const material = this.materials.model(model?.map ?? null, model?.cutout ?? false, model ? entry.tint : 0x5a3a2a, entry.gloss, entry.metal, glow);
      const mirrored = list.filter((p) => p.mirror !== null);
      const mesh = new THREE.InstancedMesh(geometry, material, list.length + mirrored.length);
      mesh.name = `model-${key.replace(/[~+].*$/, '')}`;
      mesh.userData.soft = soft;
      list.forEach((p, i) => mesh.setMatrixAt(i, p.matrix));
      mirrored.forEach((p, i) => mesh.setMatrixAt(list.length + i, flipped.makeScale(1, -1, 1).setPosition(position.set(0, 2 * p.mirror!, 0)).multiply(p.matrix)));
      mesh.computeBoundingSphere();
      group.add(mesh);
      freed.push(mesh);
    }
    const mirrored = this.glows.filter((g) => g.mirror !== null);
    const glows: GlowDraw[] = [];
    for (const [list, order, under] of [[mirrored, 1, true], [this.glows, 3, false]] as const) {
      if (list.length === 0) continue;
      const draw = createGlows(list.length);
      list.forEach(({ glow, mirror }, i) => draw.set(i, glow, under ? mirror! : undefined));
      draw.show(list.length);
      draw.mesh.renderOrder = order;
      group.add(draw.mesh);
      glows.push(draw);
      freed.push(draw);
    }
    this.zones.clear();
    this.props.clear();
    return { glows, dispose: () => freed.forEach((thing) => thing.dispose()) };
  }
}
