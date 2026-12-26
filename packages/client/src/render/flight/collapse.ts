import * as THREE from 'three';
import { BASKET } from './shared';

// The landing: the basket goes over on its edge, resting on the sand all the way, and the cloth settles slack beside it.

// Under the basket's floor.
const GROUND = -0.2;
// The edge it goes over, away from the side the friends are set down on.
const PIVOT = -BASKET.halfX - 0.05;
// Heights in the balloon's own shape: everything above is cloth and what ends on it.
const CLOTH = 3.5;
const MOUTH = 4.1;
// Where the mouth comes to lie.
const MOUTH_X = -5.2;

const smooth = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

// A soft dark patch, thinning to nothing at its rim.
function shade(rx: number, rz: number, x: number, dark: number): THREE.BufferGeometry {
  const geometry = new THREE.RingGeometry(0.001, 1, 32, 3).rotateX(-Math.PI / 2);
  const at = geometry.getAttribute('position');
  const colours = new Float32Array(at.count * 4);
  for (let i = 0; i < at.count; i++) colours.set([1, 1, 1, dark * (1 - smooth(0.45, 1, Math.hypot(at.getX(i), at.getZ(i))))], i * 4);
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 4));
  return geometry.scale(rx, 1, rz).translate(x, 0, 0);
}

export interface Collapse {
  shadow: THREE.Group;
  // Places the balloon's holder and its body for a tip of `tip` rad, and reshapes the cloth.
  set(tip: number, landed: boolean, holder: THREE.Object3D, body: THREE.Object3D, basketY: number): void;
  dispose(): void;
}

export function createCollapse(geometry: THREE.BufferGeometry): Collapse {
  const position = geometry.getAttribute('position') as THREE.BufferAttribute;
  const normal = geometry.getAttribute('normal') as THREE.BufferAttribute;
  const rest = Float32Array.from(position.array);
  const restNormal = Float32Array.from(normal.array);
  const all = Array.from({ length: position.count }, (_, i) => i);
  const cloth = all.filter((i) => rest[i * 3 + 1]! > CLOTH);
  const basket = all.filter((i) => rest[i * 3 + 1]! <= CLOTH);

  const material = () => new THREE.MeshBasicMaterial({ color: 0x3a2014, vertexColors: true, transparent: true, depthWrite: false });
  const under = new THREE.Mesh(shade(2.2, 3, PIVOT, 0.6), material());
  under.name = 'landing-shadow';
  const spread = new THREE.Mesh(shade(11, 9, -13, 0.42), material());
  spread.name = 'cloth-shadow';
  const shadow = new THREE.Group();
  shadow.add(under, spread);
  shadow.visible = false;

  let shown = 0;
  let lift = 0;
  const reshape = (tip: number) => {
    const cos = Math.cos(tip);
    const sin = Math.sin(tip);
    let low = Infinity;
    for (const i of basket) low = Math.min(low, (rest[i * 3]! - PIVOT) * sin + rest[i * 3 + 1]! * cos);
    lift = GROUND - low;
    if (tip === 0) {
      position.array.set(rest);
      normal.array.set(restNormal);
    } else {
      const slack = smooth(0.1, 1.3, tip);
      for (const i of cloth) {
        const [x, y, z] = [rest[i * 3]!, rest[i * 3 + 1]!, rest[i * 3 + 2]!];
        // As it would be, carried round with the basket.
        const wx = PIVOT + (x - PIVOT) * cos - y * sin;
        const wy = lift + (x - PIVOT) * sin + y * cos;
        // As it lies: the neck along the sand, the upper side over the lower, both in folds.
        const along = y - MOUTH;
        const r = Math.hypot(x, z);
        const upper = Math.min(1, Math.max(0, (x / Math.max(0.5, r) + 1) / 2));
        // Long folds: short ones break on so coarse a mesh.
        const fold = 0.5 + 0.5 * Math.sin(along * 1.05 + z * 0.55 + 1.1 * Math.sin(z * 0.8));
        const lx = MOUTH_X - along * 0.92 + 0.3 * Math.sin(z * 0.9 + along * 0.4);
        const ly = GROUND + 0.02 + 0.05 * fold + upper * Math.min(1, r / 4) * (0.12 + 0.6 * fold * fold);
        const lz = z * 0.95 + 0.35 * Math.sin(along * 0.6 + x * 0.3);
        const dx = wx + (lx - wx) * slack - PIVOT;
        const dy = Math.max(GROUND + 0.02, wy + (ly - wy) * slack) - lift;
        position.setXYZ(i, PIVOT + dx * cos + dy * sin, -dx * sin + dy * cos, z + (lz - z) * slack);
      }
      geometry.computeVertexNormals();
      for (const i of basket) normal.setXYZ(i, restNormal[i * 3]!, restNormal[i * 3 + 1]!, restNormal[i * 3 + 2]!);
    }
    position.needsUpdate = true;
    normal.needsUpdate = true;
  };

  return {
    shadow,
    set(tip, landed, holder, body, basketY) {
      if (tip !== shown) {
        shown = tip;
        reshape(tip);
      }
      const level = tip === 0 ? 0 : lift;
      holder.position.set(PIVOT, basketY + level, 0);
      holder.rotation.z = tip;
      body.position.set(-PIVOT, 0, 0);
      shadow.visible = landed;
      shadow.position.y = basketY + GROUND + 0.012;
      spread.visible = tip > 0.1;
      spread.material.opacity = smooth(0.1, 1.3, tip);
    },
    dispose() {
      for (const mesh of [under, spread]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}
