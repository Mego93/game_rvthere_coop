import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createWalker } from './walker';

describe('the suitcase on the street', () => {
  it("has the colour it had in the train: Huu's is pink", () => {
    const model = () => new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.7, 0.3), new THREE.MeshStandardMaterial({ color: 0x404040 })));
    const walker = createWalker('huu', undefined, (key) => (key === 'airport.suitcaseRolling' ? model() : null));
    let colour: THREE.Color | null = null;
    walker.group.getObjectByName('suitcase')!.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) colour = (mesh.material as THREE.MeshStandardMaterial).color;
    });
    const train = new THREE.Color(0x404040).lerp(new THREE.Color(0xffffff), 0.6).multiply(new THREE.Color(0xffbfd8));
    expect(colour!.getHex()).toBe(train.getHex());
    walker.dispose();
  });
});
