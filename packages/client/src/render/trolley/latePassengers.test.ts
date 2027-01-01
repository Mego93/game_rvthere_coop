import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { HumanSources } from '../models';
import { loadHumanSources } from '../modelTestHelper';
import { CLAP_PERIOD, createLatePassengers } from './latePassengers';

const human = vi.hoisted(() => ({ sources: null as unknown }));
vi.mock('../models', async (original) => ({ ...(await original<typeof import('../models')>()), humanSources: () => human.sources as HumanSources | null }));

beforeAll(async () => {
  human.sources = await loadHumanSources();
}, 60_000);

const drawn = (root: THREE.Object3D) => {
  const meshes: THREE.Mesh[] = [];
  root.traverseVisible((o) => {
    if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
  });
  return meshes;
};

describe('the passengers who have waited', () => {
  it('are not there until asked for, then cost at most two draw calls', () => {
    const passengers = createLatePassengers();
    expect(drawn(passengers.group)).toEqual([]);
    passengers.update(3);
    const meshes = drawn(passengers.group);
    expect(meshes.length).toBe(2);
    const box = new THREE.Box3().setFromObject(passengers.group);
    // Seated in the cabin, past the door and behind the lane.
    expect(box.min.x).toBeGreaterThan(294.6);
    expect(box.max.z).toBeLessThan(-2);
    passengers.update(undefined);
    expect(drawn(passengers.group)).toEqual([]);
    passengers.dispose();
  });

  it('clap slowly: hands together for a moment of each stroke, apart for the rest', () => {
    const passengers = createLatePassengers();
    const shown = (now: number) => {
      passengers.update(now);
      return drawn(passengers.group).map((mesh) => mesh.name).sort();
    };
    const meeting = shown(CLAP_PERIOD * 4 + 0.12);
    const parted = shown(CLAP_PERIOD * 4 + 0.6);
    expect(meeting).not.toEqual(parted);
    expect(CLAP_PERIOD).toBeGreaterThan(1);
    passengers.dispose();
  });
});
