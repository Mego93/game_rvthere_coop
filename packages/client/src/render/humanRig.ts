import { CHARACTER_IDS, OUTFIT_COLOURS, type Appearance, type OutfitPick } from '@lodgy/shared';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CHARACTER_LOOKS, SKIN_TONES, type FacialStyle, type HairStyle, type Outfit } from './characterLooks';
import type { HumanBone } from './humanAnimator';
import { HUMAN_SCALE, type ClipName } from './humanMotion';
import { humanSources, type HumanSources } from './models';

export const HUMAN_BONES: Readonly<Record<HumanBone, string>> = {
  hips: 'pelvis',
  spine: 'spine_01',
  neck: 'neck_01',
  head: 'Head',
  handRight: 'hand_r',
  handLeft: 'hand_l',
  upperArmLeft: 'upperarm_l',
  upperArmRight: 'upperarm_r',
  lowerArmLeft: 'lowerarm_l',
  lowerArmRight: 'lowerarm_r',
};

export type OutfitKey = Outfit | 'sweatshirt' | 'suit';
export type HatKey = 'none' | 'cap' | 'fez' | 'beanie' | 'turban' | 'hood';

// Colours are `#rrggbb`. A `robe` colour replaces the outfit and the trousers.
export interface HumanLook {
  skin: string;
  top: string;
  under?: string;
  trim?: string;
  trousers: string;
  shoes: string;
  hair: { style: HairStyle; colour: string };
  facial: FacialStyle;
  outfit: OutfitKey;
  glasses: 'none' | 'round';
  hat: HatKey;
  bandana?: string;
  robe?: string;
  // Which of the six faces, 0..5.
  face: number;
  // Stripes on the shirt, the trousers or both: Friday's pyjamas.
  pyjama?: { top: boolean; trousers: boolean };
}

export interface Human {
  root: THREE.Group;
  bones: Record<HumanBone, THREE.Bone>;
  mixer: THREE.AnimationMixer;
  actions: Map<ClipName, THREE.AnimationAction>;
}

// What one merged mesh holds, in `geometry.userData.parts`: the vertices `start`..`start + count` belong to one part in one colour.
export interface HumanPart {
  part: string;
  material: string;
  colour: string;
  start: number;
  count: number;
}

export const SHOES = '#2b2624';
export const HAT_COLOURS: Readonly<Record<Exclude<HatKey, 'none'>, string>> = { cap: '#2f5d8a', fez: '#a8322d', beanie: '#16161a', turban: '#f6f3ea', hood: '#4f341d' };
const GLASSES = '#101014';
const WHITE = '#e8e6df';
const SWEATSHIRT = '#8a8f98';
const SUIT = '#2b2f3a';
// The accent of each outfit that has no `trim` of its own in the friend's look.
const TRIMS: Partial<Record<OutfitKey, string>> = { halfzip: '#9a9aa2', hoodie: '#8e8e98', sweatshirt: '#767b84', suit: '#14141a' };

// The tailor's clothes as the figure wears them: the blazer with its tie, the bomber open over the shirt, the dinner jacket with a satin edge.
const JACKET_CUTS: Readonly<Record<string, { outfit: OutfitKey; trim?: string }>> = { blazer: { outfit: 'suit', trim: '#2a2a33' }, bomber: { outfit: 'jacket' }, velvet: { outfit: 'cardigan', trim: '#0d0d10' } };
const SHIRTS: Readonly<Record<string, string>> = { oxford: '#b9cdea', linen: '#dfd0a8', silk: '#f4d9d6' };
const CHINOS = '#a8895c';

// A shade darker, for trousers cut from the jacket's cloth.
const darker = (hex: string) => `#${[1, 3, 5].map((at) => Math.round(parseInt(hex.slice(at, at + 2), 16) * 0.75).toString(16).padStart(2, '0')).join('')}`;

export function outfitClothes(pick: OutfitPick): Pick<HumanLook, 'outfit' | 'top' | 'under' | 'trim' | 'trousers'> {
  const cloth = OUTFIT_COLOURS.find((entry) => entry.id === pick.colour)?.hex ?? SUIT;
  const cut = JACKET_CUTS[pick.jacket] ?? JACKET_CUTS['blazer']!;
  return { ...cut, top: cloth, under: SHIRTS[pick.shirt] ?? WHITE, trousers: pick.trousers === 'tailored' ? darker(cloth) : CHINOS };
}

