import { ENEMY_HALF, type SellerSnapshot } from '@lodgy/shared';
import * as THREE from 'three';
import { holdInRightHand } from './handItem';
import { createAnimator, type Animator } from './humanAnimator';
import { HUMAN_SCALE, STRIDE_SPEEDS, enemyMotion, type EnemyMotion } from './humanMotion';
import { createFigureClock, createHuman, disposeHuman, type Human, type HumanLook } from './humanRig';
import { hasModel, instantiate } from './models';

// People drawn at once and how far from the camera: one draw call each, plus the shadows, marks and blades.
export const PEOPLE_BUDGET = { full: { max: 30, range: 38 }, lite: { max: 16, range: 32 } } as const;
const ANGRY_MARKS = 3;
const KNIVES = 3;
// Metres above the feet to the middle of a mark.
const MARK_HEIGHT = 2;
const MARK_SIZE = 0.45;
// Nearer the camera than this a mark shrinks with the distance, so it keeps its size on screen.
const MARK_NEAR = 6;
const SHADOW_RADIUS = 0.32;
// m/s under which a walker stands.
const STILL = 0.15;

const SHOES = '#3a2a20';
const person = (skin: string, outfit: HumanLook['outfit'], top: string, trousers: string, hair: HumanLook['hair']['style'], facial: HumanLook['facial'], hat: HumanLook['hat'], robe?: string): HumanLook => ({
  skin, outfit, top, under: '#e8e2d4', trousers, shoes: SHOES, hair: { style: hair, colour: hair === 'long' ? '#1d1512' : '#2a211c' }, facial, glasses: 'none', hat, face: 0, ...(robe === undefined ? {} : { robe }),
});
export const SOUK_PEOPLE_LOOKS: readonly HumanLook[] = [
  person('#a56b43', 'tee', '#e8e2d4', '#4b4438', 'short', 'moustache', 'fez', '#e7dcc3'),
  person('#8a5a38', 'sweater', '#6b3f2a', '#2b2f3a', 'short', 'beard', 'none', '#3f5f7a'),
  person('#c08a60', 'jacket', '#3d4a5c', '#4b4438', 'short', 'none', 'cap'),
  person('#a56b43', 'tee', '#8f3827', '#25252c', 'bald', 'beard', 'turban', '#6a7a4a'),
  person('#d9a877', 'cardigan', '#d9c59a', '#6b6f3a', 'wavy', 'none', 'none'),
  person('#b57b50', 'hoodie', '#2f6b62', '#2b2f3a', 'swept', 'none', 'none'),
  person('#c08a60', 'tee', '#c2662d', '#3a3f4a', 'long', 'none', 'none', '#a8432f'),
  person('#8a5a38', 'halfzip', '#1f2a44', '#c8b48f', 'short', 'moustache', 'beanie'),
  person('#d9a877', 'sweater', '#7a2f46', '#25252c', 'long', 'none', 'none'),
  person('#a56b43', 'jacket', '#4a2f2b', '#33362c', 'bald', 'moustache', 'fez'),
  person('#b57b50', 'tee', '#2f4fd8', '#4b4438', 'wavy', 'none', 'hood', '#5a4b6b'),
  person('#d9a877', 'cardigan', '#f0e6cf', '#4b4438', 'short', 'beard', 'turban', '#e9e4d6'),
];

// A person's look and face are settled by the id, so everyone sees the same crowd.
function lookOf(id: string): HumanLook {
  const n = Number(id.slice(1)) || 0;
  return { ...SOUK_PEOPLE_LOOKS[(n + (id.startsWith('w') ? 5 : 0)) % SOUK_PEOPLE_LOOKS.length]!, face: n % 6 };
}

export function pickPeople(sellers: readonly SellerSnapshot[], viewer: { x: number; z: number }, localId: string, budget: { max: number; range: number }): SellerSnapshot[] {
  const far = (s: SellerSnapshot) => Math.hypot(s.x - viewer.x, s.z - viewer.z);
  const first = (s: SellerSnapshot) => (s.hostile || s.to === localId ? 0 : 1);
  return sellers
    .filter((s) => far(s) <= budget.range)
    .sort((a, b) => first(a) - first(b) || far(a) - far(b))
    .slice(0, budget.max);
}

