import * as THREE from 'three';

const HELD = 60;
const EASE = 5;

// 1 while the friends are still the worse for last night, falling to 0 at a minute into the day.
export const slumpAt = (secondsIntoDay: number): number => Math.min(1, Math.max(0, (HELD - secondsIntoDay) / EASE));

// Forward bend of each bone in radians at full slump.
const BENDS: readonly (readonly [string, number])[] = [['spine_01', 0.26], ['neck_01', 0.3], ['Head', 0.18]];
const X = new THREE.Vector3(1, 0, 0);
const turn = new THREE.Quaternion();
const written = new WeakMap<THREE.Object3D, { base: THREE.Quaternion; bent: THREE.Quaternion }>();

// Call after the figure's animation each frame; it changes only how the figure is drawn.
export function applySlump(figure: THREE.Object3D, amount: number): void {
  for (const [name, bend] of BENDS) {
    const bone = figure.getObjectByName(name);
    if (!bone) continue;
    let state = written.get(bone);
    if (!state) written.set(bone, (state = { base: bone.quaternion.clone(), bent: bone.quaternion.clone() }));
    // The animator only writes a bone whose value changed, so last frame's bend may still be on it.
    if (!bone.quaternion.equals(state.bent)) state.base.copy(bone.quaternion);
    bone.quaternion.copy(state.base).multiply(turn.setFromAxisAngle(X, bend * amount));
    state.bent.copy(bone.quaternion);
  }
}