export function lookFor(appearance: Appearance): HumanLook {
  const look = CHARACTER_LOOKS[appearance.characterId];
  const outfit: OutfitKey = appearance.top === 'default' ? look.outfit : appearance.top;
  const top = appearance.top === 'sweatshirt' ? SWEATSHIRT : appearance.top === 'suit' ? SUIT : look.top;
  const under = appearance.top === 'suit' ? WHITE : appearance.top === 'default' ? (look.under ?? (outfit === 'cardigan' ? WHITE : undefined)) : undefined;
  const trim = (appearance.top === 'default' ? look.trim : undefined) ?? TRIMS[outfit];
  return {
    skin: appearance.skin === 'default' ? look.skin : SKIN_TONES[appearance.skin],
    top,
    ...(under === undefined ? {} : { under }),
    ...(trim === undefined ? {} : { trim }),
    trousers: look.trousers,
    shoes: SHOES,
    hair: { ...look.hair },
    facial: look.facial,
    outfit,
    glasses: appearance.glasses === 'default' ? look.glasses : appearance.glasses,
    hat: appearance.hat,
    face: CHARACTER_IDS.indexOf(appearance.characterId),
    ...(appearance.outfit === undefined ? {} : dressed(appearance.outfit)),
  };
}

// The bomber has no edge of its own, so the friend's must not stay.
function dressed(pick: OutfitPick): Partial<HumanLook> {
  return { trim: undefined, ...outfitClothes(pick) };
}

// The part's colour per material of the file, or null to leave the part out. `detail` parts are the small ones that need no shadow.
interface Chosen {
  part: string;
  detail?: boolean;
  colour: (material: string) => string;
}

function chosenParts(look: HumanLook): Chosen[] {
  const plain = (part: string, colour: string, detail = false): Chosen => ({ part, detail, colour: () => colour });
  const parts: Chosen[] = [
    { part: 'body', colour: (material) => (material === 'skin' ? look.skin : material === 'face' ? '#ffffff' : look.hair.colour) },
    plain('shoes', look.shoes),
  ];
  if (look.robe !== undefined) parts.push(plain('robe', look.robe));
  else {
    parts.push(plain('trousers', look.trousers));
    parts.push({ part: `outfit-${look.outfit}`, colour: (material) => (material === 'top' ? look.top : material === 'under' ? (look.under ?? WHITE) : (look.trim ?? look.top)) });
  }
  if (look.hair.style !== 'bald') parts.push(plain(`hair-${look.hair.style}`, look.hair.colour, true));
  if (look.facial !== 'none') parts.push(plain(look.facial, look.hair.colour, true));
  if (look.glasses === 'round') parts.push(plain('glasses-round', GLASSES, true));
  if (look.hat === 'turban' || look.hat === 'hood') parts.push(plain(look.hat, HAT_COLOURS[look.hat]));
  else if (look.hat !== 'none') parts.push(plain(`hat-${look.hat}`, HAT_COLOURS[look.hat]));
  if (look.bandana !== undefined) parts.push(plain('bandana', look.bandana));
  return parts;
}

