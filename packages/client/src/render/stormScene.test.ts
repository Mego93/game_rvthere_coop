import { getCourse, routeFrame, surfaceYAt } from '@lodgy/shared';
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { conditionsLook } from './conditions';
import { createStormScene, flashAt, puddleMask, stormLook } from './stormScene';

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

  test('a puddle’s water fades out to nothing along a ragged edge', () => {
    expect(puddleMask(0.5, 0.5, 1.3)).toBe(1);
    for (let k = 0; k <= 20; k++) for (const [u, v] of [[0, k / 20], [1, k / 20], [k / 20, 0], [k / 20, 1]]) expect(puddleMask(u!, v!, 1.3)).toBe(0);
    // Ragged: how far out the water reaches differs from one side to another.
    const reach = Array.from({ length: 12 }, (_, i) => {
      const turn = (i / 12) * Math.PI * 2;
      let r = 0;
      while (puddleMask(0.5 + (Math.cos(turn) * r) / 2, 0.5 + (Math.sin(turn) * r) / 2, 1.3) > 0.5) r += 0.01;
      return r;
    });
    expect(Math.max(...reach) - Math.min(...reach)).toBeGreaterThan(0.15);
  });

  test('water lies flat on the ground with no raised edge', () => {
    const scene = createStormScene(course, { lite: false });
    scene.group.updateMatrixWorld(true);
    for (let i = 0; i < course.puddles!.length; i++) {
      const mesh = scene.group.getObjectByName(`puddle-${i}`)!.getObjectByName('storm-water') as THREE.Mesh;
      const at = mesh.geometry.getAttribute('position');
      const v = new THREE.Vector3();
      for (let k = 0; k < at.count; k++) {
        v.fromBufferAttribute(at, k).applyMatrix4(mesh.matrixWorld);
        const ground = surfaceYAt(course, v.x, v.z);
        if (ground !== null) expect(Math.abs(v.y - ground)).toBeLessThan(0.03);
      }
    }
    scene.dispose();
  });

  test('the spray fans out to both sides of the way the road goes, and there is mist with it', () => {
    const scene = createStormScene(course, { lite: true });
    const frame = routeFrame(course);
    const at = frame.pointAt(800);
    const y = frame.heightAtAlong(800);
    scene.splash({ x: at.x, y, z: at.z }, 5);
    scene.update({ camera, now: 5.3, reducedMotion: false });
    for (const name of ['storm-spray', 'storm-spray-mist']) {
      const points = scene.group.getObjectByName(name) as THREE.Points;
      expect(points.visible).toBe(true);
      // Drawn after the water and the light on the road, or they would paint it out.
      const water = scene.group.getObjectByName('puddle-0')!.getObjectByName('storm-water')!;
      expect(points.renderOrder).toBeGreaterThan(water.renderOrder);
      expect(points.renderOrder).toBeGreaterThan(scene.group.getObjectByName('storm-pool')!.renderOrder);
      const position = points.geometry.getAttribute('position');
      const across = Array.from({ length: position.count }, (_, i) => -(position.getX(i) - at.x) * at.tz + (position.getZ(i) - at.z) * at.tx);
      expect(Math.min(...across)).toBeLessThan(-1.2);
      expect(Math.max(...across)).toBeGreaterThan(1.2);
      // Nothing is thrown from between the wheels.
      expect(across.filter((a) => Math.abs(a) < 0.7)).toHaveLength(0);
    }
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
    expect(look.fog.far).toBeGreaterThan(100);
    // The scene's own beam is the headlights: the two hard cones of other nights stay off.
    expect(look.headlights).toBe(false);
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

  test('its one long beam looks down the road from ahead of the eye', () => {
    const scene = createStormScene(course, { lite: true });
    camera.position.set(0, 3, 0);
    camera.lookAt(0, 2, -10);
    scene.update({ camera, now: 1, reducedMotion: false });
    const beam = scene.group.getObjectByName('storm-beam') as THREE.SpotLight;
    expect(beam.target.position.z).toBeLessThan(beam.position.z - 25);
    scene.dispose();
  });

  test('the light on the road goes from the car to 60 m ahead and fades out with no edge', () => {
    const scene = createStormScene(course, { lite: true });
    const frame = routeFrame(course);
    const eye = frame.pointAt(100);
    camera.position.set(eye.x, frame.heightAtAlong(100) + 4.5, eye.z);
    scene.update({ camera, now: 1, reducedMotion: false });
    const pool = scene.group.getObjectByName('storm-pool') as THREE.Mesh;
    const at = pool.geometry.getAttribute('position');
    const shade = pool.geometry.getAttribute('color');
    const far = Math.max(...Array.from({ length: at.count }, (_, i) => Math.hypot(at.getX(i) - eye.x, at.getZ(i) - eye.z)));
    expect(far).toBeGreaterThan(65);
    expect(far).toBeLessThan(80);
    const columns = 7;
    for (let i = 0; i < at.count; i++) {
      const row = Math.floor(i / columns);
      const edge = row === 0 || row === at.count / columns - 1 || i % columns === 0 || i % columns === columns - 1;
      if (edge) expect(shade.getX(i)).toBeCloseTo(0, 5);
    }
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
