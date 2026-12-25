import * as THREE from 'three';
import { CHARACTER_LOOKS } from '../characterLooks';
import { attachToBone, type Human, type HumanLook, type HumanPart } from '../humanRig';
import { cloth, garmentColour, garmentGeometry, joined, SHADE, shoe } from './garments';
import type { Garment, MissingThing } from './shared';

// A friend's things on a tourist: the large ones recolour his own clothes, the small ones hang on his bones.

const hex = (colour: number) => `#${colour.toString(16).padStart(6, '0')}`;

// Colours alone change, so that his own clothes can be repainted without a new figure.
export function touristLook(base: HumanLook, things: readonly MissingThing[]): HumanLook {
  const first = (garment: Garment) => things.find((t) => t.garment === garment);
  const top = first('top');
  const trousers = first('trousers');
  const jacket = first('jacket');
  let look = base;
  if (top) {
    const own = CHARACTER_LOOKS[top.owner];
    look = { ...look, top: own.top, under: own.under ?? own.top, trim: own.trim ?? own.top };
  }
  if (jacket) {
    const colour = hex(garmentColour(jacket.owner, 'jacket'));
    look = { ...look, top: colour, trim: colour, under: top ? look.top : look.under };
  }
  if (trousers) look = { ...look, trousers: CHARACTER_LOOKS[trousers.owner].trousers };
  return look;
}

export interface Clothes {
  paint(look: HumanLook): void;
  dispose(): void;
}

// A copy of the figure's merged mesh whose colours may change: the cached one is every wearer's.
export function ownClothes(human: Human): Clothes {
  const tint = new THREE.Color();
  const copies = human.root.children.filter((child): child is THREE.SkinnedMesh => (child as THREE.SkinnedMesh).isSkinnedMesh).map((mesh) => {
    const parts = mesh.geometry.userData.parts as HumanPart[];
    const geometry = mesh.geometry.clone();
    geometry.userData = { parts };
    mesh.geometry = geometry;
    const colours = geometry.getAttribute('color') as THREE.BufferAttribute;
    // The shading alone, the part's colour divided out.
    const shade = Float32Array.from(colours.array);
    for (const { colour, start, count } of parts) {
      tint.set(colour);
      for (let i = start * 3; i < (start + count) * 3; i += 3) [shade[i], shade[i + 1], shade[i + 2]] = [shade[i]! / Math.max(1e-4, tint.r), shade[i + 1]! / Math.max(1e-4, tint.g), shade[i + 2]! / Math.max(1e-4, tint.b)];
    }
    return { geometry, parts, colours, shade };
  });
  return {
    paint(look) {
      for (const { parts, colours, shade } of copies) {
        for (const { part, material: cloth, colour, start, count } of parts) {
          const outfit = part.startsWith('outfit-');
          if (!outfit && part !== 'trousers') continue;
          tint.set(!outfit ? look.trousers : cloth === 'top' ? look.top : cloth === 'under' ? (look.under ?? colour) : (look.trim ?? look.top));
          for (let i = start; i < start + count; i++) colours.setXYZ(i, shade[i * 3]! * tint.r, shade[i * 3 + 1]! * tint.g, shade[i * 3 + 2]! * tint.b);
        }
        colours.needsUpdate = true;
      }
    },
    dispose() {
      for (const copy of copies) copy.geometry.dispose();
    },
  };
}

// Models for the body, in metres of the figure's file frame (+Z front) about their bone.
const scarfShape = () =>
  joined([
    cloth(new THREE.TorusGeometry(0.082, 0.04, 8, 20).rotateX(Math.PI / 2).scale(1, 1.2, 0.95)),
    cloth(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.05, 0, 0.08], [0.09, -0.12, 0.15], [0.085, -0.34, 0.17]].map((p) => new THREE.Vector3(...p))), 12, 0.04, 7)),
    cloth(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.02, -0.01, 0.09], [-0.035, -0.1, 0.16], [-0.08, -0.22, 0.16]].map((p) => new THREE.Vector3(...p))), 10, 0.038, 7), SHADE),
  ]);

