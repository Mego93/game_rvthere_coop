import { corridorOf, getCourse, routeFrame } from '@lodgy/shared';
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { createMountainScenery, TOWN_LENGTH } from './mountainScenery';
import { routeDistance } from './terrain';

const course = getCourse('mountain');
corridorOf(course);
const frame = routeFrame(course);
const scenery = createMountainScenery(course);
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
    expect(scenery.group.children.length).toBeLessThanOrEqual(9);
    for (const child of scenery.group.children) expect((child as THREE.Mesh).isMesh).toBe(true);
  });

  test('keeps the cloud far from the road, so that it never hides it or what lies on it', () => {
    for (const p of points('cloud')) expect(frame.nearest(p.x, p.z).d).toBeGreaterThanOrEqual(200);
  });

  test('puts the far land, the groves and the villages beyond where anyone can go', () => {
    for (const name of ['far-land', 'olives', 'houses']) for (const p of points(name)) expect(frame.nearest(p.x, p.z).d, name).toBeGreaterThanOrEqual(100);
  });

  test('keeps the town, the junipers and the hedge off the road', () => {
    for (const p of points('junipers')) expect(frame.nearest(p.x, p.z).d).toBeGreaterThanOrEqual(30);
    for (const p of points('groves')) expect(frame.nearest(p.x, p.z).d).toBeGreaterThanOrEqual(35);
    for (const p of points('rosemary')) expect(frame.nearest(p.x, p.z).d).toBeGreaterThanOrEqual(7);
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
