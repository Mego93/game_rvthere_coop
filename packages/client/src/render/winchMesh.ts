import { WINCH_WARN_LENGTH, type Vec3 } from '@lodgy/shared';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const HOOK_SIZE = 0.16;
const ROPE_COLOR = 0x1f2937;
const ROPE_WARN_COLOR = 0xdc2626;

export function ropeColor(distance: number): number {
  return distance >= WINCH_WARN_LENGTH ? ROPE_WARN_COLOR : ROPE_COLOR;
}

// A forged hook hanging from the rope: eye, shank and an open bend with its point, HOOK_SIZE tall.
function hookGeometry(): THREE.BufferGeometry {
  const bend = HOOK_SIZE * 0.28;
  const wire = HOOK_SIZE * 0.08;
  const eye = new THREE.TorusGeometry(HOOK_SIZE * 0.14, wire, 6, 12).translate(0, HOOK_SIZE * 0.34, 0);
  const shank = new THREE.CylinderGeometry(wire, wire, HOOK_SIZE * 0.4, 8).translate(bend, 0, 0);
  const curve = new THREE.TorusGeometry(bend, wire, 6, 16, Math.PI * 1.35).rotateZ(Math.PI * 0.65 + Math.PI).translate(0, -HOOK_SIZE * 0.2, 0);
  const geometry = mergeGeometries([eye.translate(bend, 0, 0), shank, curve])!;
  for (const part of [eye, shank, curve]) part.dispose();
  return geometry;
}

// The hook and a line for the rope; the rope's first point is the mount, its second the hook.
export function createWinchMesh(): THREE.Group {
  const group = new THREE.Group();
  const hook = new THREE.Mesh(
    hookGeometry(),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, flatShading: true, roughness: 1, metalness: 0 }),
  );
  hook.name = 'hook';
  const rope = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
    new THREE.LineBasicMaterial({ color: ROPE_COLOR }),
  );
  rope.name = 'rope';
  rope.frustumCulled = false;
  group.add(hook, rope);
  return group;
}

// The rope is drawn only when `visible`; a stowed hook sits at the mount with no rope, and is not drawn where the vehicle's model has its own.
export function placeWinchMesh(group: THREE.Group, mount: Vec3, hook: Vec3, visible: boolean, ownWinch = false): void {
  const hookMesh = group.getObjectByName('hook')!;
  const rope = group.getObjectByName('rope') as THREE.Line;
  hookMesh.position.set(hook.x, hook.y, hook.z);
  rope.visible = visible;
  hookMesh.visible = visible || !ownWinch;
  (rope.material as THREE.LineBasicMaterial).color.setHex(ropeColor(Math.hypot(hook.x - mount.x, hook.y - mount.y, hook.z - mount.z)));
  const position = rope.geometry.getAttribute('position');
  position.setXYZ(0, mount.x, mount.y, mount.z);
  position.setXYZ(1, hook.x, hook.y, hook.z);
  position.needsUpdate = true;
}

export function disposeWinchMesh(group: THREE.Group): void {
  group.traverse((node) => {
    if (!(node instanceof THREE.Mesh || node instanceof THREE.Line)) return;
    node.geometry.dispose();
    (node.material as THREE.Material).dispose();
  });
}
