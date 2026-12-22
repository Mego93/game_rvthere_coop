import { CHARACTER_SCALE, ROAD_WIDTH, yawOf, type Checkpoint } from '@lodgy/shared';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createHuman, disposeHuman, type HatKey, type HumanLook, type HumanPart } from './humanRig';
import { hasModel, humanSources, instantiate, shadowed } from './models';

export const SOULEYMAN_LATERAL = ROAD_WIDTH / 2 + 1.5;
// Four looks on the game's human, one per checkpoint by index % SOULEYMAN_LOOKS.
export const SOULEYMAN_LOOKS = 4;

type Spot = { x: number; z: number; y: number; yaw: number; variant?: number };

const ROBE = 0xd8c8a8;
const HOOD = 0x8a6a45;
const TURBAN = 0x2f5f8f;
const SKIN = 0x9a6b4a;
const BEARD = 0x2a2420;

const flat = (colour: number) => new THREE.MeshStandardMaterial({ color: colour, flatShading: true, roughness: 1, metalness: 0 });

function part(name: string, w: number, h: number, d: number, material: THREE.Material, x: number, bottom: number, z: number): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.name = name;
  mesh.position.set(x, bottom + h / 2, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// A blocky man in a hooded djellaba and a turban, feet at the origin, facing -z, 1.8 m before CHARACTER_SCALE.
function proceduralFigure(): THREE.Group {
  const robe = flat(ROBE);
  const hood = flat(HOOD);
  const turban = flat(TURBAN);
  const skin = flat(SKIN);
  const beard = flat(BEARD);
  const group = new THREE.Group();
  group.name = 'souleyman';
  group.add(part('robe', 0.56, 1.2, 0.36, robe, 0, 0, 0));
  for (const side of [-1, 1]) group.add(part('arm', 0.12, 0.7, 0.16, robe, side * 0.34, 0.45, 0));
  group.add(part('hood', 0.44, 0.4, 0.44, hood, 0, 1.2, 0.03));
  group.add(part('face', 0.26, 0.24, 0.1, skin, 0, 1.3, -0.2));
  group.add(part('beard', 0.22, 0.16, 0.08, beard, 0, 1.2, -0.23));
  group.add(part('turban', 0.5, 0.2, 0.5, turban, 0, 1.6, 0.02));
  group.scale.setScalar(CHARACTER_SCALE);
  return group;
}

const SKIN_HEX = '#9a6b4a';
const BEARD_HEX = '#2a2420';
const SANDALS = '#4a3526';

interface Look {
  robe: string;
  // Vertical stripes on the front and back of the robe.
  stripe?: string;
  head: HatKey | 'headdress';
}

const LOOKS: readonly Look[] = [
  { robe: '#6e4b2a', head: 'hood' },
  { robe: '#f0ece0', head: 'turban' },
  { robe: '#d9c9a3', stripe: '#7d5a3a', head: 'fez' },
  { robe: '#8b7a55', head: 'headdress' },
];

const humanLook = (variant: number): HumanLook => {
  const look = LOOKS[variant % SOULEYMAN_LOOKS]!;
  return {
    skin: SKIN_HEX,
    top: look.robe,
    trousers: look.robe,
    shoes: SANDALS,
    hair: { style: 'short', colour: BEARD_HEX },
    facial: 'beard',
    outfit: 'tee',
    glasses: 'none',
    hat: look.head === 'headdress' ? 'none' : look.head,
    robe: look.robe,
    face: variant % SOULEYMAN_LOOKS,
  };
};

// m at the file's 1.8 m: where the headdress's top sits, its width against the model's manifest size, and the stripes.
const HEADDRESS_TOP = 1.83;
const HEADDRESS_SCALE = 0.55;
const STRIPES = [-0.14, -0.05, 0.05, 0.14];
const STRIPE_HALF = 0.022;

// The headdress model over the head: the opening on the face and the cloth falling to the neck.
function headdress(): THREE.Object3D | null {
  if (!hasModel('souleyman.headdress')) return null;
  const model = instantiate('souleyman.headdress');
  if (!model) return null;
  const wrapper = new THREE.Group();
  wrapper.name = 'headdress';
  wrapper.add(model);
  wrapper.scale.setScalar(HEADDRESS_SCALE);
  // The file's opening is at -z; the face is at +z.
  wrapper.rotation.y = Math.PI;
  const height = new THREE.Box3().setFromObject(wrapper).getSize(new THREE.Vector3()).y;
  wrapper.position.set(0, HEADDRESS_TOP - height, 0);
  shadowed(wrapper);
  return wrapper;
}

// Stripes are painted on the robe's vertices, keeping the shading under them.
function paintStripes(geometry: THREE.BufferGeometry, robe: string, stripe: string): void {
  const position = geometry.getAttribute('position');
  const colour = geometry.getAttribute('color');
  const from = new THREE.Color(robe);
  const to = new THREE.Color(stripe);
  for (const part of geometry.userData.parts as HumanPart[]) {
    if (part.part !== 'robe') continue;
    for (let i = part.start; i < part.start + part.count; i++) {
      if (!STRIPES.some((x) => Math.abs(position.getX(i) - x) < STRIPE_HALF)) continue;
      colour.setXYZ(i, (colour.getX(i) / from.r) * to.r, (colour.getY(i) / from.g) * to.g, (colour.getZ(i) / from.b) * to.b);
    }
  }
}

// One standing figure in a look, baked from the idle pose into plain meshes; feet at the origin, facing -z; null when the human did not load.
function humanFigure(variant: number): THREE.Group | null {
  const human = createHuman(humanLook(variant));
  if (!human) return null;
  const look = LOOKS[variant % SOULEYMAN_LOOKS]!;
  const idle = human.actions.get('idle');
  if (idle) {
    idle.play();
    human.mixer.update(0);
  }
  const scale = human.root.scale.x;
  human.root.scale.setScalar(1);
  human.root.updateMatrixWorld(true);
  const group = new THREE.Group();
  group.name = 'souleyman';
  const body = new THREE.Group();
  // The file's front is +Z; he faces -Z.
  body.rotation.y = Math.PI;
  body.scale.setScalar(scale);
  group.add(body);
  const vertex = new THREE.Vector3();
  for (const skinned of human.root.children.filter((child) => (child as THREE.SkinnedMesh).isSkinnedMesh) as THREE.SkinnedMesh[]) {
    skinned.skeleton.update();
    const geometry = skinned.geometry.clone();
    geometry.userData = { parts: skinned.geometry.userData.parts as HumanPart[] };
    if (look.stripe) paintStripes(geometry, look.robe, look.stripe);
    const position = geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      vertex.fromBufferAttribute(position, i);
      skinned.applyBoneTransform(i, vertex);
      position.setXYZ(i, vertex.x, vertex.y, vertex.z);
    }
    geometry.deleteAttribute('skinIndex');
    geometry.deleteAttribute('skinWeight');
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, skinned.material);
    mesh.name = skinned.name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    body.add(mesh);
  }
  if (look.head === 'headdress') {
    const cloth = headdress();
    if (cloth) {
      // The idle pose leans the head a little forward of the rest pose it was fitted to.
      const head = human.bones.head.getWorldPosition(new THREE.Vector3());
      cloth.position.x += head.x;
      cloth.position.z += head.z;
      body.add(cloth);
    }
  }
  disposeHuman(human);
  return group;
}

