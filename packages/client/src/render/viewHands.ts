import type { ItemKind, PlayerSnapshot } from '@lodgy/shared';
import * as THREE from 'three';
import type { HumanLook } from './humanRig';
import { hasModel, instantiate } from './models';
import { createPropMesh, disposePropMesh } from './propMesh';

export const RECOIL_SECONDS = 0.12;
// 0 at rest, 1 half way through the kick.
export const recoilAt = (age: number): number => (age >= 0 && age < RECOIL_SECONDS ? Math.sin((Math.PI * age) / RECOIL_SECONDS) : 0);

export type Held = ItemKind | 'gun' | 'empty';

// What the first-person hands hold, or null when they are not drawn.
export function heldBy(player: Pick<PlayerSnapshot, 'seat' | 'downed' | 'hands' | 'gun' | 'hold' | 'inventory' | 'slot'> | undefined, view: { firstPerson: boolean; golf: boolean }): Held | null {
  if (!player || !view.firstPerson || view.golf || player.seat !== null || player.downed !== null) return null;
  // A carried crate is drawn in front of the player by its own mesh.
  if (player.hands !== null && player.hands !== 'hook') return 'empty';
  const item = player.inventory[player.slot];
  if (item && player.hold?.action === 'useItem') return item;
  if (player.gun === true) return 'gun';
  return item ?? 'empty';
}

// Colour per arm part: skin, glove (keeps its own colour), sleeve, forearm; a tee leaves the forearm bare.
export function armColours(look: Pick<HumanLook, 'skin' | 'top' | 'outfit'>): [string, string, string, string] {
  return [look.skin, '#ffffff', look.top, look.outfit === 'tee' ? look.skin : look.top];
}

// The arm textures are light and neutral (skin 0.80, cloth 0.72 in sRGB), so the tint is raised to read as the figure's own colour.
const PART_GAIN = [1.65, 1, 2.05, 2.05] as const;
const SKIN_GAIN = 1.65;

// The whole view model is drawn nearer to the eye at a smaller scale, which looks the same and clips less into walls.
const VIEW_SCALE = 0.6;
// The grip in front of the camera, before the scale.
const GRIP_AT = new THREE.Vector3(0.135, -0.18, -0.48);
// Where the gun's origin sits from the grip, in the arms' and the gun's shared frame.
export const GUN_FROM_GRIP = new THREE.Vector3(0, -0.062, 0.15);
// An item's centre from the grip, in the same frame, and the longest side it is shown at.
const ITEM_FROM_GRIP = new THREE.Vector3(0.02, 0.05, 0.04);
const ITEM_SIZE = 0.23;
// The jerrycan and the gum tube are long away from the eye as they lie; the kit's cross is on its top.
const ITEM_YAW: Partial<Record<ItemKind, number>> = { jerrycan: Math.PI / 2, treedent: Math.PI / 2 };
const ITEM_TIP: Partial<Record<ItemKind, number>> = { jerrycan: -0.1, healthKit: -0.8, treedent: -0.6 };
const SPEED_SMOOTHING = 10;
const WALK_SPEED = 4;
const STRIDE = 3.2;

// The arm model's forearm is a puffy sleeve. Bared, its vertices are drawn in to a smooth taper round the arm's long axis and take one flat spot of the skin's texture.
const WRIST_RADIUS = 0.033;
const ELBOW_RADIUS = 0.062;
// The middle of the flat strip mergeGlb.mjs adds under the arms' texture.
const FLAT_SPOT = [0.5, 520 / 528] as const;
// The share of the forearm, from the elbow, over which the taper eases back into the sleeve.
const ELBOW_EASE = 0.25;

