import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createFlightLand } from './flightLand';
import { FIELDS_Z, GROUND_Y, heightAt, LAND, riverAt } from './landShape';
import { journeyAt } from './shared';

const triangles = (object: THREE.Object3D) => {
  let count = 0;
  let calls = 0;
  object.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const g = o.geometry as THREE.BufferGeometry;
    count += ((g.index?.count ?? g.getAttribute('position').count) / 3) * (o instanceof THREE.InstancedMesh ? o.count : 1);
    calls++;
  });
  return { count, calls };
};

describe('the land\'s shape', () => {
  it('is flat within 5 cm under the basket where the flight begins and ends', () => {
    expect(FIELDS_Z[1]).toBe(-journeyAt('board', 0).travel);
    for (const at of FIELDS_Z) for (let x = -20; x <= 20; x += 2) for (let z = -15; z <= 15; z += 2) expect(Math.abs(heightAt(x, at + z))).toBeLessThan(0.05);
    expect(riverAt(0, FIELDS_Z[0])).toBeGreaterThan(40);
  });

  it('rolls elsewhere, the same every time, and covers all that is flown over', () => {
    const heights = Array.from({ length: 200 }, (_, i) => heightAt(((i * 37) % 300) - 150, -i * 5));
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(5);
    expect(heightAt(40, -300)).toBe(heightAt(40, -300));
    expect(LAND.to).toBeGreaterThanOrEqual(400);
    expect(LAND.from).toBeLessThanOrEqual(-journeyAt('board', 0).travel - 400);
  });
});

describe('the land', () => {
  const desktop = createFlightLand(false);
  const phone = createFlightLand(true);

  it('is within its triangles and draws', () => {
    expect(triangles(desktop.group).count).toBeLessThan(120_000);
    expect(triangles(phone.group).count).toBeLessThan(60_000);
    expect(triangles(phone.group).calls).toBeLessThanOrEqual(14);
  });

  it('has earth villages with soft, leaning walls, nothing like boxes', () => {
    const geometry = (phone.group.getObjectByName('land-villages') as THREE.Mesh).geometry;
    const normal = geometry.getAttribute('normal');
    let walls = 0;
    let square = 0;
    let leaning = 0;
    for (let i = 0; i < normal.count; i++) {
      const [x, y, z] = [normal.getX(i), normal.getY(i), normal.getZ(i)];
      expect(Math.hypot(x, y, z)).toBeCloseTo(1, 3);
      if (Math.abs(y) > 0.5) continue;
      walls++;
      if (Math.max(Math.abs(x), Math.abs(z)) > 0.999) square++;
      if (y > 0.02) leaning++;
    }
    expect(square / walls).toBeLessThan(0.05);
    expect(leaning / walls).toBeGreaterThan(0.3);
  });

  it('lies flat under the basket at take-off and after landing, and drops away in the air', () => {
    const ground = desktop.group.getObjectByName('land-ground')!;
    const hit = (x: number, z: number) => {
      desktop.group.updateMatrixWorld(true);
      return new THREE.Raycaster(new THREE.Vector3(x, 50, z), new THREE.Vector3(0, -1, 0), 0, 400).intersectObject(ground, true)[0]!.point.y;
    };
    for (const journey of [journeyAt('takeoff', 0), journeyAt('board', 0)]) {
      desktop.update(journey, 1);
      for (const [x, z] of [[0, 0], [2.5, 3], [-3, -2.5]] as const) expect(Math.abs(hit(x, z) - GROUND_Y)).toBeLessThan(0.05);
    }
    desktop.update(journeyAt('stop1', 0), 1);
    expect(hit(0, 0)).toBeLessThan(-75);
  });

  it('slides astern as the balloon travels, by the journey alone', () => {
    const scroll = desktop.group.getObjectByName('land-scroll')!;
    desktop.update({ travel: 100, climb: 85 }, 3);
    const first = scroll.position.clone();
    desktop.update({ travel: 270, climb: 85 }, 9);
    expect(scroll.position.z - first.z).toBeCloseTo(170);
    desktop.update({ travel: 100, climb: 85 }, 50);
    expect(scroll.position.equals(first)).toBe(true);
  });

  it('frees what it made', () => {
    const spy = vi.spyOn((phone.group.getObjectByName('land-palms') as THREE.Mesh).geometry, 'dispose');
    phone.dispose();
    expect(spy).toHaveBeenCalled();
  });
});
