import * as THREE from 'three';
import { bent, merged, turned } from '../campGeometry';
import { createAnimator, type Animator } from '../humanAnimator';
import { createFigureClock, createHuman, disposeHuman, type Human, type HumanLook } from '../humanRig';
import { aimBone } from '../palaisFigures';
import type { MissingThing } from './shared';
import { createWardrobe, ownClothes, touristLook, type Clothes, type Wardrobe } from './wearing';

// The pilot with his tea, and the strangers on the decks, who film with their phones and wave.

const look = (extra: Partial<HumanLook>): HumanLook => ({ skin: '#d9a877', top: '#e8e2d4', trousers: '#3a3f4c', shoes: '#4a3a30', hair: { style: 'short', colour: '#2a1c12' }, facial: 'none', outfit: 'tee', glasses: 'none', hat: 'none', face: 0, ...extra });

export const PILOT_LOOK = look({ skin: '#a56b43', top: '#2f4a6b', under: '#e8e2d4', trousers: '#2b2f3a', outfit: 'jacket', facial: 'moustache', hat: 'cap', face: 2 });

export const TOURIST_LOOKS: readonly HumanLook[] = [
  look({ skin: '#f6d1a5', top: '#5b8f8a', outfit: 'sweater', hair: { style: 'long', colour: '#b98a4a' }, face: 3 }),
  look({ skin: '#6b4429', top: '#d9b23c', trousers: '#44506a', outfit: 'halfzip', face: 4 }),
  look({ skin: '#f6d1a5', top: '#b8644a', under: '#f2efe8', outfit: 'cardigan', trim: '#7a3f2e', hair: { style: 'wavy', colour: '#8a8f98' }, glasses: 'round', face: 1 }),
  look({ skin: '#d9a877', top: '#7a6a9c', trousers: '#c8b48f', outfit: 'hoodie', hair: { style: 'long', colour: '#1d1512' }, face: 5 }),
  look({ skin: '#a56b43', top: '#e8e2d4', trousers: '#6b6f3a', hat: 'cap', facial: 'beard', face: 0 }),
  look({ skin: '#f6d1a5', top: '#44679a', under: '#f2efe8', outfit: 'jacket', hair: { style: 'swept', colour: '#d9bf86' }, hat: 'beanie', face: 2 }),
  look({ skin: '#d9a877', top: '#c2586a', trousers: '#2b2f3a', outfit: 'sweater', hair: { style: 'wavy', colour: '#2a1c12' }, face: 4 }),
  look({ skin: '#6b4429', top: '#3f7d5a', trousers: '#c8b48f', outfit: 'halfzip', hair: { style: 'short', colour: '#1d1512' }, glasses: 'round', face: 1 }),
];

export interface Person {
  root: THREE.Group;
  update(seconds: number, dt: number, distance: number, calm: boolean): void;
  dispose(): void;
}

export interface Tourist extends Person {
  wear(things: readonly MissingThing[]): void;
}

// Ways in the file's frame: +x the figure's left, +z ahead.
type Arm = [upper: [number, number, number], fore: [number, number, number]];
const HOLDING_TEA: Arm = [[-0.16, -1, 0.12], [0.22, 0.08, 1]];
const FILMING: Record<'left' | 'right', Arm> = { left: [[0.3, -0.55, 0.75], [-0.45, 0.55, 0.6]], right: [[-0.3, -0.55, 0.75], [0.45, 0.55, 0.6]] };

const way = new THREE.Vector3();
const turn = new THREE.Quaternion();
const spot = new THREE.Vector3();

// A figure that stands, with arms that can be laid over the standing clip.
function standing(look: HumanLook, repainted = false) {
  const root = new THREE.Group();
  const clock = createFigureClock();
  let human: Human | null = null;
  let animator: Animator | null = null;
  let wardrobe: Wardrobe | null = null;
  let clothes: Clothes | null = null;
  let worn: { look: HumanLook; things: readonly MissingThing[] } | null = null;
  const posed = new Map<THREE.Bone, THREE.Quaternion>();

  const dressed = () => {
    if (!worn) return;
    clothes?.paint(worn.look);
    wardrobe?.wear(worn.things);
  };
  // Once: nothing is baked in play. It is tried again only while the models are still on their way.
  const build = () => {
    if (human) return;
    human = createHuman(look, { whole: true });
    if (!human) return;
    if (repainted) clothes = ownClothes(human);
    wardrobe = createWardrobe(human);
    animator = createAnimator(human);
    // The file's front is +Z; people face -Z.
    human.root.rotation.y = Math.PI;
    root.add(human.root);
    animator.update({ base: 'idle' }, 0);
    dressed();
  };
  build();

  return {
    root,
    dress(next: HumanLook, things: readonly MissingThing[]) {
      const same = worn && worn.things.map((t) => t.id).join() === things.map((t) => t.id).join();
      worn = { look: next, things };
      build();
      if (!same) dressed();
    },
    // Null means the frame is skipped: the figure holds its pose.
    step(dt: number, distance: number): number | null {
      build();
      const passed = clock(dt, distance);
      if (passed === null || !human) return null;
      for (const [bone, q] of posed) bone.quaternion.copy(q);
      posed.clear();
      animator!.update({ base: 'idle' }, passed);
      root.updateMatrixWorld(true);
      return passed;
    },
    arm(side: 'left' | 'right', pose: Arm) {
      if (!human) return;
      const bones = side === 'left' ? [human.bones.upperArmLeft, human.bones.lowerArmLeft, human.bones.handLeft] : [human.bones.upperArmRight, human.bones.lowerArmRight, human.bones.handRight];
      for (let i = 0; i < 2; i++) {
        posed.set(bones[i]!, bones[i]!.quaternion.clone());
        aimBone(bones[i]!, bones[i + 1]!, way.set(...pose[i]!).applyQuaternion(human.root.getWorldQuaternion(turn)), 1);
      }
    },
    // Where a hand is, in the root's frame.
    hand(side: 'left' | 'right'): THREE.Vector3 {
      if (!human) return spot.set(0, 1, 0);
      return root.worldToLocal((side === 'left' ? human.bones.handLeft : human.bones.handRight).getWorldPosition(spot));
    },
    dispose() {
      wardrobe?.dispose();
      clothes?.dispose();
      posed.clear();
      if (human) disposeHuman(human);
      human = null;
      root.removeFromParent();
    },
  };
}