function bareShape(geometry: THREE.BufferGeometry): { position: Float32Array; uv: Float32Array } {
  const at = geometry.getAttribute('position');
  const part = geometry.getAttribute('_part');
  const source = geometry.getAttribute('uv');
  const position = new Float32Array(at.count * 3);
  const uv = new Float32Array(at.count * 2);
  const forearm: number[] = [];
  for (let i = 0; i < at.count; i++) {
    position.set([at.getX(i), at.getY(i), at.getZ(i)], i * 3);
    uv.set([source.getX(i), source.getY(i)], i * 2);
    if (part.getX(i) === 3) forearm.push(i);
  }
  if (forearm.length === 0) return { position, uv };
  const points = forearm.map((i) => new THREE.Vector3(at.getX(i), at.getY(i), at.getZ(i)));
  const centre = points.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(points.length);
  // The longest direction of the cloud, found by repeating the spread on a start along the arms' own depth.
  const axis = new THREE.Vector3(0, 0, 1);
  const offset = new THREE.Vector3();
  for (let round = 0; round < 12; round++) {
    const next = new THREE.Vector3();
    for (const p of points) {
      offset.subVectors(p, centre);
      next.addScaledVector(offset, offset.dot(axis));
    }
    axis.copy(next.normalize());
  }
  // The axis points from the elbow to the wrist, which is by the grip (the origin).
  if (centre.dot(axis) > 0) axis.negate();
  const along = points.map((p) => offset.subVectors(p, centre).dot(axis));
  const from = Math.min(...along);
  const length = Math.max(...along) - from;
  forearm.forEach((index, i) => {
    const t = (along[i]! - from) / length;
    const onAxis = centre.clone().addScaledVector(axis, along[i]!);
    const out = points[i]!.clone().sub(onAxis);
    const radius = THREE.MathUtils.lerp(ELBOW_RADIUS, WRIST_RADIUS, t);
    const drawn = THREE.MathUtils.lerp(out.length(), radius, THREE.MathUtils.smoothstep(t, 0, ELBOW_EASE));
    onAxis.addScaledVector(out.normalize(), drawn);
    position.set([onAxis.x, onAxis.y, onAxis.z], index * 3);
    uv.set(FLAT_SPOT, index * 2);
  });
  return { position, uv };
}

export interface ViewHands {
  // A child of the camera.
  group: THREE.Group;
  // The walk sway; off with the "Vehicle sway" setting.
  sway: boolean;
  setLook(look: Pick<HumanLook, 'skin' | 'top' | 'outfit'>): void;
  update(held: Held | null, feet: { x: number; z: number } | null, seconds: number): void;
  shot(): void;
  dispose(): void;
}

const plain = (object: THREE.Object3D) =>
  object.traverse((node) => {
    node.castShadow = false;
    node.receiveShadow = false;
    node.frustumCulled = false;
  });

