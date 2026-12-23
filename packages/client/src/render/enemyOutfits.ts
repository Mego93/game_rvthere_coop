import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { holdInRightHand } from './handItem';
import { attachToBone, liteHumans, type Human, type HumanLook } from './humanRig';
import { hasModel, instantiate, shadowed } from './models';

export type EnemyOutfit = 'jacket' | 'vest' | 'hoodie';
const OUTFITS: readonly EnemyOutfit[] = ['jacket', 'vest', 'hoodie'];
export const enemyOutfit = (id: number): EnemyOutfit => OUTFITS[Math.abs(Math.trunc(id)) % OUTFITS.length]!;

const DRESS = { skin: '#a8754f', shoes: '#1d1a18', glasses: 'none' } as const;

export const ENEMY_LOOKS: Readonly<Record<EnemyOutfit, Omit<HumanLook, 'face'>>> = {
  // Local dress: brown jacket, dark trousers, black beanie, red bandana.
  jacket: { ...DRESS, top: '#4a2f2b', under: '#25252c', trousers: '#25252c', hair: { style: 'short', colour: '#241d1a' }, facial: 'beard', outfit: 'jacket', hat: 'beanie', bandana: '#8f2b26' },
  // Olive sweater under a plate vest; the ski mask covers the head, so no hair or beard to poke through it.
  vest: { ...DRESS, top: '#4d5138', trousers: '#33362c', hair: { style: 'bald', colour: '#241d1a' }, facial: 'none', outfit: 'sweater', under: '#33362c', hat: 'none' },
  // Grey-blue hoodie, cap and a sand scarf.
  hoodie: { ...DRESS, top: '#3d4a5c', trousers: '#4b4438', hair: { style: 'short', colour: '#241d1a' }, facial: 'beard', outfit: 'hoodie', hat: 'cap' },
};
export const SCARF = '#c2a878';

export const enemyWeapon = (outfit: EnemyOutfit): 'knife' | 'karambit' => (outfit === 'vest' ? 'karambit' : 'knife');

let scarfGeometry: THREE.BufferGeometry | null = null;
const scarfMaterial = new THREE.MeshStandardMaterial({ color: SCARF, roughness: 0.95, metalness: 0 });
scarfMaterial.userData.shared = true;

// A roll round the neck with one end down the chest, in one mesh.
function scarf(): THREE.Mesh {
  if (!scarfGeometry) {
    const roll = new THREE.TorusGeometry(0.082, 0.038, 8, 20).rotateX(Math.PI / 2 + 0.3).scale(1, 1, 1.15);
    const end = new THREE.CylinderGeometry(0.03, 0.045, 0.24, 8).scale(1, 1, 0.45).rotateX(-0.12).translate(0.04, -0.13, 0.115);
    scarfGeometry = mergeGeometries([roll, end])!;
    scarfGeometry.userData.shared = true;
  }
  const mesh = new THREE.Mesh(scarfGeometry, scarfMaterial);
  mesh.name = 'scarf';
  return mesh;
}

// Where each worn piece sits in the human file's frame (+Z front, metres, rest pose): the model's origin is the bottom centre of its box.
export const WORN = {
  vest: { at: new THREE.Vector3(0, 1.07, 0.085), scale: new THREE.Vector3(0.98, 1, 0.85) },
  skimask: { at: new THREE.Vector3(0, 1.495, 0.12), scale: new THREE.Vector3(1.04, 1, 1.04) },
  scarf: { at: new THREE.Vector3(0, 1.555, 0.092) },
} as const;

function wear(human: Human, bone: THREE.Bone, key: string, place: { at: THREE.Vector3; scale: THREE.Vector3 }, castShadow: boolean): void {
  if (!hasModel(key)) return;
  const model = shadowed(instantiate(key)!);
  model.traverse((node) => {
    node.castShadow = castShadow;
  });
  attachToBone(human, bone, model, place.at, place.scale).name = `worn-${key}`;
}

// Puts an outfit's blade and worn pieces on a new figure.
export function equipEnemy(human: Human, outfit: EnemyOutfit): void {
  // The neck's parent is the top of the spine, which carries what is worn on the chest.
  const chest = human.bones.neck.parent as THREE.Bone;
  if (outfit === 'vest') {
    wear(human, chest, 'enemy.vest', WORN.vest, true);
    wear(human, human.bones.head, 'enemy.skimask', WORN.skimask, !liteHumans());
  } else if (outfit === 'hoodie') attachToBone(human, chest, scarf(), WORN.scarf.at);
  const weapon = enemyWeapon(outfit);
  if (hasModel(`enemy.${weapon}`)) holdInRightHand(human.bones.handRight, shadowed(instantiate(`enemy.${weapon}`)!), weapon);
}
