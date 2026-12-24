import { corridorOf, getCourse, routeFrame, TOWN_LENGTH } from '@lodgy/shared';
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { createMountainScenery } from './mountainScenery';
import { routeDistance } from './terrain';

const course = getCourse('mountain');
corridorOf(course);
const frame = routeFrame(course);
// Stands in for the kit's far models, which the tests do not load.
const card = () => new THREE.Mesh(new THREE.PlaneGeometry(4, 4).translate(0, 2, 0), new THREE.MeshBasicMaterial());
const scenery = createMountainScenery(course, { model: card });
const named = (name: string) => scenery.group.getObjectByName(name) as THREE.Mesh;

function points(name: string): THREE.Vector3[] {
  const mesh = named(name);
  if (mesh instanceof THREE.InstancedMesh) {
    const matrix = new THREE.Matrix4();
    return Array.from({ length: mesh.count }, (_, i) => {
      mesh.getMatrixAt(i, matrix);
      return new THREE.Vector3().setFromMatrixPosition(matrix);
    });
  }
  const at = mesh.geometry.getAttribute('position');
  return Array.from({ length: at.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(at as THREE.BufferAttribute, i));
}

describe('the scenery of the mountain', () => {
  test('is a handful of meshes, so a handful of draw calls', () => {
    expect(scenery.group.children.length).toBeLessThanOrEqual(16);
    for (const child of scenery.group.children) expect((child as THREE.Mesh).isMesh).toBe(true);
  });

  test('keeps the cloud far from the road, so that it never hides it or what lies on it', () => {
    for (const p of points('cloud')) expect(frame.nearest(p.x, p.z).d).toBeGreaterThanOrEqual(200);
  });

  test('puts the far land, its trees and its villages beyond where anyone can go', () => {
    for (const name of ['far-land', 'olives', 'poplars', 'pines', 'houses']) {
      expect(points(name).length, name).toBeGreaterThan(0);
      for (const p of points(name)) expect(frame.nearest(p.x, p.z).d, name).toBeGreaterThanOrEqual(99);
    }
  });

  test('keeps what stands at the town off the road', () => {
    // Mud and paving lie flat at the edge; everything that stands keeps clear of the 10 m road.
    for (const p of points('town')) {
      const hit = frame.nearest(p.x, p.z);
      expect(hit.along).toBeLessThan(TOWN_LENGTH + 20);
      // Wires cross overhead.
      if (p.y > routeDistance(course, p.x, p.z).y + 5) continue;
      expect(hit.d, `${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)} along ${hit.along.toFixed(0)}`).toBeGreaterThanOrEqual(4.9);
    }
  });

  test('clouds thicken in rain', () => {
    const material = named('cloud').material as THREE.MeshBasicMaterial;
    for (let i = 0; i < 300; i++) scenery.update(false, 0.05);
    const clear = material.opacity;
    for (let i = 0; i < 300; i++) scenery.update(true, 0.05);
    expect(material.opacity).toBeGreaterThan(clear);
  });
});
