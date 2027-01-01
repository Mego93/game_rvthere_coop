import * as THREE from 'three';

// Each friend's suitcase keeps one colour, in the train and in the street.
export const CASE_TINTS = [0xff9a85, 0x8fe0e0, 0xffdc7a, 0xb6dc93, 0xcfa5ee, 0xffbfd8];

// What a tint is laid over: the model's picture, or its colour lightened.
export const caseBase = (source: THREE.MeshStandardMaterial): THREE.Color => (source.map ? new THREE.Color(0xffffff) : source.color.clone().lerp(new THREE.Color(0xffffff), 0.6));