export type SoukMark = { id: string; kind: 'speech' | 'angry' };

export function soukMarks(sellers: readonly SellerSnapshot[], localId: string): SoukMark[] {
  const speaking = sellers.find((s) => !s.hostile && s.to === localId);
  const angry = sellers.filter((s) => s.hostile).slice(0, ANGRY_MARKS);
  return [...(speaking ? [{ id: speaking.id, kind: 'speech' as const }] : []), ...angry.map((s) => ({ id: s.id, kind: 'angry' as const }))];
}

// The marks are painted into pixels, so they need no canvas.
function markTexture(kind: SoukMark['kind']): THREE.DataTexture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      const x = (column + 0.5) / size - 0.5;
      const y = (row + 0.5) / size - 0.5;
      const r = Math.hypot(x, y);
      if (r > 0.48) continue;
      const stroke = kind === 'speech'
        // An exclamation mark.
        ? (Math.abs(x) < 0.07 && y > -0.08 && y < 0.3) || Math.hypot(x, y + 0.22) < 0.08
        // Four bent strokes, the sign of a temper.
        : Math.abs(x) > 0.05 && Math.abs(y) > 0.05 && Math.abs(Math.hypot(Math.abs(x) - 0.27, Math.abs(y) - 0.27) - 0.17) < 0.05;
      const [red, green, blue] = r > 0.42 ? [28, 23, 18] : stroke ? (kind === 'speech' ? [28, 23, 18] : [255, 255, 255]) : kind === 'speech' ? [255, 184, 74] : [200, 45, 35];
      data.set([red!, green!, blue!, 255], (row * size + column) * 4);
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

interface Figure {
  root: THREE.Group;
  human: Human | null;
  animator: Animator | null;
  state: SellerSnapshot['state'];
  since: number;
  x: number;
  z: number;
  speed: number;
  knife: THREE.Object3D | null;
  clock: (seconds: number, distance: number) => number | null;
}

function motionOf(entry: Figure): EnemyMotion {
  switch (entry.state) {
    case 'stand':
    case 'offer':
    case 'walk':
    case 'aside':
      return entry.speed > STILL ? { base: 'walk', once: false, rate: Math.min(2.4, entry.speed / (STRIDE_SPEEDS.walk * HUMAN_SCALE)) } : { base: 'idle', once: false, rate: 1 };
    default:
      return enemyMotion(entry.state, entry.since);
  }
}

export interface SoukPeople {
  update(sellers: readonly SellerSnapshot[], seconds: number, viewer: { x: number; z: number }, localId: string): void;
  dispose(): void;
}

