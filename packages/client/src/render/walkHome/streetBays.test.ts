import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { bayKind, createBuilder, styleOf } from './streetBays';
import { stubDocument } from './walkFixture';
import { bayAt, bayX } from '@lodgy/shared';

beforeAll(() => vi.stubGlobal('document', stubDocument()));
afterAll(() => vi.unstubAllGlobals());

const solid = (group: THREE.Group) => group.children.find((c) => c.name.endsWith(':solid')) as THREE.Mesh;

describe('the bays', () => {
  it('hangs photos in turn in a shop window, on a poster and on a shelter', () => {
    expect([2, 4, 6, 8, 10, 12].map((i) => bayKind(i, false))).toEqual(['shop', 'poster', 'shelter', 'shop', 'poster', 'shelter']);
    expect(bayKind(3, false)).toBe(bayAt(3).kind);
    expect([bayKind(0, false), bayKind(-3, false), bayKind(7, true)]).toEqual(['metro', 'metro', 'door']);
  });

  it('gives neighbours different houses', () => {
    for (let seed = 0; seed < 5; seed++) for (let i = -10; i < 60; i++) expect(styleOf(i, seed).number).not.toBe(styleOf(i + 1, seed).number);
  });

  it('is the same every time for an index and a seed', () => {
    const builder = createBuilder();
    const positions = (i: number, seed: number) => Array.from(solid(builder.build({ index: i, seed }).group).geometry.getAttribute('position').array);
    expect(positions(5, 3)).toEqual(positions(5, 3));
    expect(positions(5, 3)).not.toEqual(positions(5, 4));
    builder.dispose();
  });

  it('gives a picture its own proportions', () => {
    const builder = createBuilder();
    for (const index of [2, 4, 6]) {
      const bay = builder.build({ index, seed: 1 });
      for (const aspect of [3 / 4, 4 / 3, 16 / 9]) {
        bay.hang(new THREE.Texture(), aspect);
        const prints = bay.group.children.filter((c) => c.name.endsWith(':print')) as THREE.Mesh[];
        expect(prints).toHaveLength(1);
        const { width, height } = (prints[0]!.geometry as THREE.PlaneGeometry).parameters;
        expect(width / height).toBeCloseTo(aspect, 5);
        expect(Math.max(width, height)).toBeGreaterThanOrEqual(2);
        expect(prints[0]!.position.y).toBeGreaterThanOrEqual(1.85);
        expect(prints[0]!.position.y).toBeLessThanOrEqual(2.3);
      }
      bay.dispose();
    }
    builder.dispose();
  });

  it('builds a bay quickly once the parts are made', () => {
    const builder = createBuilder();
    for (let i = 1; i <= 14; i++) builder.build({ index: i, seed: 1 }).dispose();
    const started = performance.now();
    for (let i = 1; i <= 14; i++) builder.build({ index: i, seed: 1 }).dispose();
    expect((performance.now() - started) / 14).toBeLessThan(60);
    builder.dispose();
  });

  it('opens its door and lights the window above', () => {
    const builder = createBuilder();
    const bay = builder.build({ index: 9, seed: 1, door: true });
    const leaves = bay.group.children.filter((c) => c.name.endsWith(':leaf'));
    expect(leaves).toHaveLength(2);
    const window = bay.group.getObjectByName('bay-9:window')!;
    expect(window.visible).toBe(false);
    bay.door(1, 1);
    expect(leaves[0]!.rotation.y).toBeCloseTo(-leaves[1]!.rotation.y);
    expect(Math.abs(leaves[0]!.rotation.y)).toBeGreaterThan(1.4);
    expect(window.visible).toBe(true);
    expect(bay.group.children.some((c) => Math.abs(new THREE.Box3().setFromObject(c).getCenter(new THREE.Vector3()).x - bayX(9)) < 1)).toBe(true);
    builder.dispose();
  });
});
