import { ARRIVAL_STREET, ARRIVAL_WALL_BOXES, getCourse } from '@lodgy/shared';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { coverPieces } from './arrivalLayout';
import { PROP_BUDGET } from './dressMap';
import { createArrivalScene } from './arrivalScene';

const arrival = getCourse('arrival');

describe('arrival scene', () => {
  it('draws without any model loaded: the plain walls outside the terminal only, none for a cover box or the office, and a prop layer with nothing in it', () => {
    const scene = createArrivalScene(arrival, { flat: true });
    const meshes = scene.group.children.filter((child) => (child as THREE.Mesh).isMesh && child.name === '') as THREE.Mesh[];
    const vertices = meshes.reduce((sum, mesh) => sum + mesh.geometry.getAttribute('position').count, 0);
    const inside = Object.values(ARRIVAL_WALL_BOXES).flat().length;
    const covered = coverPieces(arrival).filter((p) => !Object.values(ARRIVAL_WALL_BOXES).flat().includes(p.box));
    const structure = arrival.walls.length - covered.length - 1 - inside - ARRIVAL_STREET.length;
    // 6 faces of 4 vertices to a wall box, and the podium is one box of its own.
    expect(vertices).toBe(structure * 24 + 24);
    expect(scene.props?.stats.instances).toBe(0);
    scene.update({ x: 0, z: 0 });
  });

  it('builds the terminal at once, with real lamps on a desktop only', () => {
    const count = (options: { lite?: boolean; flat?: boolean }) => {
      const scene = createArrivalScene(arrival, options);
      let lamps = 0;
      scene.terminal.group.traverse((child) => (lamps += (child as THREE.PointLight).isPointLight ? 1 : 0));
      expect(scene.terminal.group.getObjectByName('terminal-hall')).toBeDefined();
      return lamps;
    };
    expect(count({})).toBe(4);
    expect(count({ lite: true })).toBe(0);
  });

  it('hides the hall\'s ceiling from a camera above the building, and shows it from under it and from outside', () => {
    const scene = createArrivalScene(arrival, { flat: true });
    const ceiling = scene.terminal.group.getObjectByName('terminal-roof')!;
    scene.update({ x: 0, y: 12, z: -7 });
    expect(ceiling.visible).toBe(false);
    scene.update({ x: 0, y: 2.5, z: -7 });
    expect(ceiling.visible).toBe(true);
    scene.update({ x: 0, y: 2.5, z: -60 });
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

  const detail = (options: { lite?: boolean; flat?: boolean; timeOfDay?: 'dawn' | 'midday' | 'sunset' | 'night' }) => {
    const scene = createArrivalScene(arrival, options);
    const find = (name: string) => scene.group.getObjectByName(name);
    return { scene, find };
  };

  it('adds the ground detail as merged meshes: five draw calls on a phone (the plaza and the beds share two, the decals two, the kerbs one) and seven on a desktop, the blob shadows only on the phone', () => {
    const phoneNames = ['ground-dirt', 'ground-grass', 'ground-kerbs', 'ground-paint', 'ground-pavers'];
    for (const options of [{ lite: true }, { flat: true }, {}]) {
      const { find } = detail(options);
      const ground = find('ground-detail')!;
      const names = ground.children.map((c) => c.name).sort();
      expect(names).toEqual(options.lite || options.flat ? phoneNames : [...phoneNames, 'ground-concrete', 'ground-large'].sort());
      if (options.lite || options.flat) expect(ground.children.length).toBeLessThanOrEqual(6);
    }
    const count = (name: string, options: { lite?: boolean }) => (detail(options).find(name) as THREE.Mesh).geometry.getAttribute('position').count;
    expect(count('ground-dirt', { lite: true })).toBeGreaterThan(count('ground-dirt', {}));
    expect(count('ground-paint', { lite: true })).toBe(count('ground-paint', {}));
  });

  it('keeps the decals off the depth buffer and just over the ground, so they never fight it', () => {
    const { find } = detail({});
    for (const name of ['ground-paint', 'ground-dirt']) {
      const material = (find(name) as THREE.Mesh).material as THREE.MeshStandardMaterial;
      expect(material.polygonOffset).toBe(true);
      expect(material.polygonOffsetFactor).toBeLessThan(0);
      expect(material.depthWrite).toBe(false);
    }
  });

  it('adds the building faces: solid parts, lamps, the signs and the big sign, in four draw calls', () => {
    const { find } = detail({ lite: true });
    const faces = find('faces')!;
    expect(faces.children.map((c) => c.name).sort()).toEqual(['faces-lamps', 'faces-sign', 'faces-signs', 'faces-solid']);
    for (const name of ['faces-solid', 'faces-lamps', 'faces-signs', 'faces-sign']) expect((find(name) as THREE.Mesh).isMesh).toBe(true);
  });

  it('lights the signs and the lamps with a glow and a spill of light at dusk and at night on a desktop, never by day or on a phone', () => {
    for (const timeOfDay of ['sunset', 'night'] as const) {
      const { find } = detail({ timeOfDay });
      expect(find('faces-glow')).toBeDefined();
      expect(find('sign-light')).toBeDefined();
      expect(detail({ timeOfDay, lite: true }).find('faces-glow')).toBeUndefined();
    }
    for (const timeOfDay of ['dawn', 'midday'] as const) expect(detail({ timeOfDay }).find('faces-glow')).toBeUndefined();
    expect(detail({}).find('faces-glow')).toBeUndefined();
  });

  it('casts the faces\' shadows with the sun\'s shadow map on a desktop and not on a phone', () => {
    expect((detail({}).find('faces-solid') as THREE.Mesh).castShadow).toBe(true);
    expect((detail({ lite: true }).find('faces-solid') as THREE.Mesh).castShadow).toBe(false);
  });
});
