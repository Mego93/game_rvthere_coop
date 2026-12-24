// Builds one story map's world as game.ts does and reports what a frame costs at five fixed views.
import { getCourse, getVehicleConfig, vec3 } from '@lodgy/shared';
import * as THREE from 'three';
import { campLook } from '../../packages/client/src/render/campLook.ts';
import { createCampScene } from '../../packages/client/src/render/campScene.ts';
import { applyConditions, conditionsLook, configureRenderer } from '../../packages/client/src/render/conditions.ts';
import { courseModelKeys, forDevice } from '../../packages/client/src/render/courseModels.ts';
import { createGolfScene } from '../../packages/client/src/render/golfScene.ts';
import { preloadGroundTextures } from '../../packages/client/src/render/groundTextures.ts';
import * as models from '../../packages/client/src/render/models.ts';
import { createScene } from '../../packages/client/src/render/scene.ts';
import { createVehicleMesh } from '../../packages/client/src/render/vehicleMesh.ts';
import { createVillaScene } from '../../packages/client/src/render/villaScene.ts';
import { decorFor } from '../../packages/client/src/render/warm.ts';
import { worldVehicleId } from '../../packages/client/src/render/worldVehicle.ts';
import { VIEWS } from './storyViews.js';

const query = new URLSearchParams(location.search);

async function build(courseId, touch) {
  const started = performance.now();
  await Promise.all([models.preloadAssets(touch), preloadGroundTextures(!touch)]);
  const course = getCourse(courseId);
  await models.loadModels(courseModelKeys(courseId, forDevice(decorFor(courseId), touch)), touch);
  const size = touch ? { width: 844, height: 390 } : { width: 1280, height: 720 };
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(size.width, size.height);
  document.body.append(renderer.domElement);
  const options = { lite: touch, flat: false };
  // As game.ts: a map that draws its own ground and walls hands the plain scene none.
  const bare = { primegolf: { ground: [], walls: [], terrain: [] }, camp: { walls: [] }, villa: { ground: [], walls: [], terrain: [] } }[courseId];
  const scene = createScene({ ...course, ...bare }, options);
  const map = { villa: createVillaScene, camp: createCampScene, primegolf: createGolfScene }[courseId](course, courseId !== 'villa' ? { ...options, night: query.get('time') === 'night' } : options);
  map.furnish?.();
  scene.add(map.group);
  const vehicle = getVehicleConfig(worldVehicleId(courseId, 'lodgy', false));
  const plain = conditionsLook(query.get('time') ?? 'midday', 'clear');
  const look = courseId === 'camp' ? campLook(plain, query.get('time') ?? 'midday') : plain;
  const conditions = applyConditions(scene, look, touch, vehicle.halfExtents, false, !touch);
  configureRenderer(renderer, look, !touch);
  const spawn = course.checkpoints[0].spawn;
  if (courseId !== 'primegolf' || query.has('car')) {
    const mesh = createVehicleMesh(vehicle, false, touch);
    mesh.position.set(spawn.pos.x, spawn.pos.y + 1, spawn.pos.z);
    mesh.quaternion.copy(spawn.rot);
    scene.add(mesh);
  }
  const camera = new THREE.PerspectiveCamera(60, size.width / size.height, 0.1, 1000);
  renderer.info.autoReset = false;
  let clock = 1;
  // A view may carry what is happening in it: { aim, ball } for PrimeGolf.
  const shoot = ([, from, to, extra]) => {
    camera.position.set(...from);
    camera.lookAt(...to);
    camera.updateMatrixWorld();
    clock += 1;
    map.update?.({ feet: query.has('feet') ? vec3(...from) : null, absent: query.has('friends') ? ['sounile', 'huu'] : [], aim: extra?.aim ?? null, ball: extra?.ball ?? null, now: clock, night: query.get('time') === 'night', dt: 0.016, golf: null });
    conditions.update(camera.position, 0, vec3(...to));
    renderer.info.reset();
    renderer.render(scene, camera);
    renderer.getContext().finish();
    return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
  };
  return { shoot, started, scene };
}

build(query.get('course'), query.get('profile') === 'phone').then(({ shoot, started, scene }) => {
  const points = VIEWS[query.get('course')].map(shoot);
  window.shoot = shoot;
  window.scene = scene;
  window.result = { points, loadMs: performance.now() - started };
}, (error) => { window.result = { error: String(error?.stack ?? error) }; });
