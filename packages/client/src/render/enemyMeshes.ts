import { ENEMY_HALF, ENEMY_SLIP_SECONDS, PLAYER_HEIGHT, PLAYER_RADIUS, type EnemySnapshot, type EnemyState } from '@lodgy/shared';
import * as THREE from 'three';
import { holdInRightHand } from './handItem';
import { createAnimator, type Animator } from './humanAnimator';
import { enemyMotion, type EnemyMotion } from './humanMotion';
import { createFigureClock, createHuman, disposeHuman, type Human, type HumanLook } from './humanRig';
import { hasModel, instantiate, shadowed } from './models';

// Local dress: brown jacket, dark trousers, black beanie, red bandana.
export const ENEMY_LOOK: Omit<HumanLook, 'face'> = {
  skin: '#a8754f',
  top: '#4a2f2b',
  under: '#25252c',
  trousers: '#25252c',
  shoes: '#1d1a18',
  hair: { style: 'short', colour: '#241d1a' },
  facial: 'beard',
  outfit: 'jacket',
  glasses: 'none',
  hat: 'beanie',
  bandana: '#8f2b26',
};

// The box stand-in when the human did not load: it leans when it runs and lies on its back when felled.
const RUN_LEAN = -0.2;
const GET_UP_SECONDS = 0.3;

interface Figure {
  root: THREE.Group;
  body: THREE.Group;
  human: Human | null;
  animator: Animator | null;
}

// One enemy, feet at the origin, facing -z, the knife in the right hand; a plain box man when the human did not load.
function createFigure(id: number): Figure {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const human = createHuman({ ...ENEMY_LOOK, face: id % 6 });
  if (!human) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(PLAYER_RADIUS * 2, PLAYER_HEIGHT, PLAYER_RADIUS * 2), new THREE.MeshStandardMaterial({ color: ENEMY_LOOK.top, flatShading: true, roughness: 1, metalness: 0 }));
    box.position.y = PLAYER_HEIGHT / 2;
    body.add(box);
    return { root, body, human, animator: null };
  }
  // The file's front is +Z; enemies face -Z.
  human.root.rotation.y = Math.PI;
  body.add(human.root);
  if (hasModel('enemy.knife')) holdInRightHand(human.bones.handRight, shadowed(instantiate('enemy.knife')!), 'knife');
  return { root, body, human, animator: createAnimator(human) };
}

interface Entry extends Figure {
  state: EnemyState;
  // Seconds since the state began on this client.
  since: number;
  // Already on the ground when it died, so it does not stand up to fall again.
  felled: boolean;
  clock: (seconds: number, distance: number) => number | null;
}

export interface EnemyMeshes {
  // Creates figures for ids that appear, animates every one, and removes those no longer listed; `viewer` is the camera.
  update(enemies: readonly EnemySnapshot[], seconds: number, viewer?: { x: number; z: number }): void;
  dispose(): void;
}

const LIE: EnemyMotion = { base: 'lie', once: false, rate: 1 };

function poseBox(entry: Entry): void {
  const lying = entry.state === 'down' || entry.state === 'dead' || (entry.state === 'slip' && entry.since < ENEMY_SLIP_SECONDS - GET_UP_SECONDS);
  entry.body.rotation.x = lying ? Math.PI / 2 : entry.state === 'run' ? RUN_LEAN : 0;
  entry.body.position.y = lying ? PLAYER_RADIUS : 0;
}

export function createEnemyMeshes(scene: THREE.Scene): EnemyMeshes {
  const entries = new Map<number, Entry>();
  const drop = (entry: Entry) => {
    scene.remove(entry.root);
    if (entry.human) disposeHuman(entry.human);
    else {
      const box = entry.body.children[0] as THREE.Mesh;
      box.geometry.dispose();
      (box.material as THREE.Material).dispose();
    }
  };
  return {
    update(enemies, seconds, viewer) {
      const present = new Set<number>();
      for (const enemy of enemies) {
        present.add(enemy.id);
        let entry = entries.get(enemy.id);
        if (!entry) {
          entry = { ...createFigure(enemy.id), state: enemy.state, since: 0, felled: false, clock: createFigureClock() };
          entries.set(enemy.id, entry);
          scene.add(entry.root);
        }
        if (entry.state !== enemy.state) {
          entry.felled = enemy.state === 'dead' && (entry.state === 'down' || entry.state === 'slip');
          entry.state = enemy.state;
          entry.since = 0;
        }
        entry.since += seconds;
        entry.root.position.set(enemy.x, enemy.y - ENEMY_HALF.y, enemy.z);
        entry.root.rotation.y = enemy.yaw;
        if (!entry.animator) {
          poseBox(entry);
          continue;
        }
        const passed = entry.clock(seconds, viewer ? Math.hypot(enemy.x - viewer.x, enemy.z - viewer.z) : 0);
        if (passed !== null) entry.animator.update(entry.felled ? LIE : enemyMotion(entry.state, entry.since), passed);
      }
      for (const [id, entry] of entries) {
        if (present.has(id)) continue;
        drop(entry);
        entries.delete(id);
      }
    },
    dispose() {
      for (const entry of entries.values()) drop(entry);
      entries.clear();
    },
  };
}
