import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CASE_SPOTS, IDENTITY, getCourse, vec3 } from '@lodgy/shared';
import { bootPlace, createSaturdayLook, paintCar } from './saturdayLook';

describe('the rental cars', () => {
  it('paints only the white bodywork of the one-mesh copy', () => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 1, 0.25, 0.25, 0.25], 3));
    const material = new THREE.MeshStandardMaterial({ name: 'Chassis', vertexColors: true });
    const mesh = new THREE.Mesh(geometry, material);
    paintCar(mesh, 0xff0000, []);
    expect([...mesh.geometry.getAttribute('color').array]).toEqual([1, 0, 0, 0.25, 0.25, 0.25]);
    expect([...geometry.getAttribute('color').array].slice(0, 3)).toEqual([1, 1, 1]);
  });

  it('paints the body material of the full one, not the shared one', () => {
    const material = new THREE.MeshStandardMaterial({ name: 'Chassis', color: 0x224488 });
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
    paintCar(mesh, 0xff0000, []);
    expect((mesh.material as THREE.MeshStandardMaterial).color.getHex()).toBe(0xff0000);
    expect(material.color.getHex()).toBe(0x224488);
  });
});

describe('the boot', () => {
  it('gives six suitcases six places inside the car', () => {
    const places = Array.from({ length: 6 }, (_, i) => bootPlace(i));
    expect(new Set(places.map((p) => `${p.x} ${p.y}`)).size).toBe(6);
    for (const p of places) expect(Math.abs(p.x)).toBeLessThan(0.88);
  });
});

describe('the suitcases', () => {
  const car = { pos: vec3(0, 1, 22), rot: IDENTITY };
  const friends = [{ id: 'luiz' as const, pos: vec3(0, 0, 0), yaw: 0 }];
  const seen = (object: THREE.Object3D | undefined) => {
    let at: THREE.Object3D | null = object ?? null;
    while (at && at.visible) {
      if (!at.parent) return at.name === 'saturday';
      at = at.parent;
    }
    return false;
  };

  it('stand at the beds, go in the hand, and are put away off Saturday', () => {
    const look = createSaturdayLook(getCourse('villa'));
    const luiz = () => look.group.getObjectByName('case-luiz');
    look.frame({ cases: { luiz: 'bed' }, friends, self: 'luiz', car });
    expect(seen(luiz())).toBe(true);
    expect(luiz()!.position.x).toBeCloseTo(CASE_SPOTS.luiz.x);
    look.frame({ cases: { luiz: 'hand' }, friends, self: 'luiz', car });
    expect(seen(luiz())).toBe(true);
    expect(Math.hypot(luiz()!.position.x, luiz()!.position.z)).toBeLessThan(0.7);
    look.frame({ cases: null, friends, self: 'luiz', car });
    expect(seen(luiz())).toBe(false);
  });
});
