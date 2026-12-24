import { getCourse, routeFrame } from '@lodgy/shared';
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { conditionsLook } from './conditions';
import { createStormScene, flashAt, stormLook } from './stormScene';

const course = getCourse('storm-home');
const camera = new THREE.PerspectiveCamera();
const lightning = (group: THREE.Group) => group.getObjectByName('lightning') as THREE.HemisphereLight;

describe('the flash', () => {
  test('one soft swell over 0.6 s, and nothing outside it', () => {
    expect(flashAt(0, false)).toBe(0);
    expect(flashAt(0.3, false)).toBeCloseTo(1);
    expect(flashAt(0.61, false)).toBe(0);
    for (let t = 0.02; t <= 0.3; t += 0.02) expect(flashAt(t, false)).toBeGreaterThanOrEqual(flashAt(t - 0.02, false));
  });

  test('with reduced motion it comes slowly and weaker', () => {
    expect(flashAt(0.3, true)).toBeLessThan(0.1);
    expect(Math.max(...[1.2, 1.6, 2].map((t) => flashAt(t, true)))).toBeCloseTo(0.6);
  });
});

describe('the storm road', () => {
  test('two flashes are never shown within 20 s', () => {
    const scene = createStormScene(course, { lite: true });
    const at = (now: number) => (scene.update({ camera, now, reducedMotion: false }), lightning(scene.group).intensity);
    scene.lightning(100);
    expect(at(100.3)).toBeGreaterThan(1);
    scene.lightning(110);
    expect(at(110.3)).toBe(0);
    scene.lightning(121);
    expect(at(121.3)).toBeGreaterThan(1);
    scene.dispose();
  });

  test('water lies on each of the road’s puddles, on the ground, and only those near are drawn', () => {
    const scene = createStormScene(course, { lite: false });
    const puddles = course.puddles!;
    const frame = routeFrame(course);
    camera.position.set(puddles[0]!.center.x, puddles[0]!.center.y, puddles[0]!.center.z + 20);
    scene.update({ camera, now: 1, reducedMotion: false });
    puddles.forEach((box, i) => {
      const spot = scene.group.getObjectByName(`puddle-${i}`)!;
      expect(Math.hypot(spot.position.x - box.center.x, spot.position.z - box.center.z)).toBeLessThan(0.5);
      expect(Math.abs(spot.position.y - frame.heightAt(frame.nearest(box.center.x, box.center.z)))).toBeLessThan(0.3);
    });
    expect(scene.group.getObjectByName('puddle-0')!.visible).toBe(true);
    expect(scene.group.getObjectByName('puddle-7')!.visible).toBe(false);
    scene.dispose();
  });

  test('spray stands upright over each puddle, to show it from far off', () => {
    const scene = createStormScene(course, { lite: true });
    scene.group.updateMatrixWorld(true);
    const water = scene.group.getObjectByName('puddle-0')!;
    const sheet = water.getObjectByName('storm-mist')!;
    const size = new THREE.Box3().setFromObject(sheet).getSize(new THREE.Vector3());
    expect(size.y).toBeGreaterThan(0.6);
    scene.dispose();
  });

  test('the gate stands at the end of the road, and spray goes up and falls away', () => {
    const scene = createStormScene(course, { lite: true });
    const gate = scene.group.getObjectByName('storm-gate')!;
    const frame = routeFrame(course);
    const end = frame.pointAt(frame.total);
    expect(Math.hypot(gate.position.x - end.x, gate.position.z - end.z)).toBeLessThan(8);
    scene.splash({ x: 0, y: 0, z: 0 }, 5);
    const spray = scene.group.getObjectByName('storm-spray')!;
    scene.update({ camera, now: 5.2, reducedMotion: false });
    expect(spray.visible).toBe(true);
    scene.update({ camera, now: 7, reducedMotion: false });
    expect(spray.visible).toBe(false);
    scene.dispose();
  });

  test('the night is deep blue, not black, and clear well past 60 m', () => {
    const look = stormLook(conditionsLook('night', 'rain'));
    const sky = new THREE.Color(look.sky);
    expect(sky.b).toBeGreaterThan(sky.r * 2);
    expect(sky.getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace).l).toBeGreaterThan(0.15);
    expect(look.fog.near).toBeGreaterThanOrEqual(40);
    expect(look.fog.far).toBeGreaterThan(150);
    expect(look.headlights).toBe(true);
    expect(look.rain).toBe(false);
  });

  test('white lines and reflecting posts run along both edges of the whole road', () => {
    const scene = createStormScene(course, { lite: true });
    const frame = routeFrame(course);
    const lines = scene.group.getObjectByName('storm-lines') as THREE.Mesh;
    // Two edges of two points every 4 m.
    expect(lines.geometry.getAttribute('position').count / 4).toBeGreaterThan(frame.total / 4);
    const posts = scene.group.getObjectByName('storm-posts') as THREE.InstancedMesh;
    expect(posts.count).toBeGreaterThan((2 * frame.total) / 14);
    scene.dispose();
  });

  test('its long beam looks down the road from ahead of the eye', () => {
    const scene = createStormScene(course, { lite: true });
    camera.position.set(0, 3, 0);
    camera.lookAt(0, 2, -10);
    scene.update({ camera, now: 1, reducedMotion: false });
    const beam = scene.group.getObjectByName('storm-beam') as THREE.SpotLight;
    expect(beam.target.position.z).toBeLessThan(beam.position.z - 30);
    scene.dispose();
  });

  test('the road ends at the villa’s own gate: pillars 8.6 m apart and its wall', () => {
    const scene = createStormScene(course, { lite: true });
    const gate = scene.group.getObjectByName('storm-gate')!;
    const box = new THREE.Box3().setFromObject(gate);
    const size = box.getSize(new THREE.Vector3());
    expect(Math.max(size.x, size.z)).toBeGreaterThan(70);
    expect(gate.getObjectByName('villa-plate')).toBeDefined();
    scene.dispose();
  });
});
