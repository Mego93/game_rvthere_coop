// Builds the souk as game.ts does; counts a frame from points all over its paths, and takes the pictures.
import { SOUK_ALLEYS, SOUK_AREAS, SOUK_ENTRANCE, SOUK_PASSAGES, SOUK_SHOP, SOUK_SOLIDS, getCourse, getVehicleConfig } from '@lodgy/shared';
import * as THREE from 'three';
import { applyConditions, conditionsLook, configureRenderer } from '../../packages/client/src/render/conditions.ts';
import { courseModelKeys } from '../../packages/client/src/render/courseModels.ts';
import { applySky, preloadSkies } from '../../packages/client/src/render/environment.ts';
import { preloadGroundTextures } from '../../packages/client/src/render/groundTextures.ts';
import * as models from '../../packages/client/src/render/models.ts';
import { createScene } from '../../packages/client/src/render/scene.ts';
import { soukLook } from '../../packages/client/src/render/soukLook.ts';
import { createSoukScene, stripPlainGround } from '../../packages/client/src/render/soukScene.ts';
import { paveHeight, soukOpen, walkHeight } from '../../packages/client/src/render/soukDressing.ts';
import { createVehicleMesh } from '../../packages/client/src/render/vehicleMesh.ts';

const query = new URLSearchParams(location.search);
const time = query.get('time') ?? 'midday';
const touch = query.get('profile') === 'phone';

// Points on the paths: along the middle of every alley and square, clear of the solid things.
function points() {
  const out = [];
  for (const r of [...SOUK_ALLEYS, ...SOUK_PASSAGES, ...SOUK_AREAS, SOUK_ENTRANCE, SOUK_SHOP]) {
    const nx = Math.max(1, Math.round((r.x1 - r.x0) / 11));
    const nz = Math.max(1, Math.round((r.z1 - r.z0) / 11));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x = r.x0 + ((i + 0.5) * (r.x1 - r.x0)) / nx;
      const z = r.z0 + ((j + 0.5) * (r.z1 - r.z0)) / nz;
      if (soukOpen(x, z) && !SOUK_SOLIDS.some((s) => Math.abs(s.x - x) < s.w / 2 + 0.2 && Math.abs(s.z - z) < s.d / 2 + 0.2)) out.push([x, z]);
    }
  }
  return out;
}

async function build() {
  const started = performance.now();
  await Promise.all([models.preloadAssets(touch), preloadGroundTextures(!touch), preloadSkies()]);
  const course = getCourse('souk');
  await models.loadModels(courseModelKeys('souk', []));
  const size = touch ? { width: 844, height: 390 } : { width: 1280, height: 720 };
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(size.width, size.height);
  document.body.append(renderer.domElement);
  const options = { lite: touch, flat: false };
  const scene = createScene({ ...course, ground: [], walls: [], terrain: [], checkpoints: [] }, options);
  stripPlainGround(scene);
  const map = createSoukScene(course, options);
  scene.add(map.group);
  const vehicle = getVehicleConfig('lodgy');
  const look = soukLook(conditionsLook(time, 'clear'), time);
  const conditions = applyConditions(scene, look, touch, vehicle.halfExtents, !touch, !touch);
  applySky(renderer, scene, look, time, !touch, 'clear', time);
  configureRenderer(renderer, look, !touch);
  const spawn = course.checkpoints[0].spawn;
  const car = createVehicleMesh(vehicle, false, touch);
  car.position.set(spawn.pos.x, spawn.pos.y + 1, spawn.pos.z);
  car.quaternion.copy(spawn.rot);
  scene.add(car);
  const camera = new THREE.PerspectiveCamera(62, size.width / size.height, 0.1, 1000);
  renderer.info.autoReset = false;
  const shoot = (from, to) => {
    camera.position.set(...from);
    camera.lookAt(...to);
    camera.updateMatrixWorld();
    map.update({ feet: null, night: time === 'night', now: 1, eye: camera.position });
    conditions.update(camera.position, 0, new THREE.Vector3(...to));
    renderer.info.reset();
    renderer.render(scene, camera);
    renderer.getContext().finish();
    return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
  };
  // From each point, four ways and from a little above, as the shoulder camera is; the worst counts.
  const measure = () => {
    let worst = { calls: 0, triangles: 0 };
    const all = points();
    for (const [x, z] of all) {
      const y = walkHeight(x, z) + 2.4;
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2 + 0.3;
        const cost = shoot([x, y, z], [x + Math.sin(a) * 10, paveHeight(x, z) + 1.4, z + Math.cos(a) * 10]);
        if (cost.calls > worst.calls) Object.assign(worst, { calls: cost.calls, at: [x.toFixed(1), z.toFixed(1), k] });
        worst.triangles = Math.max(worst.triangles, cost.triangles);
      }
    }
    return { ...worst, points: all.length };
  };
  return { shoot, measure, started, scene };
}

build().then(({ shoot, measure, started }) => {
  window.shoot = shoot;
  window.measure = measure;
  window.result = { loadMs: performance.now() - started };
}, (error) => { window.result = { error: String(error?.stack ?? error) }; });
