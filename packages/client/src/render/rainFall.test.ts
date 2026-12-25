import { JAM_PAVEMENTS, quarterInside } from '@lodgy/shared';
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { conditionsLook } from './conditions';
import { createJamCrowd } from './jamCrowd';
import { DROPS, createRainFall, rainyLook, wetNightLook } from './rainFall';

const eye = (x: number, y: number, z: number) => {
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(x, y, z);
  camera.updateMatrixWorld();
  return camera;
};

describe('the rain over Wednesday', () => {
  test.each([false, true])('drops, splashes and a heavy sky, fewer on phones (lite %s)', (lite) => {
    const rain = createRainFall({ lite, sky: true, ground: () => 2 });
    const drops = rain.group.getObjectByName('rain-drops') as THREE.Mesh;
    expect(drops.geometry.getAttribute('position').count).toBe(DROPS[lite ? 'lite' : 'full'] * 4);
    rain.update(eye(3, 4, 5), 10);
    const uniforms = (drops.material as THREE.ShaderMaterial).uniforms;
    expect(uniforms.time!.value).toBe(10);
    const splashes = rain.group.getObjectByName('rain-splashes') as THREE.InstancedMesh;
    const m = new THREE.Matrix4();
    for (let i = 0; i < splashes.count; i++) {
      splashes.getMatrixAt(i, m);
      const p = new THREE.Vector3().setFromMatrixPosition(m);
      expect(p.y).toBeCloseTo(2.02, 5);
      expect(Math.hypot(p.x - 3, p.z - 5)).toBeLessThan(20);
    }
    expect(rain.group.getObjectByName('rain-sky')).toBeDefined();
    rain.dispose();
  });

  test('a house keeps the rain out of itself', () => {
    const rain = createRainFall({ lite: true, sky: false, ground: () => 0, dry: { x0: -5, x1: 5, z0: -5, z1: 5, top: 3 } });
    rain.update(eye(0, 1.6, 0), 3);
    const splashes = rain.group.getObjectByName('rain-splashes') as THREE.InstancedMesh;
    const m = new THREE.Matrix4();
    for (let i = 0; i < splashes.count; i++) {
      splashes.getMatrixAt(i, m);
      const p = new THREE.Vector3().setFromMatrixPosition(m);
      const inside = Math.abs(p.x) < 5 && Math.abs(p.z) < 5;
      expect(inside && m.elements[0]! > 0).toBe(false);
    }
    expect(rain.group.getObjectByName('rain-sky')).toBeUndefined();
    rain.dispose();
  });

  test('the light is colder and weaker than a plain shower, the sun nearly gone', () => {
    const plain = conditionsLook('midday', 'rain');
    const heavy = rainyLook();
    expect(heavy.rain).toBe(false);
    expect(heavy.sunIntensity).toBeLessThan(plain.sunIntensity / 2);
    expect(heavy.environmentIntensity).toBeLessThan(plain.environmentIntensity);
    expect(heavy.fog.far).toBeLessThan(plain.fog.far);
  });

  test('many more people go by under umbrellas, all of them on the pavements', () => {
    for (const lite of [false, true]) {
      const crowd = createJamCrowd({ lite });
      crowd.update(eye(40, 4, 100), 1);
      const [bodies, canopies] = ['crowd-bodies', 'crowd-umbrellas'].map((n) => crowd.group.getObjectByName(n) as THREE.InstancedMesh);
      expect(bodies!.count).toBeGreaterThanOrEqual(lite ? 14 : 30);
      expect(canopies!.count).toBe(bodies!.count);
      const m = new THREE.Matrix4();
      for (let i = 0; i < bodies!.count; i++) {
        bodies!.getMatrixAt(i, m);
        const p = new THREE.Vector3().setFromMatrixPosition(m);
        expect(JAM_PAVEMENTS.some((r) => quarterInside(r, p.x, p.z))).toBe(true);
      }
      crowd.dispose();
    }
  });
});

describe('the night of the rainy day', () => {
  test('is the night\'s light in the rain, without the page\'s dots of rain', () => {
    const look = wetNightLook();
    const night = conditionsLook('night', 'rain');
    expect(look.sunIntensity).toBe(night.sunIntensity);
    expect(look.fog).toEqual(night.fog);
    expect(look.rain).toBe(false);
    // The same for who was there at nightfall and who reloads after it.
    expect([look.headlights, look.playerLights]).toEqual([false, false]);
  });
});