// One primitive with the face and hat morphs applied and its material colour multiplied into its shading.
function bake(mesh: THREE.SkinnedMesh, look: HumanLook, colour: string, striped: boolean): THREE.BufferGeometry {
  const source = mesh.geometry;
  const count = source.getAttribute('position').count;
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  const rgb = new Float32Array(count * 3);
  const skinIndex = new Uint16Array(count * 4);
  const skinWeight = new Float32Array(count * 4);
  const at = source.getAttribute('position');
  const facing = source.getAttribute('normal');
  const shade = source.getAttribute('color');
  const joints = source.getAttribute('skinIndex');
  const weights = source.getAttribute('skinWeight');
  const morphs: THREE.BufferAttribute[] = [];
  const morph = (name: string, shown: boolean) => {
    const index = mesh.morphTargetDictionary?.[name];
    const target = index === undefined ? undefined : source.morphAttributes.position?.[index];
    if (shown && target) morphs.push(target as THREE.BufferAttribute);
  };
  morph(`face${look.face}`, true);
  morph('hat', look.hat !== 'none');
  const tint = new THREE.Color(colour);
  for (let i = 0; i < count; i++) {
    let [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    for (const delta of morphs) {
      x += delta.getX(i);
      y += delta.getY(i);
      z += delta.getZ(i);
    }
    position.set([x, y, z], i * 3);
    normal.set([facing.getX(i), facing.getY(i), facing.getZ(i)], i * 3);
    rgb.set([tint.r * (shade?.getX(i) ?? 1), tint.g * (shade?.getY(i) ?? 1), tint.b * (shade?.getZ(i) ?? 1)], i * 3);
    skinIndex.set([joints.getX(i), joints.getY(i), joints.getZ(i), joints.getW(i)], i * 4);
    skinWeight.set([weights.getX(i), weights.getY(i), weights.getZ(i), weights.getW(i)], i * 4);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(position, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  out.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
  out.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
  out.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));
  out.setAttribute('stripe', new THREE.BufferAttribute(new Float32Array(count).fill(striped ? 1 : 0), 1));
  out.setIndex(Array.from(source.index!.array));
  return out;
}

// The skinned primitives of a named part: the file's node is one mesh, or a group of one mesh per material.
function primitives(body: THREE.Object3D, part: string): THREE.SkinnedMesh[] {
  const node = body.children.find((child) => child.name === part);
  if (!node) return [];
  return ((node as THREE.SkinnedMesh).isSkinnedMesh ? [node] : node.children) as THREE.SkinnedMesh[];
}

function mergeParts(body: THREE.Object3D, look: HumanLook, chosen: readonly Chosen[], wanted: (part: Chosen, material: string) => boolean): THREE.BufferGeometry | null {
  const pieces: THREE.BufferGeometry[] = [];
  const parts: HumanPart[] = [];
  let start = 0;
  for (const entry of chosen) {
    for (const mesh of primitives(body, entry.part)) {
      const material = (mesh.material as THREE.Material).name;
      if (!wanted(entry, material)) continue;
      const colour = entry.colour(material);
      const striped = entry.part === 'trousers' ? look.pyjama?.trousers === true : entry.part.startsWith('outfit-') && look.pyjama?.top === true;
      const piece = bake(mesh, look, colour, striped);
      const count = piece.getAttribute('position').count;
      pieces.push(piece);
      parts.push({ part: entry.part, material, colour, start, count });
      start += count;
    }
  }
  if (pieces.length === 0) return null;
  const merged = mergeGeometries(pieces)!;
  for (const piece of pieces) piece.dispose();
  merged.userData = { shared: true, parts };
  return merged;
}

// Geometry is made once per look and shared by every figure that wears it.
const geometries = new WeakMap<HumanSources, Map<string, { solid: THREE.BufferGeometry | null; detail: THREE.BufferGeometry | null }>>();

function geometryFor(sources: HumanSources, look: HumanLook, whole: boolean) {
  let cache = geometries.get(sources);
  if (!cache) geometries.set(sources, (cache = new Map()));
  const key = `${whole ? 'whole' : ''}${JSON.stringify(look)}`;
  let found = cache.get(key);
  if (!found) {
    const chosen = chosenParts(look);
    // The eyes and brows go with the small parts, the skin with the clothes.
    const small = (entry: Chosen, material: string) => entry.detail === true || (entry.part === 'body' && material !== 'skin');
    found = whole
      ? { solid: mergeParts(sources.body, look, chosen, () => true), detail: null }
      : { solid: mergeParts(sources.body, look, chosen, (entry, material) => !small(entry, material)), detail: mergeParts(sources.body, look, chosen, small) };
    cache.set(key, found);
  }
  return found;
}

// One material for every figure: the colours are in the vertices.
const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0, side: THREE.DoubleSide });
// Both sides are drawn, but shadows come from back faces only, which keeps a body from striping itself.
material.shadowSide = THREE.BackSide;
material.userData.shared = true;
// The most direct light a figure takes, as a share of its own colour: the night light stands inside the friend it follows.
export const FIGURE_LIGHT_LIMIT = 0.65;
material.onBeforeCompile = (shader) => {
  // Pyjama stripes are cut in the rest pose, so they move with the cloth.
  shader.vertexShader = `attribute float stripe;\nvarying float vStripe;\nvarying float vAcross;\n${(shader.vertexShader ?? '').replace('#include <begin_vertex>', '#include <begin_vertex>\nvStripe = stripe;\nvAcross = position.x;')}`;
  shader.fragmentShader = `varying float vStripe;\nvarying float vAcross;\n${shader.fragmentShader}`.replace(
    '#include <color_fragment>',
    '#include <color_fragment>\nif (vStripe > 0.5) diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.42, step(0.62, fract(vAcross * 24.0)));',
  );
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <lights_fragment_end>',
    `#include <lights_fragment_end>
reflectedLight.directDiffuse = min( reflectedLight.directDiffuse, material.diffuseColor * ${FIGURE_LIGHT_LIMIT} );
reflectedLight.directSpecular = min( reflectedLight.directSpecular, material.diffuseColor * 0.03 + 0.003 );`,
  );
};
material.customProgramCacheKey = () => 'figure';
export const figureMaterial = (): THREE.MeshStandardMaterial => material;

// Metres, in the file's frame: around any pose of any clip, so a figure lying down or sliding is not culled.
const BOUNDS = new THREE.Sphere(new THREE.Vector3(0, 0.8, 0), 2);

let lite = false;
// Phones: the small parts cast no shadow and distant figures animate less often.
export function setLiteHumans(value: boolean): void {
  lite = value;
}

export const liteHumans = (): boolean => lite;

