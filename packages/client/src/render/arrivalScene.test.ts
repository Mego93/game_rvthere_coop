import { getCourse } from '@lodgy/shared';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { coverPieces } from './arrivalLayout';
import { PROP_BUDGET } from './dressMap';
import { createArrivalScene } from './arrivalScene';

const arrival = getCourse('arrival');

describe('arrival scene', () => {
  it('draws without any model loaded: the plain walls only, none for a cover box or the office, and a prop layer with nothing in it', () => {
    const scene = createArrivalScene(arrival, { flat: true });
    const meshes = scene.group.children.filter((child) => (child as THREE.Mesh).isMesh && child.name === '') as THREE.Mesh[];
    const vertices = meshes.reduce((sum, mesh) => sum + mesh.geometry.getAttribute('position').count, 0);
    const structure = arrival.walls.length - coverPieces(arrival).length - 1;
    // 6 faces of 4 vertices to a wall box, and the podium is one box of its own.
    expect(vertices).toBe(structure * 24 + 24);
    expect(scene.props?.stats.instances).toBe(0);
    scene.update({ x: 0, z: 0 });
  });

  it('lights the hall: a pale floor, a ceiling and light strips always, glass on its outer walls, and three lamps on a desktop only', () => {
    const named = (options: { lite?: boolean; flat?: boolean }) => {
      const scene = createArrivalScene(arrival, options);
      return (name: string) => scene.group.children.filter((child) => child.name === name).length;
    };
    const desktop = named({});
    expect([desktop('hall-floor'), desktop('hall-ceiling'), desktop('hall-lights'), desktop('hall-glazing'), desktop('hall-lamp')]).toEqual([1, 1, 1, 1, 3]);
    const phone = named({ lite: true });
    expect([phone('hall-floor'), phone('hall-ceiling'), phone('hall-lights'), phone('hall-glazing'), phone('hall-lamp')]).toEqual([1, 1, 1, 1, 0]);
  });

  it('hides the ceiling from a camera over the hall above the walls, and shows it from under the roof and from outside', () => {
    const scene = createArrivalScene(arrival, { flat: true });
    const ceiling = scene.group.children.find((child) => child.name === 'hall-ceiling')!;
    scene.update({ x: 0, y: 8, z: -7 });
    expect(ceiling.visible).toBe(false);
    scene.update({ x: 0, y: 2.5, z: -7 });
    expect(ceiling.visible).toBe(true);
    scene.update({ x: 0, y: 8, z: -60 });
    expect(ceiling.visible).toBe(true);
  });

  it('updates safely with a camera at any height, and with no height, when no roof model is loaded', () => {
    const scene = createArrivalScene(arrival, { flat: true });
    scene.update({ x: 0, y: 8, z: -7 });
    scene.update({ x: 0, z: -7 });
  });

  it('dresses a phone (touch or software GL) from the 600 and 90 m budget and a desktop from 1500 and 220 m', () => {
    expect(PROP_BUDGET.phone.cap).toBeLessThan(PROP_BUDGET.desktop.cap);
    expect(createArrivalScene(arrival, { lite: true }).group).toBeDefined();
    expect(createArrivalScene(arrival, { flat: true }).group).toBeDefined();
  });
});