const sockShape = () =>
  joined([
    cloth(new THREE.CylinderGeometry(0.096, 0.076, 0.3, 14, 1, true)),
    cloth(new THREE.TorusGeometry(0.096, 0.022, 7, 16).rotateX(Math.PI / 2).translate(0, 0.15, 0), SHADE),
    cloth(new THREE.TorusGeometry(0.09, 0.012, 6, 16).rotateX(Math.PI / 2).translate(0, 0.09, 0), 1.6),
  ]);

interface Slot {
  bone: string;
  // From the bone's rest place.
  off: [number, number, number];
  make(colour: number): THREE.BufferGeometry;
}

const tinted = (geometry: THREE.BufferGeometry, colour: number) => {
  const tint = new THREE.Color(colour);
  const shades = geometry.getAttribute('color');
  for (let i = 0; i < shades.count; i++) shades.setXYZ(i, tint.r * shades.getX(i), tint.g * shades.getX(i), tint.b * shades.getX(i));
  return geometry;
};

const bootie = (side: 1 | -1) => (colour: number) => tinted(shoe(side).scale(0.62, 0.68, 0.8).rotateY((-side * Math.PI) / 2), colour);

const SLOTS: Partial<Record<Garment, Slot>> = {
  scarf: { bone: 'neck_01', off: [0, 0.02, 0.005], make: (c) => tinted(scarfShape(), c) },
  glove: { bone: 'hand_l', off: [0.035, -0.035, 0.01], make: (c) => garmentGeometry('glove', c).scale(0.55, 0.55, 0.7).rotateZ(Math.PI * 0.8) },
  sock: { bone: 'foot_l', off: [0, 0.17, 0], make: (c) => tinted(sockShape(), c) },
  secondSock: { bone: 'foot_r', off: [0, 0.17, 0], make: (c) => tinted(sockShape(), c) },
  leftShoe: { bone: 'foot_l', off: [0, -0.015, 0.06], make: bootie(-1) },
  rightShoe: { bone: 'foot_r', off: [0, -0.015, 0.06], make: bootie(1) },
};
// What there is no room for on him, he holds up.
const HELD: Slot = { bone: 'hand_r', off: [-0.03, -0.12, 0.04], make: () => new THREE.BufferGeometry() };

export interface Wardrobe {
  // Call with every thing this tourist has on him now.
  wear(things: readonly MissingThing[]): void;
  dispose(): void;
}

const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
material.userData.shared = true;

// Call before the figure's first animation: the places on the bones are taken from the rest pose.
export function createWardrobe(human: Human): Wardrobe {
  human.root.updateMatrixWorld(true);
  const inFigure = human.root.matrixWorld.clone().invert();
  const anchor = (slot: Slot) => {
    const bone = human.root.getObjectByName(slot.bone) as THREE.Bone;
    const at = bone.getWorldPosition(new THREE.Vector3()).applyMatrix4(inFigure).add(new THREE.Vector3(...slot.off));
    const holder = new THREE.Group();
    attachToBone(human, bone, holder, at);
    return holder;
  };
  const anchors = new Map(Object.entries(SLOTS).map(([garment, slot]) => [garment as Garment, anchor(slot!)]));
  const hand = anchor(HELD);
  const meshes: THREE.Mesh[] = [];
  let shown = '';

  const clear = () => {
    for (const mesh of meshes) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
    meshes.length = 0;
  };
  const hang = (holder: THREE.Group, geometry: THREE.BufferGeometry, name: string) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    holder.add(mesh);
    meshes.push(mesh);
  };

  return {
    wear(things) {
      const key = things.map((t) => t.id).join();
      if (key === shown) return;
      shown = key;
      clear();
      const used = new Set<Garment>();
      const spare: THREE.BufferGeometry[] = [];
      for (const { owner, garment } of things) {
        const slot = SLOTS[garment];
        const colour = garmentColour(owner, garment);
        if (used.has(garment)) spare.push(garmentGeometry(garment, colour).scale(0.55, 0.55, 0.55).translate(spare.length * 0.13, 0, 0));
        else if (slot) hang(anchors.get(garment)!, slot.make(colour), `worn-${garment}`);
        used.add(garment);
      }
      if (spare.length > 0) hang(hand, joined(spare), 'worn-held');
    },
    dispose: clear,
  };
}