export function createSoukPeople(scene: THREE.Scene, opts: { lite: boolean }): SoukPeople {
  const budget = PEOPLE_BUDGET[opts.lite ? 'lite' : 'full'];
  const figures = new Map<string, Figure>();
  // One blob shadow for everybody in one draw call.
  const shadowGeometry = new THREE.CircleGeometry(SHADOW_RADIUS, 12).rotateX(-Math.PI / 2);
  const shadowMaterial = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false });
  const shadows = new THREE.InstancedMesh(shadowGeometry, shadowMaterial, budget.max);
  shadows.frustumCulled = false;
  shadows.count = 0;
  scene.add(shadows);
  const materials = {
    speech: new THREE.SpriteMaterial({ map: markTexture('speech'), transparent: true }),
    angry: new THREE.SpriteMaterial({ map: markTexture('angry'), transparent: true }),
  };
  const marks = Array.from({ length: 1 + ANGRY_MARKS }, () => {
    const sprite = new THREE.Sprite(materials.speech);
    sprite.scale.setScalar(MARK_SIZE);
    sprite.visible = false;
    scene.add(sprite);
    return sprite;
  });
  const matrix = new THREE.Matrix4();

  const create = (s: SellerSnapshot): Figure => {
    const root = new THREE.Group();
    root.name = `person-${s.id}`;
    const look = lookOf(s.id);
    const human = createHuman(look, { whole: true });
    if (human) {
      // The file's front is +Z; people face -Z.
      human.root.rotation.y = Math.PI;
      root.add(human.root);
    } else {
      const box = new THREE.Mesh(new THREE.BoxGeometry(ENEMY_HALF.x * 2, ENEMY_HALF.y * 2, ENEMY_HALF.z * 2), new THREE.MeshStandardMaterial({ color: look.robe ?? look.top, flatShading: true }));
      box.position.y = ENEMY_HALF.y;
      root.add(box);
    }
    scene.add(root);
    return { root, human, animator: human ? createAnimator(human) : null, state: s.state, since: 0, x: s.x, z: s.z, speed: 0, knife: null, clock: createFigureClock() };
  };

  const drop = (entry: Figure) => {
    scene.remove(entry.root);
    if (entry.human) disposeHuman(entry.human);
    else {
      const box = entry.root.children[0] as THREE.Mesh;
      box.geometry.dispose();
      (box.material as THREE.Material).dispose();
    }
  };

  const arm = (entry: Figure, wanted: boolean) => {
    if (wanted === (entry.knife !== null)) return;
    if (!wanted) {
      entry.knife!.removeFromParent();
      entry.knife = null;
    } else if (entry.human && hasModel('enemy.knife')) {
      entry.knife = holdInRightHand(entry.human.bones.handRight, instantiate('enemy.knife')!, 'knife');
    }
  };

  return {
    update(sellers, seconds, viewer, localId) {
      const listed = new Set(sellers.map((s) => s.id));
      for (const [id, entry] of figures) {
        if (listed.has(id)) continue;
        drop(entry);
        figures.delete(id);
      }
      const picked = pickPeople(sellers, viewer, localId, budget);
      const shown = new Set(picked.map((s) => s.id));
      for (const [id, entry] of figures) if (!shown.has(id)) entry.root.visible = false;
      let knives = 0;
      picked.forEach((s, index) => {
        let entry = figures.get(s.id);
        if (!entry) figures.set(s.id, (entry = create(s)));
        const wasHidden = !entry.root.visible;
        entry.root.visible = true;
        if (entry.state !== s.state) {
          entry.state = s.state;
          entry.since = 0;
        }
        entry.since += seconds;
        const moved = wasHidden || seconds <= 0 ? 0 : Math.hypot(s.x - entry.x, s.z - entry.z) / seconds;
        entry.speed += (moved - entry.speed) * Math.min(1, seconds * 8);
        entry.x = s.x;
        entry.z = s.z;
        const feet = s.y - ENEMY_HALF.y;
        entry.root.position.set(s.x, feet, s.z);
        entry.root.rotation.y = s.yaw;
        arm(entry, s.hostile === true && knives++ < KNIVES);
        shadows.setMatrixAt(index, matrix.makeTranslation(s.x, feet + 0.02, s.z));
        const passed = entry.clock(seconds, Math.hypot(s.x - viewer.x, s.z - viewer.z));
        if (passed !== null) entry.animator?.update(motionOf(entry), passed);
      });
      shadows.count = picked.length;
      shadows.instanceMatrix.needsUpdate = true;
      const wanted = soukMarks(picked, localId);
      marks.forEach((sprite, i) => {
        const mark = wanted[i];
        sprite.visible = mark !== undefined;
        if (!mark) return;
        const s = picked.find((p) => p.id === mark.id)!;
        sprite.material = materials[mark.kind];
        sprite.scale.setScalar(MARK_SIZE * Math.min(1, Math.hypot(s.x - viewer.x, s.z - viewer.z) / MARK_NEAR));
        sprite.position.set(s.x, s.y - ENEMY_HALF.y + MARK_HEIGHT, s.z);
      });
    },
    dispose() {
      for (const entry of figures.values()) drop(entry);
      figures.clear();
      scene.remove(shadows, ...marks);
      shadows.dispose();
      shadowGeometry.dispose();
      shadowMaterial.dispose();
      for (const material of Object.values(materials)) {
        material.map!.dispose();
        material.dispose();
      }
    },
  };
}
