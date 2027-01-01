import { getCourse, obstacleWalls, surfaceYAt } from '@lodgy/shared';
import * as THREE from 'three';
import { expect, test, vi } from 'vitest';
import { disposeScene } from './disposeScene';
import { createScene, visibleWalls } from './scene';

const course = getCourse('segment-demo');
const OLD_CHECKPOINT_BLUE = 0x3b82f6;

test('T4: no blue checkpoint box, one Souleyman per checkpoint', () => {
  const scene = createScene(course, { flat: true });
  const blue: THREE.Object3D[] = [];
  scene.traverse((object) => {
    const material = (object as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
    // Service stops use the same blue; they only exist on courses with stops.
    // A stop is marked by one group of flat ring and glow.
    if (material?.transparent && material.color?.getHex() === OLD_CHECKPOINT_BLUE) blue.push(object.parent!);
  });
  expect(new Set(blue).size).toBe(course.stops.filter((stop) => stop.kind !== 'fuel').length);
});

const souleymanMeshes = (scene: THREE.Scene) => {
  const found: THREE.Mesh[] = [];
  scene.traverse((object) => { if (object.name === 'souleyman' && (object as THREE.Mesh).isMesh) found.push(object as THREE.Mesh); });
  return found;
};

test('T4: the Souleyman mesh count is a few and does not grow with the checkpoint count', () => {
  const small = getCourse('segment-demo');
  const large = getCourse('airport');
  expect(large.checkpoints.length).not.toBe(small.checkpoints.length);
  const a = souleymanMeshes(createScene(small, { flat: true }));
  const b = souleymanMeshes(createScene(large, { flat: true }));
  expect(a.length).toBeGreaterThan(0);
  expect(a.length).toBeLessThanOrEqual(6);
  expect(b.length).toBe(a.length);
  const vertices = (meshes: THREE.Mesh[]) => meshes.reduce((sum, mesh) => sum + mesh.geometry.getAttribute('position').count, 0);
  const figures = (c: typeof small) => c.checkpoints.filter((cp) => cp.figure).length;
  expect(vertices(b) / figures(large)).toBeCloseTo(vertices(a) / figures(small));
});

test('T4: disposeScene frees his geometry and materials', () => {
  const scene = createScene(course, { flat: true });
  const meshes = souleymanMeshes(scene);
  expect(meshes.length).toBeGreaterThan(0);
  const spies = meshes.flatMap((mesh) => [vi.spyOn(mesh.geometry, 'dispose'), vi.spyOn(mesh.material as THREE.Material, 'dispose')]);
  disposeScene(scene);
  for (const spy of spies) expect(spy).toHaveBeenCalled();
  expect(scene.children).toHaveLength(0);
});

test('rocks are drawn as their boulder on the ground, not as a wall box', () => {
  const marrakech = getCourse('marrakech');
  const rockWalls = marrakech.walls.filter((box) => box.rock);
  expect(rockWalls).toHaveLength(24);
  const drawn = visibleWalls(marrakech);
  expect(drawn.some((box) => box.rock)).toBe(false);
  expect(drawn.length).toBe(marrakech.corridor!.wallsFrom - rockWalls.length);
  const scene = createScene(marrakech, { flat: true });
  const boulders: THREE.Mesh[] = [];
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    const g = mesh.geometry as THREE.BoxGeometry | undefined;
    if (mesh.isMesh && g?.parameters && g.parameters.width === 1.6 && g.parameters.height === 1.2 && g.parameters.depth === 1.4) boulders.push(mesh);
  });
  for (const wall of rockWalls) {
    const mesh = boulders.find((m) => Math.hypot(m.position.x - wall.center.x, m.position.z - wall.center.z) < 0.01);
    expect(mesh, 'a boulder at each rock').toBeDefined();
    // The rock's wall box centre is its half height above the ground, and the drawn boulder's centre too.
    expect(mesh!.position.y).toBeCloseTo(wall.center.y, 6);
  }
});

test('the walls beside obstacles on a corridor course are not drawn', () => {
  const marrakech = getCourse('marrakech');
  const drawn = visibleWalls(marrakech);
  const { runs, caps } = obstacleWalls(marrakech);
  const hidden = [...runs.flat(), ...caps];
  expect(hidden.length).toBeGreaterThan(20);
  expect(drawn.length).toBe(marrakech.walls.length - hidden.length - marrakech.walls.filter((box) => box.rock).length);
  const key = (box: { center: object; halfExtents: object; rot: object }) => JSON.stringify([box.center, box.halfExtents, box.rot]);
  const hiddenKeys = new Set(hidden.map(key));
  expect(drawn.some((box) => hiddenKeys.has(key(box)))).toBe(false);
  expect(marrakech.walls.slice(marrakech.corridor!.wallsFrom).every((box) => hiddenKeys.has(key(box)))).toBe(true);
  const airport = getCourse('airport');
  expect(visibleWalls(airport)).toEqual(airport.walls);
});