export function createViewHands(options: { sway?: boolean } = {}): ViewHands | null {
  if (!hasModel('view.arms')) return null;
  const source = instantiate('view.arms')!;
  source.updateMatrixWorld(true);
  const grip = source.getObjectByName('grip');
  if (!grip) return null;
  const gripAt = grip.getWorldPosition(new THREE.Vector3());

  const group = new THREE.Group();
  group.name = 'view-hands';
  group.scale.setScalar(VIEW_SCALE);
  group.visible = false;
  // The kick turns about the camera's own axes; inside it the files' +z (muzzle) is turned to the camera's -z.
  const kick = new THREE.Group();
  const frame = new THREE.Group();
  frame.rotation.y = Math.PI;
  group.add(kick);
  kick.add(frame);

  interface Shape {
    position: Float32Array;
    uv: Float32Array;
  }
  const arms: { pivot: THREE.Group; mesh: THREE.Mesh; side: number; sleeved: Shape; bare: Shape }[] = [];
  let material: THREE.MeshStandardMaterial | null = null;
  for (const [name, side] of [['arm-left', 1], ['arm-right', -1]] as const) {
    const found = source.getObjectByName(name) as THREE.Mesh | undefined;
    if (!found?.isMesh) continue;
    const geometry = found.geometry.clone().applyMatrix4(found.matrixWorld).translate(-gripAt.x, -gripAt.y, -gripAt.z);
    geometry.userData = {};
    // Plain float copies, so that the two shapes can be written into them.
    for (const attribute of ['position', 'uv']) {
      const from = geometry.getAttribute(attribute);
      const copy = new Float32Array(from.count * from.itemSize);
      for (let i = 0; i < from.count; i++) for (let k = 0; k < from.itemSize; k++) copy[i * from.itemSize + k] = from.getComponent(i, k);
      geometry.setAttribute(attribute, new THREE.BufferAttribute(copy, from.itemSize));
    }
    const sleeved = { position: (geometry.getAttribute('position').array as Float32Array).slice(), uv: (geometry.getAttribute('uv').array as Float32Array).slice() };
    const bare = bareShape(geometry);
    geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 3).fill(1), 3));
    if (!material) {
      material = (found.material as THREE.MeshStandardMaterial).clone();
      material.userData = {};
      material.vertexColors = true;
    }
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    const pivot = new THREE.Group();
    pivot.add(mesh);
    frame.add(pivot);
    arms.push({ pivot, mesh, side, sleeved, bare });
  }

  const gun = hasModel('prop.gun') ? instantiate('prop.gun')! : null;
  if (gun) {
    gun.name = 'view-gun';
    gun.position.copy(GUN_FROM_GRIP);
    gun.visible = false;
    frame.add(gun);
  }
  const items = new Map<ItemKind, { root: THREE.Group; mesh: THREE.Object3D; width: number }>();
  const itemFor = (kind: ItemKind) => {
    let found = items.get(kind);
    if (!found) {
      const mesh = createPropMesh(kind);
      // Turned so that the telling face shows, the top tipped towards the eye.
      const turned = new THREE.Group();
      turned.add(mesh);
      turned.rotation.set(ITEM_TIP[kind] ?? -0.25, ITEM_YAW[kind] ?? 0, 0);
      const box = new THREE.Box3().setFromObject(turned);
      const size = box.getSize(new THREE.Vector3());
      const scale = Math.min(1, ITEM_SIZE / Math.max(size.x, size.y, size.z));
      turned.position.copy(box.getCenter(new THREE.Vector3())).negate();
      const root = new THREE.Group();
      root.name = `view-item-${kind}`;
      root.add(turned);
      root.scale.setScalar(scale);
      root.position.copy(ITEM_FROM_GRIP);
      root.position.y += (size.y * scale) / 2 - 0.05;
      plain(root);
      frame.add(root);
      found = { root, mesh, width: size.x * scale };
      items.set(kind, found);
    }
    return found;
  };
  plain(group);

  let held: Held | null = null;
  let shotAge = RECOIL_SECONDS;
  let last: { x: number; z: number } | null = null;
  let speed = 0;
  let phase = 0;
  const colour = new THREE.Color();
  let painted = '';

  const hands: ViewHands = {
    group,
    sway: options.sway ?? true,
    setLook(look) {
      const colours = armColours(look);
      const key = colours.join();
      if (key === painted) return;
      painted = key;
      const gains = colours.map((_, part) => (part === 3 && look.outfit === 'tee' ? SKIN_GAIN : PART_GAIN[part]!));
      for (const { mesh, sleeved, bare } of arms) {
        const shape = look.outfit === 'tee' ? bare : sleeved;
        for (const attribute of ['position', 'uv'] as const) {
          const target = mesh.geometry.getAttribute(attribute) as THREE.BufferAttribute;
          (target.array as Float32Array).set(shape[attribute]);
          target.needsUpdate = true;
        }
        mesh.geometry.computeVertexNormals();
        const part = mesh.geometry.getAttribute('_part');
        const out = mesh.geometry.getAttribute('color') as THREE.BufferAttribute;
        for (let i = 0; i < out.count; i++) {
          const index = Math.round(part.getX(i));
          colour.set(colours[index]!).multiplyScalar(gains[index]!);
          out.setXYZ(i, colour.r, colour.g, colour.b);
        }
        out.needsUpdate = true;
      }
    },
    update(next, feet, seconds) {
      if (seconds > 0 && feet && last) {
        const raw = Math.hypot(feet.x - last.x, feet.z - last.z) / seconds;
        speed += ((raw > 20 ? 0 : raw) - speed) * Math.min(1, seconds * SPEED_SMOOTHING);
        phase += speed * seconds * STRIDE;
      }
      last = feet ? { x: feet.x, z: feet.z } : null;
      shotAge += seconds;
      held = next;
      group.visible = held !== null;
      if (held === null) return;
      if (gun) gun.visible = held === 'gun';
      const item = held === 'gun' || held === 'empty' ? null : itemFor(held);
      for (const [kind, entry] of items) entry.root.visible = kind === held;
      // The hands part around an item and drop apart when empty.
      const apart = item ? Math.min(0.11, Math.max(0.01, item.width / 2 - 0.03)) : held === 'empty' ? 0.04 : 0;
      for (const { pivot, side } of arms) pivot.position.x = side * apart;
      const amount = hands.sway ? Math.min(1, speed / WALK_SPEED) : 0;
      const recoil = recoilAt(shotAge);
      const low = held === 'empty' ? 1 : 0;
      kick.position.set(
        GRIP_AT.x + Math.sin(phase) * 0.012 * amount,
        GRIP_AT.y - Math.abs(Math.cos(phase)) * 0.01 * amount + 0.014 * recoil - 0.1 * low,
        GRIP_AT.z + 0.05 * recoil,
      );
      kick.rotation.x = 0.16 * recoil - 0.22 * low;
    },
    shot() {
      shotAge = 0;
    },
    dispose() {
      group.removeFromParent();
      for (const { mesh } of arms) mesh.geometry.dispose();
      material?.dispose();
      for (const entry of items.values()) disposePropMesh(entry.mesh);
    },
  };
  return hands;
}
