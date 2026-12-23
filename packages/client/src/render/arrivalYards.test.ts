import { getCourse, terrainHeightAt } from '@lodgy/shared';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { arrivalMarkings } from './arrivalMarkings';
import { arrivalSurfaces } from './arrivalSurfaces';
import { streetPlacements } from './arrivalStreet';
import { CAR_PAINTS, GARDEN_PATHS, createDeck, createDepot, createGardens, gardenHedges, gardenKind, gardenShrubs } from './arrivalYards';
import { mergeStatic } from './mergeStatic';
import { createPropLayer } from './propLayer';

const arrival = getCourse('arrival');

describe('the ground of the gardens, the deck and the yards', () => {
  it('plants the gravel gardens with several kinds of ground and paves the paths with an edge', () => {
    const kinds = new Set<string>();
    for (let x = -61.75; x < -18; x += 0.5) for (let z = -61.75; z < -36; z += 0.5) kinds.add(gardenKind(x, z));
    expect([...kinds].sort()).toEqual(['cover', 'dry', 'edge', 'gravel', 'gravel-dark', 'path']);
    const [x0, z0] = GARDEN_PATHS[0]!;
    expect(gardenKind(x0, z0)).toBe('path');
  });

  it('lays the gardens just over the gravel, following the mounds, in one mesh', () => {
    const mesh = createGardens(arrival, { flat: true });
    const position = mesh.geometry.getAttribute('position');
    for (let i = 0; i < position.count; i += 97) {
      const ground = terrainHeightAt(arrival, position.getX(i), position.getZ(i))!;
      expect(position.getY(i)).toBeGreaterThan(ground);
      expect(position.getY(i)).toBeLessThan(ground + 0.05);
    }
  });

  it('plants shrubs and hedges in the gardens, off the paths', () => {
    expect(gardenShrubs().length).toBeGreaterThan(80);
    expect(gardenHedges().length).toBeGreaterThan(20);
    for (const s of [...gardenShrubs(), ...gardenHedges()]) expect(gardenKind(s.x, s.z), `${s.x},${s.z}`).not.toBe('path');
  });

  it('numbers the eighteen bays of the deck, marks its joints and stains, and leaves the yards as road', () => {
    const marks = arrivalMarkings(arrival, 4301);
    const digits = marks.filter((m) => m.kind === 'number');
    expect(digits).toHaveLength(9 + 9 * 2);
    expect(marks.filter((m) => m.kind === 'joint' && m.y > 3).length).toBeGreaterThan(20);
    expect(marks.filter((m) => m.kind === 'joint' && m.y < 1 && m.x > 45).length).toBeGreaterThan(20);
    expect(arrivalSurfaces(arrival).filter((r) => r.kind === 'concrete' && r.x1 > 45)).toEqual([]);
    expect(createDeck(arrival, { flat: true }).position.y).toBeGreaterThan(3.5);
  });

  it('builds the building beyond the east wall with a wall colour, windows and a roof edge, in one mesh', () => {
    const mesh = createDepot();
    const colours = mesh.geometry.getAttribute('color');
    const seen = new Set<string>();
    for (let i = 0; i < colours.count; i++) seen.add(`${colours.getX(i).toFixed(2)},${colours.getY(i).toFixed(2)}`);
    expect(seen.size).toBeGreaterThanOrEqual(4);
  });
});

describe('the paint of the parked cars', () => {
  it('gives the parked cars several colours', () => {
    const paints = new Set(streetPlacements(arrival).filter((p) => p.key === 'airport.carSedan').map((p) => p.paint));
    expect(paints.size).toBeGreaterThanOrEqual(5);
    for (const paint of paints) expect(CAR_PAINTS).toContain(paint);
  });

  it('colours the body only, through instance colours, and keeps them when the copies are written out', () => {
    const car = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), Object.assign(new THREE.MeshStandardMaterial({ color: 0x6090c0 }), { name: 'Chassis' }));
    const tyre = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x222222 }));
    car.add(body, tyre);
    const at = { role: 'roadside' as const, y: 0, z: 0, yaw: 0, scale: 1, key: 'airport.carSedan' as const };
    const target = new THREE.Group();
    const layer = createPropLayer(target, [{ ...at, x: 0, paint: 0xff0000 }, { ...at, x: 3, paint: 0x00ff00 }], { 'airport.carSedan': 1 }, { drawDistance: 90, shadows: false, model: () => car });
    const coloured = layer.group.children.filter((c) => (c as THREE.InstancedMesh).instanceColor);
    expect(coloured).toHaveLength(1);
    const [merged] = mergeStatic(layer.group, [layer.group]);
    const colours = merged!.geometry.getAttribute('color');
    const found = new Set<string>();
    for (let i = 0; i < colours.count; i++) found.add([colours.getX(i), colours.getY(i), colours.getZ(i)].map((v) => v.toFixed(1)).join());
    expect(found.has('1.0,0.0,0.0')).toBe(true);
    expect(found.has('0.0,1.0,0.0')).toBe(true);
  });
});