const KERB = 0xb9b6ad;
const groundMeshes = (scene: THREE.Scene) => scene.children.filter((o): o is THREE.Mesh => (o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry.getAttribute('normal') !== undefined && !o.name);
const normalsOf = (mesh: THREE.Mesh) => mesh.geometry.getAttribute('normal');

test('the sides of the ground boxes take the kerb colour when the course asks for one, and the tops keep their surface', () => {
  const arrival = getCourse('arrival');
  const scene = createScene({ ...arrival, walls: [] }, { flat: true, kerb: KERB });
  const kerbs = groundMeshes(scene).filter((m) => (m.material as THREE.MeshStandardMaterial).color?.getHex() === KERB);
  expect(kerbs).toHaveLength(1);
  const sideNormals = normalsOf(kerbs[0]!);
  for (let i = 0; i < sideNormals.count; i++) expect(Math.abs(sideNormals.getY(i))).toBeLessThan(0.99);
  // The ground boxes are all road: the first mesh is their tops, the second the kerb.
  const tops = normalsOf(scene.children[0] as THREE.Mesh);
  for (let i = 0; i < tops.count; i++) expect(tops.getY(i)).toBeGreaterThan(0.5);
  expect(scene.children[1]).toBe(kerbs[0]);
  expect(tops.count * 4).toBe(sideNormals.count);
});

test('without a kerb colour the ground is drawn as before: no mesh in the kerb colour, the sides on the surface mesh', () => {
  const scene = createScene(getCourse('segment-demo'), { flat: true });
  expect(groundMeshes(scene).filter((m) => (m.material as THREE.MeshStandardMaterial).color?.getHex() === KERB)).toHaveLength(0);
  const sideways = groundMeshes(scene).some((m) => {
    const n = normalsOf(m);
    for (let i = 0; i < n.count; i++) if (Math.abs(n.getY(i)) < 0.5) return true;
    return false;
  });
  expect(sideways).toBe(true);
});

test.each(['segment-demo', 'airport', 'desert', 'mountain'])('%s: the finish is a ring on the ground, not a box', (id) => {
  const finished = getCourse(id);
  const scene = createScene(finished, { flat: true });
  const ring = scene.getObjectByName('finish-ring')!;
  scene.updateMatrixWorld(true);
  const green: THREE.Mesh[] = [];
  scene.traverse((o) => { if (((o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined)?.color?.getHex() === 0x22c55e) green.push(o as THREE.Mesh); });
  expect(green.every((mesh) => mesh.parent === ring)).toBe(true);
  expect(green.some((mesh) => mesh.geometry instanceof THREE.BoxGeometry)).toBe(false);
  // One mesh, so one draw call, as the box was.
  expect(ring.children).toHaveLength(1);
  const flat = ring.getObjectByName('pad') as THREE.Mesh;
  const alpha = flat.geometry.getAttribute('color');
  const at = flat.geometry.getAttribute('position');
  const point = new THREE.Vector3();
  let reach = 0;
  for (let i = 0; i < at.count; i++) {
    point.fromBufferAttribute(at, i).applyMatrix4(flat.matrixWorld);
    const ground = surfaceYAt(finished, point.x, point.z) ?? finished.finish.center.y - finished.finish.halfExtents.y;
    expect(point.y - ground).toBeGreaterThan(0);
    // The solid parts lie on the ground; only the fading glow rises.
    expect(point.y - ground).toBeLessThan(alpha.getW(i) === 0 ? 1.8 : 0.2);
    reach = Math.max(reach, Math.hypot(point.x - finished.finish.center.x, point.z - finished.finish.center.z));
  }
  expect(reach).toBeCloseTo(Math.max(finished.finish.halfExtents.x, finished.finish.halfExtents.z), 1);
});

test('step 46: a course with loose road draws its asphalt stretches as gravel, and leaves the course as it is', () => {
  const desert = getCourse('agafay');
  const surfaces = desert.ground.map((box) => box.surface);
  const colours = (looseRoad: boolean) => {
    const found = new Set<number>();
    createScene(desert, { flat: true, looseRoad }).traverse((object) => {
      const material = (object as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (material?.color) found.add(material.color.getHex());
    });
    return found;
  };
  expect(colours(false).has(0x8a7f72)).toBe(true);
  expect(colours(true).has(0x8a7f72)).toBe(false);
  expect(desert.ground.map((box) => box.surface)).toEqual(surfaces);
});

test('Sunday’s road has no finish marker: the villa’s gate is its end', () => {
  expect(createScene(getCourse('storm-home'), { flat: true }).getObjectByName('finish-ring')).toBeUndefined();
});

test('Saturday’s drive has no finish marker: the return bay is its end', () => {
  expect(createScene(getCourse('airport-road'), { flat: true }).getObjectByName('finish-ring')).toBeDefined();
  expect(createScene(getCourse('airport-road'), { flat: true, noFinish: true }).getObjectByName('finish-ring')).toBeUndefined();
});

test('a course that brings its own land has no surround under it', () => {
  const flight = { ...getCourse('balloon'), ground: [], walls: [], terrain: [], checkpoints: [] };
  const wide = (object: THREE.Object3D) => {
    let found = 0;
    object.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.computeBoundingSphere();
      if (o.geometry.boundingSphere!.radius > 100) found++;
    });
    return found;
  };
  expect(wide(createScene(flight, { flat: true }))).toBeGreaterThan(0);
  expect(wide(createScene(flight, { flat: true, surround: false }))).toBe(0);
});
