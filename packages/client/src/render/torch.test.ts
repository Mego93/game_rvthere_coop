import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { TORCH_INTENSITY, createTorches, torchDirection } from './torch';

const light = (group: THREE.Group) => group.children.find((child): child is THREE.SpotLight => child instanceof THREE.SpotLight)!;

describe('the torches', () => {
  test('point where the friend looks, tipped a little down', () => {
    const ahead = torchDirection(0, 0);
    expect(ahead.z).toBeLessThan(-0.9);
    expect(ahead.y).toBeLessThan(0);
    expect(torchDirection(-Math.PI / 2, 0).x).toBeGreaterThan(0.9);
    expect(torchDirection(0, 0.6).y).toBeGreaterThan(0);
  });

  test('are one real light, one\'s own, and it stays in the scene when off', () => {
    const torches = createTorches();
    const others = [{ x: 1, y: 0, z: 1, yaw: 0 }, { x: 2, y: 0, z: 2, yaw: 1 }];
    torches.update({ self: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }, others, on: true });
    let lights = 0;
    torches.group.traverse((object) => (lights += object instanceof THREE.Light ? 1 : 0));
    expect(lights).toBe(1);
    expect(light(torches.group).intensity).toBe(TORCH_INTENSITY);
    const pools = torches.group.children.find((child): child is THREE.InstancedMesh => child instanceof THREE.InstancedMesh)!;
    expect(pools.count).toBe(2);
    torches.update({ self: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }, others, on: false });
    expect(light(torches.group).intensity).toBe(0);
    expect(light(torches.group).visible).toBe(true);
    expect(pools.visible).toBe(false);
    torches.dispose();
  });
});
