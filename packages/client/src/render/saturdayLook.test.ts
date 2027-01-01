import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CASE_SPOTS, IDENTITY, VILLA_SOLIDS, getCourse, vec3 } from '@lodgy/shared';
import { carPieces } from './saturdayBay';
import { bootPlace, createSaturdayLook } from './saturdayLook';

describe('the rental cars', () => {
  const colours = (material: THREE.Material, vertex?: number[]) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Array(9).fill(0), 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(9).fill(0), 3));
    if (vertex) geometry.setAttribute('color', new THREE.Float32BufferAttribute(vertex, 3));
    const [out] = carPieces(new THREE.Mesh(geometry, material), 0xff0000);
    return [...out!.getAttribute('color').array].map((v) => Math.round(v * 100) / 100);
  };

  it('paints the bodywork of a traffic car and leaves its trim', () => {
    const material = new THREE.MeshStandardMaterial({ name: 'paint', vertexColors: true });
    expect(colours(material, [0.8, 0.8, 0.8, 0, 0, 0, 1, 1, 1])).toEqual([1, 0, 0, 0, 0, 0, 1, 1, 1]);
  });

  it('paints the Lodgy’s paintwork and keeps its other materials’ own colours', () => {
    expect(colours(new THREE.MeshStandardMaterial({ name: 'Paint', color: 0x224488 }))).toEqual([1, 0, 0, 1, 0, 0, 1, 0, 0]);
    expect(colours(new THREE.MeshStandardMaterial({ name: 'wheel.0', color: 0x000000 }))).toEqual(new Array(9).fill(0));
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

describe('what a suitcase costs to draw', () => {
  const car = { pos: vec3(10, 1, 20), rot: IDENTITY };
  const look = createSaturdayLook(getCourse('villa'));
  const meshes = () => {
    const found: THREE.Mesh[] = [];
    look.group.traverseVisible((object) => {
      if ((object as THREE.Mesh).isMesh && object.name !== 'pouffes') found.push(object as THREE.Mesh);
    });
    return found;
  };

  it('is one draw for all six, wherever they are', () => {
    look.frame({ cases: { luiz: 'bed', huu: 'car', sounile: 'hand' }, friends: [{ id: 'sounile', pos: vec3(0, 0, 0), yaw: 0 }], self: 'luiz', car });
    expect(meshes()).toHaveLength(1);
    const huu = look.group.getObjectByName('case-huu')!;
    expect(huu.scale.x).toBe(1);
    expect(Math.hypot(huu.position.x - 10, huu.position.z - 20)).toBeLessThan(2.5);
    // One that is not to be seen is shrunk to nothing.
    expect(look.group.getObjectByName('case-rafael')!.scale.x).toBe(0);
    look.frame({ cases: null, friends: [], self: 'luiz', car });
    expect(meshes()).toHaveLength(0);
  });
});

describe('where the open suitcases lay', () => {
  it('has pouffes as large as what one stands on there', () => {
    const look = createSaturdayLook(getCourse('villa'));
    const mesh = look.group.getObjectByName('pouffes') as THREE.InstancedMesh;
    mesh.geometry.computeBoundingBox();
    const { min, max } = mesh.geometry.boundingBox!;
    const solid = VILLA_SOLIDS.find((s) => s.key === 'villa.suitcase')!;
    expect(min.y).toBeCloseTo(0, 2);
    expect(max.y).toBeCloseTo(solid.h, 2);
    expect(max.x - min.x).toBeCloseTo(solid.w, 2);
    expect(max.z - min.z).toBeCloseTo(solid.d, 2);
  });
});