// A man of the given look (the game's human in a djellaba, or the procedural figure when the human did not load).
export function createSouleymanMesh(variant = 0): THREE.Group {
  return humanFigure(variant) ?? proceduralFigure();
}

// Whether the checkpoint a `checkpoint` event came from (the nearest spawn to the event's position) has Souleyman: only those greet.
export function isFigureCheckpointAt(checkpoints: readonly Checkpoint[], pos: { x: number; z: number } | undefined): boolean {
  if (!pos) return true;
  let best: Checkpoint | null = null;
  let bestGap = Infinity;
  for (const cp of checkpoints) {
    const gap = Math.hypot(cp.spawn.pos.x - pos.x, cp.spawn.pos.z - pos.z);
    if (gap < bestGap) {
      bestGap = gap;
      best = cp;
    }
  }
  return best?.figure === true;
}

// Right of each figure checkpoint's spawn heading, facing back across the road. Reads only the spawn pose; the look is the checkpoint's index % SOULEYMAN_LOOKS.
export function souleymanPlacements(checkpoints: readonly Checkpoint[]): Required<Spot>[] {
  // Checkpoint spawns sit on the road centre line.
  return checkpoints.flatMap(({ spawn, figure }, index) => {
    if (!figure) return [];
    const yaw = yawOf(spawn.rot);
    return [
      {
        x: spawn.pos.x + Math.cos(yaw) * SOULEYMAN_LATERAL,
        z: spawn.pos.z - Math.sin(yaw) * SOULEYMAN_LATERAL,
        y: spawn.pos.y,
        yaw: yaw + Math.PI / 2,
        variant: index % SOULEYMAN_LOOKS,
      },
    ];
  });
}

