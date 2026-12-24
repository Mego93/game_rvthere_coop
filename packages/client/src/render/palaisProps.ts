import * as THREE from 'three';

// One geometry of several parts, each of one colour, for a figure's material.
export function painted(parts: readonly (readonly [THREE.BufferGeometry, number])[]): THREE.BufferGeometry {
  const at: number[] = [];
  const normal: number[] = [];
  const rgb: number[] = [];
  const colour = new THREE.Color();
  for (const [geometry, tone] of parts) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    colour.setHex(tone);
    at.push(...g.getAttribute('position').array);
    normal.push(...g.getAttribute('normal').array);
    for (let i = 0; i < g.getAttribute('position').count; i++) rgb.push(colour.r, colour.g, colour.b);
    if (g !== geometry) geometry.dispose();
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
  return out;
}

// A tajine in glazed clay, its pointed lid on.
export const tajineGeometry = () => painted([
  [new THREE.CylinderGeometry(0.13, 0.095, 0.05, 18).translate(0, 0.03, 0), 0xa4481f],
  [new THREE.TorusGeometry(0.125, 0.012, 5, 18).rotateX(Math.PI / 2).translate(0, 0.055, 0), 0x2a5fa8],
  [new THREE.ConeGeometry(0.115, 0.15, 18).translate(0, 0.13, 0), 0xc25a26],
  [new THREE.SphereGeometry(0.028, 10, 6).translate(0, 0.21, 0), 0x2a5fa8],
]);

export const pizzaGeometry = () => painted([
  [new THREE.CylinderGeometry(0.15, 0.15, 0.018, 24).translate(0, 0.012, 0), 0xd9a45a],
  [new THREE.CylinderGeometry(0.128, 0.128, 0.008, 24).translate(0, 0.024, 0), 0xe8b23c],
  ...Array.from({ length: 6 }, (_, i) => [new THREE.CylinderGeometry(0.024, 0.024, 0.006, 8).translate(Math.sin(i * 1.047) * 0.075, 0.031, Math.cos(i * 1.047) * 0.075), 0xa8261c] as const),
]);

// Three tiers on a gilded board; its foot is at y = 0 and its top at CAKE_HIGH.
export const CAKE_HIGH = 0.36;
export const cakeGeometry = () => painted([
  [new THREE.CylinderGeometry(0.24, 0.24, 0.02, 28).translate(0, 0.01, 0), 0xe8c070],
  ...[[0.19, 0.11, 0.02], [0.14, 0.11, 0.13], [0.09, 0.12, 0.24]].flatMap(([r, h, y]) => [
    [new THREE.CylinderGeometry(r!, r!, h!, 28).translate(0, y! + h! / 2, 0), 0xf6ead2] as const,
    [new THREE.TorusGeometry(r!, 0.014, 5, 28).rotateX(Math.PI / 2).translate(0, y! + h!, 0), 0xc0303c] as const,
  ]),
]);