// Hangs a model on a bone at a place given in the file's frame (+Z front, metres) for the rest pose; call before the first animation.
export function attachToBone(human: Human, bone: THREE.Bone, model: THREE.Object3D, at: THREE.Vector3, scale: THREE.Vector3 = new THREE.Vector3(1, 1, 1)): THREE.Group {
  human.root.updateWorldMatrix(true, true);
  const inFigure = human.root.matrixWorld.clone().invert().multiply(bone.matrixWorld);
  const wanted = new THREE.Matrix4().compose(at, new THREE.Quaternion(), scale);
  const wrapper = new THREE.Group();
  inFigure.invert().multiply(wanted).decompose(wrapper.position, wrapper.quaternion, wrapper.scale);
  wrapper.add(model);
  bone.add(wrapper);
  return wrapper;
}

export const FAR_DISTANCE = 40;
const FAR_EVERY = 3;

// The seconds to animate by this frame, or null to hold the pose: on phones a figure more than 40 m away moves every third frame.
export function createFigureClock(): (seconds: number, distance: number) => number | null {
  let frames = 0;
  let owed = 0;
  return (seconds, distance) => {
    owed += seconds;
    if (lite && distance > FAR_DISTANCE && ++frames < FAR_EVERY) return null;
    const passed = owed;
    frames = 0;
    owed = 0;
    return passed;
  };
}

const skeletons = new WeakMap<Human, THREE.Skeleton>();

// A figure with its own skeleton in the rest pose, facing +Z, drawn at the player's height; null when a file did not load.
// `whole` is for crowds: one mesh that casts no shadow, so one draw call a figure.
export function createHuman(look: HumanLook, opts: { whole?: boolean } = {}): Human | null {
  const whole = opts.whole === true;
  const sources = humanSources();
  if (!sources) return null;
  const source = primitives(sources.body, 'shoes')[0];
  const rootBone = sources.body.getObjectByName('root');
  if (!source || !rootBone) return null;
  const cloned = rootBone.clone(true);
  const byName = new Map<string, THREE.Bone>();
  cloned.traverse((node) => byName.set(node.name, node as THREE.Bone));
  const skeleton = new THREE.Skeleton(source.skeleton.bones.map((bone) => byName.get(bone.name)!), source.skeleton.boneInverses);
  const root = new THREE.Group();
  root.add(cloned);
  const { solid, detail } = geometryFor(sources, look, whole);
  for (const [name, geometry, shadow] of [['solid', solid, !whole], ['detail', detail, !lite]] as const) {
    if (!geometry) continue;
    const mesh = new THREE.SkinnedMesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.bind(skeleton, new THREE.Matrix4());
    mesh.boundingSphere = BOUNDS.clone();
    root.add(mesh);
  }
  root.scale.setScalar(HUMAN_SCALE);
  const bones = Object.fromEntries(Object.entries(HUMAN_BONES).map(([key, name]) => [key, byName.get(name)!])) as Record<HumanBone, THREE.Bone>;
  const mixer = new THREE.AnimationMixer(root);
  const actions = new Map<ClipName, THREE.AnimationAction>(sources.clips.map((clip) => [clip.name as ClipName, mixer.clipAction(clip)]));
  const human: Human = { root, bones, mixer, actions };
  skeletons.set(human, skeleton);
  return human;
}

// Frees what one figure owns; the geometry and the material are shared.
export function disposeHuman(human: Human): void {
  human.mixer.stopAllAction();
  human.mixer.uncacheRoot(human.root);
  skeletons.get(human)?.dispose();
}

export interface HandPose {
  // Relative to the figure in the file's frame (+Z front, metres).
  position: THREE.Vector3;
  rotation: THREE.Quaternion;
}

const hands = new WeakMap<HumanSources, Map<string, HandPose>>();

// Where the right hand is at a moment of a clip; held items are set in the hand by it.
export function posedHand(clip: ClipName, seconds: number): HandPose | null {
  const sources = humanSources();
  if (!sources) return null;
  let cache = hands.get(sources);
  if (!cache) hands.set(sources, (cache = new Map()));
  const key = `${clip}@${seconds}`;
  let found = cache.get(key);
  if (!found) {
    const root = sources.body.getObjectByName('root')!.clone(true);
    const figure = new THREE.Group().add(root);
    const posed = sources.clips.find((candidate) => candidate.name === clip);
    if (posed) {
      const mixer = new THREE.AnimationMixer(figure);
      mixer.clipAction(posed).play().time = seconds;
      mixer.update(0);
    }
    figure.updateMatrixWorld(true);
    const hand = figure.getObjectByName(HUMAN_BONES.handRight)!;
    found = { position: hand.getWorldPosition(new THREE.Vector3()), rotation: hand.getWorldQuaternion(new THREE.Quaternion()) };
    cache.set(key, found);
  }
  return found;
}