// Pieces that share a material may come from the model (with tangents) and from boxes (without): only the shared attributes are merged.
function mergeable(geometries: THREE.BufferGeometry[]): THREE.BufferGeometry[] {
  const common = Object.keys(geometries[0]!.attributes).filter((name) => geometries.every((geometry) => geometry.hasAttribute(name)));
  for (const geometry of geometries) for (const name of Object.keys(geometry.attributes)) if (!common.includes(name)) geometry.deleteAttribute(name);
  return geometries;
}

// One figure baked at every spot into one mesh per material.
function mergeFigures(proto: THREE.Group, spots: readonly Spot[]): THREE.Mesh[] {
  proto.updateMatrixWorld(true);
  const byMaterial = new Map<THREE.Material, THREE.Mesh[]>();
  proto.traverse((object) => {
    const piece = object as THREE.Mesh;
    if (!piece.isMesh) return;
    byMaterial.set(piece.material as THREE.Material, [...(byMaterial.get(piece.material as THREE.Material) ?? []), piece]);
  });
  const place = new THREE.Matrix4();
  const meshes: THREE.Mesh[] = [];
  for (const [material, pieces] of byMaterial) {
    const geometries: THREE.BufferGeometry[] = [];
    for (const spot of spots) {
      place.compose(new THREE.Vector3(spot.x, spot.y, spot.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), spot.yaw), new THREE.Vector3(1, 1, 1));
      for (const piece of pieces) geometries.push(piece.geometry.clone().applyMatrix4(place.clone().multiply(piece.matrixWorld)));
    }
    const merged = mergeGeometries(mergeable(geometries))!;
    for (const geometry of geometries) geometry.dispose();
    const mesh = new THREE.Mesh(merged, material);
    mesh.name = 'souleyman';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    meshes.push(mesh);
  }
  for (const pieces of byMaterial.values()) for (const piece of pieces) if (piece.geometry.userData.shared !== true) piece.geometry.dispose();
  return meshes;
}

// All placements baked into one mesh per material and look (named 'souleyman'), so the draw calls do not grow with the checkpoint count.
export function createSouleymanMeshes(placements: readonly Spot[]): THREE.Mesh[] {
  if (placements.length === 0) return [];
  // The procedural figure has one look.
  const looks = humanSources() ? SOULEYMAN_LOOKS : 1;
  const byLook = new Map<number, Spot[]>();
  for (const spot of placements) {
    const look = (spot.variant ?? 0) % looks;
    byLook.set(look, [...(byLook.get(look) ?? []), spot]);
  }
  return [...byLook].flatMap(([look, spots]) => mergeFigures(createSouleymanMesh(look), spots));
}
