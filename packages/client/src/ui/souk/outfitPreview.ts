import type { Appearance } from '@lodgy/shared';
import * as THREE from 'three';
import { createAnimator } from '../../render/humanAnimator';
import { createHuman, disposeHuman, lookFor } from '../../render/humanRig';

const WIDTH = 220;
const HEIGHT = 340;
// Radians a second.
const TURN = 0.8;

export interface OutfitPreview {
  show(appearance: Appearance): void;
  dispose(): void;
}

// The friend turning on the spot in their clothes; a blank canvas where there is no WebGL or the files did not load.
export function createOutfitPreview(canvas: HTMLCanvasElement): OutfitPreview {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  } catch {
    return { show: () => {}, dispose: () => {} };
  }
  renderer.setPixelRatio(Math.min(2, globalThis.devicePixelRatio || 1));
  renderer.setSize(WIDTH, HEIGHT, false);
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight(undefined, 2.4);
  sun.position.set(1.5, 2, 3);
  scene.add(new THREE.AmbientLight(undefined, 1.6), sun);
  const camera = new THREE.PerspectiveCamera(28, WIDTH / HEIGHT, 0.1, 20);
  camera.position.set(0, 1, 3.3);
  camera.lookAt(0, 0.84, 0);
  const stand = new THREE.Group();
  scene.add(stand);
  let shown: { dispose(): void } | null = null;
  let animate: ((seconds: number) => void) | null = null;
  let last = performance.now();
  let frame = 0;
  const draw = () => {
    frame = requestAnimationFrame(draw);
    const now = performance.now();
    const seconds = Math.min(0.1, (now - last) / 1000);
    last = now;
    stand.rotation.y += TURN * seconds;
    animate?.(seconds);
    renderer.render(scene, camera);
  };
  frame = requestAnimationFrame(draw);

  return {
    show(appearance) {
      shown?.dispose();
      shown = null;
      animate = null;
      const human = createHuman(lookFor(appearance));
      if (!human) return;
      const owned: { dispose(): void }[] = [];
      // Copies, so this context keeps no hold on what the game's figures share.
      human.root.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.geometry = mesh.geometry.clone();
        const material = (mesh.material as THREE.Material).clone();
        mesh.material = material;
        owned.push(mesh.geometry, material);
      });
      const animator = createAnimator(human);
      animator.update({ base: 'idle' }, 0);
      animate = (seconds) => animator.update({ base: 'idle' }, seconds);
      stand.add(human.root);
      shown = {
        dispose() {
          stand.remove(human.root);
          disposeHuman(human);
          for (const item of owned) item.dispose();
        },
      };
    },
    dispose() {
      cancelAnimationFrame(frame);
      shown?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
