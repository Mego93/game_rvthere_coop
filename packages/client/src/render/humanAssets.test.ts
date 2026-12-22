import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';

const ROOT = join(import.meta.dirname, '../../../..');
const FOLDER = join(ROOT, 'packages/client/public/models/characters');
const BODY = join(FOLDER, 'human.glb');
const CLIPS = join(FOLDER, 'human-clips.glb');

const BONES = [
  'root', 'pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head',
  ...['l', 'r'].flatMap((side) => [
    'clavicle', 'upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot', 'ball',
    ...['index', 'middle', 'pinky', 'ring', 'thumb'].flatMap((finger) => [`${finger}_01`, `${finger}_02`, `${finger}_03`]),
  ].map((bone) => `${bone}_${side}`)),
];
const MESHES = [
  'body', 'trousers', 'shoes',
  ...['halfzip', 'jacket', 'sweater', 'cardigan', 'hoodie', 'tee', 'sweatshirt', 'suit'].map((outfit) => `outfit-${outfit}`),
  'hair-short', 'hair-wavy', 'hair-swept', 'hair-long', 'beard', 'moustache',
  'glasses-round', 'hat-cap', 'hat-fez', 'hat-beanie', 'bandana', 'robe', 'turban', 'hood',
];
const MATERIALS = ['skin', 'face', 'top', 'under', 'trim', 'hair'];
const CLIP_NAMES = [
  'idle', 'walk', 'jog', 'sprint', 'jumpStart', 'jumpLoop', 'jumpLand', 'crouchIdle', 'crouchWalk', 'slide', 'sit', 'drive',
  'carry', 'carryIdle', 'aim', 'shoot', 'melee', 'knockback', 'lie', 'getUp', 'death', 'kneelFix', 'consume', 'dance', 'golfSwing',
];

interface Gltf {
  nodes: { name?: string; mesh?: number; skin?: number; translation?: number[] }[];
  meshes?: { name?: string; primitives: { material: number }[] }[];
  materials?: { name: string }[];
  skins?: { joints: number[] }[];
  animations?: { name: string; channels: { sampler: number; target: { node: number; path: string } }[]; samplers: { output: number }[] }[];
  accessors: { bufferView: number; byteOffset?: number; count: number }[];
  bufferViews: { byteOffset?: number; byteStride?: number }[];
}

function readGlb(path: string): { json: Gltf; bin: Buffer } {
  const file = readFileSync(path);
  const length = file.readUInt32LE(12);
  return { json: JSON.parse(file.subarray(20, 20 + length).toString('utf8')) as Gltf, bin: file.subarray(28 + length) };
}

const nodeNames = (json: Gltf) => json.nodes.map((node) => node.name);

test('every bone is in both files', () => {
  for (const path of [BODY, CLIPS]) {
    const names = nodeNames(readGlb(path).json);
    expect(BONES.filter((bone) => !names.includes(bone))).toEqual([]);
  }
});

test('every mesh and material is in human.glb, skinned to one skeleton', () => {
  const { json } = readGlb(BODY);
  const meshNodes = json.nodes.filter((node) => node.mesh !== undefined);
  expect(MESHES.filter((name) => !meshNodes.some((node) => node.name === name))).toEqual([]);
  expect(meshNodes.filter((node) => node.skin !== 0)).toEqual([]);
  expect(json.skins).toHaveLength(1);
  const materials = json.materials!.map((material) => material.name);
  expect(MATERIALS.filter((name) => !materials.includes(name))).toEqual([]);
  const body = json.meshes![meshNodes.find((node) => node.name === 'body')!.mesh!]!;
  expect(body.primitives.map((primitive) => materials[primitive.material]).sort()).toEqual(['face', 'hair', 'skin']);
});

test('every clip is in human-clips.glb and nothing else is', () => {
  const { json } = readGlb(CLIPS);
  expect(json.animations!.map((clip) => clip.name).sort()).toEqual([...CLIP_NAMES].sort());
  expect(json.meshes ?? []).toEqual([]);
});

test('no clip moves the root by more than 5 cm', () => {
  const { json, bin } = readGlb(CLIPS);
  const root = json.nodes.findIndex((node) => node.name === 'root');
  const rest = json.nodes[root]!.translation ?? [0, 0, 0];
  for (const clip of json.animations!) {
    for (const channel of clip.channels) {
      if (channel.target.node !== root || channel.target.path !== 'translation') continue;
      const accessor = json.accessors[clip.samplers[channel.sampler]!.output]!;
      const view = json.bufferViews[accessor.bufferView]!;
      const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
      for (let key = 0; key < accessor.count; key++) {
        const at = start + key * (view.byteStride ?? 12);
        const moved = Math.hypot(...[0, 1, 2].map((axis) => bin.readFloatLE(at + axis * 4) - rest[axis]!));
        expect(moved, clip.name).toBeLessThanOrEqual(0.05);
      }
    }
  }
});

test('the two files are within 3 MB', () => {
  expect(statSync(BODY).size + statSync(CLIPS).size).toBeLessThanOrEqual(3 * 1024 * 1024);
});

test('the sources are credited in all three places', () => {
  for (const path of [join(ROOT, 'CREDITS.md'), join(ROOT, 'packages/client/public/CREDITS.md'), join(FOLDER, 'License.txt')]) {
    expect(existsSync(path), path).toBe(true);
    const text = readFileSync(path, 'utf8');
    for (const source of ['human.glb', 'human-clips.glb', 'MakeHuman', 'Universal Animation Library']) expect(text, path).toContain(source);
  }
});
