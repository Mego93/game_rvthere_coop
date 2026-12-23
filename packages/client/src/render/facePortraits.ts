import type { Appearance } from '@lodgy/shared';
import * as THREE from 'three';
import { createAnimator } from './humanAnimator';
import { createHuman, disposeHuman, lookFor, type HumanLook } from './humanRig';

export const PORTRAIT_SIZE = 128;
// Metres above the head bone to the middle of the picture, and the height the picture covers.
const HEAD_LIFT = 0.04;
const FRAME_HEIGHT = 0.3;
const FOV = 24;

const cache = new Map<string, string | null>();
// Asked every frame for the same appearance objects, which spares working out the look again.
const byAppearance = new WeakMap<Appearance, string>();

// One temporary renderer draws every picture asked for in the same task, then its context is given back.
let studio: THREE.WebGLRenderer | null = null;

function studioRenderer(): THREE.WebGLRenderer {
  if (studio) return studio;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(PORTRAIT_SIZE, PORTRAIT_SIZE, false);
  studio = renderer;
  setTimeout(() => {
    renderer.dispose();
    renderer.forceContextLoss();
    studio = null;
  }, 0);
  return renderer;
}

function draw(look: HumanLook): string | null {
  const human = createHuman(look);
  if (!human) return null;
  const owned: { dispose(): void }[] = [];
  // The figures share geometry and materials; copies keep this context from holding on to them.
  human.root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry = mesh.geometry.clone();
    const material = (mesh.material as THREE.Material).clone();
    mesh.material = material;
    owned.push(mesh.geometry, material);
  });
  try {
    createAnimator(human).update({ base: 'idle' }, 0);
    const scene = new THREE.Scene();
    scene.add(human.root);
    const sun = new THREE.DirectionalLight(undefined, 2.6);
    sun.position.set(1.5, 2, 3);
    scene.add(new THREE.AmbientLight(undefined, 1.6), sun);
    scene.updateMatrixWorld(true);
    const head = human.bones.head.getWorldPosition(new THREE.Vector3());
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 10);
    const distance = FRAME_HEIGHT / 2 / Math.tan((FOV * Math.PI) / 360);
    camera.position.set(head.x + distance * 0.2, head.y + HEAD_LIFT, head.z + distance);
    camera.lookAt(head.x, head.y + HEAD_LIFT, head.z);
    const renderer = studioRenderer();
    renderer.render(scene, camera);
    return renderer.domElement.toDataURL('image/png');
  } finally {
    disposeHuman(human);
    for (const item of owned) item.dispose();
  }
}

// A friend's own human from the shoulders up, drawn once per look; null while the files are not in, or without WebGL.
export function facePortrait(appearance: Appearance): string | null {
  const known = byAppearance.get(appearance);
  if (known !== undefined) return known;
  const url = lookPortrait(appearance);
  if (url !== null) byAppearance.set(appearance, url);
  return url;
}

function lookPortrait(appearance: Appearance): string | null {
  const look = lookFor(appearance);
  const key = JSON.stringify(look);
  const found = cache.get(key);
  if (found !== undefined) return found;
  try {
    const url = draw(look);
    if (url !== null) cache.set(key, url);
    return url;
  } catch (error) {
    console.warn('no portrait', error);
    cache.set(key, null);
    return null;
  }
}