const held = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 });

function teaGlassGeometry(): THREE.BufferGeometry {
  // Amber tea below, the clear glass above it, a gilt band and a sprig of mint.
  return merged([
    turned(0x8a4a12, [[0.001, 0], [0.023, 0.002], [0.029, 0.05], [0.029, 0.052]], 14),
    turned(0xc98a2a, [[0.029, 0.052], [0.001, 0.056]], 14),
    turned(0xcfe6de, [[0.029, 0.052], [0.033, 0.084], [0.031, 0.085]], 14),
    turned(0xd9a441, [[0.031, 0.068], [0.033, 0.072], [0.032, 0.078]], 14),
    bent(0x3f8a34, [[0, 0.045, 0], [0.01, 0.085, 0.006], [0.026, 0.108, 0]], 0.007, 5),
  ]);
}

export function createPilot(): Person {
  const figure = standing(PILOT_LOOK);
  figure.root.name = 'pilot';
  const glass = new THREE.Mesh(teaGlassGeometry(), held());
  glass.name = 'tea';
  figure.root.add(glass);
  return {
    root: figure.root,
    update(seconds, dt, distance) {
      if (figure.step(dt, distance) === null) return;
      // Now and then he lifts his glass for a sip.
      const sip = Math.max(0, Math.sin(seconds * 0.55)) ** 6;
      figure.arm('right', [HOLDING_TEA[0], [0.22 + 0.2 * sip, 0.08 + 0.9 * sip, 1 - 0.55 * sip]]);
      glass.position.copy(figure.hand('right')).add(spot.set(-0.02, -0.02, -0.07));
    },
    dispose() {
      glass.geometry.dispose();
      (glass.material as THREE.Material).dispose();
      figure.dispose();
    },
  };
}

function phoneGeometry(): THREE.BufferGeometry {
  const slab = (w: number, h: number, d: number, colour: number, z: number) => {
    const shape = new THREE.Shape();
    const r = 0.018;
    shape.moveTo(-w / 2 + r, -h / 2);
    shape.lineTo(w / 2 - r, -h / 2);
    shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
    shape.lineTo(w / 2, h / 2 - r);
    shape.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
    shape.lineTo(-w / 2 + r, h / 2);
    shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
    shape.lineTo(-w / 2, -h / 2 + r);
    shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
    return { geometry: new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false, curveSegments: 3 }).translate(0, 0, z - d / 2), colour };
  };
  // The screen faces its owner, +z; the little light faces the friends.
  return merged([slab(0.085, 0.165, 0.014, 0x2a2d35, 0), slab(0.072, 0.148, 0.002, 0x9fd4ff, 0.009), { geometry: new THREE.SphereGeometry(0.011, 8, 6).translate(0.02, 0.055, -0.008), colour: 0xfff7d0 }]);
}

export function createTourist(index: number): Tourist {
  const base = TOURIST_LOOKS[index % TOURIST_LOOKS.length]!;
  const figure = standing(base, true);
  figure.root.name = `tourist-${index}`;
  figure.root.userData.things = [];
  const films = index % 2 === 0;
  let phone: THREE.Mesh | null = null;
  if (films) {
    phone = new THREE.Mesh(phoneGeometry(), held());
    phone.name = 'phone';
    figure.root.add(phone);
  }
  return {
    root: figure.root,
    wear(things) {
      figure.root.userData.things = things;
      figure.dress(touristLook(base, things), things);
    },
    update(seconds, dt, distance, calm) {
      if (figure.step(dt, distance) === null) return;
      const time = seconds + index * 2.3;
      const waving = time % 9 < (films ? 2.5 : 4.5);
      const side = index % 4 < 2 ? 'left' : 'right';
      const sign = side === 'left' ? 1 : -1;
      const swing = calm ? 0 : 0.45 * Math.sin(time * 6.5);
      if (phone) {
        phone.visible = !waving;
        if (!waving) {
          figure.arm('left', FILMING.left);
          figure.arm('right', FILMING.right);
          phone.position.copy(figure.hand('left')).add(spot.copy(figure.hand('right'))).multiplyScalar(0.5);
          phone.position.y += 0.03;
          return;
        }
      }
      if (waving) figure.arm(side, [[sign * 0.85, 0.35, 0.25], [sign * 0.15 + swing, 1, 0.15]]);
    },
    dispose() {
      if (phone) {
        phone.geometry.dispose();
        (phone.material as THREE.Material).dispose();
      }
      figure.dispose();
    },
  };
}
