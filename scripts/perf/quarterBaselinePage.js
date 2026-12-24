// Builds the quarter as game.ts does; takes its pictures and counts a frame from points all over its roads.
import { QUARTER_BAY, QUARTER_ROADS, getCourse, getVehicleConfig, quarterHeight } from '@lodgy/shared';
import * as THREE from 'three';
import { applyConditions, conditionsLook, configureRenderer } from '../../packages/client/src/render/conditions.ts';
import { courseModelKeys } from '../../packages/client/src/render/courseModels.ts';
import { applySky, preloadSkies } from '../../packages/client/src/render/environment.ts';
import { preloadGroundTextures } from '../../packages/client/src/render/groundTextures.ts';
import * as models from '../../packages/client/src/render/models.ts';
import { createQuarterScene } from '../../packages/client/src/render/quarterScene.ts';
import { createScene } from '../../packages/client/src/render/scene.ts';
import { stripPlainGround } from '../../packages/client/src/render/soukScene.ts';
import { createTrafficView } from '../../packages/client/src/render/trafficView.ts';
import { createVehicleMesh } from '../../packages/client/src/render/vehicleMesh.ts';

const query = new URLSearchParams(location.search);
const touch = query.get('profile') === 'phone';

const traffic = (at) => at.map(([kind, x, z, yaw], i) => ({ id: `t${i}`, kind, x, y: quarterHeight(z), z, yaw, speed: 6 }));
const TRAFFIC = traffic([
  ['car', 37, 252, 0], ['car', 44, 180, Math.PI], ['scooter', 37.5, 205, 0], ['carriage', -2, -117, -Math.PI / 2], ['car', -187, -112, -1], ['car', -200, -129, 1.57], ['scooter', -122, -112, -2],
  ['carriage', -115, -249, -0.7], ['car', -145, -262, 2.3], ['car', 110, -183, -Math.PI / 2], ['car', -63, -75, 0], ['scooter', -57, -92, Math.PI], ['car', 3, -27, Math.PI / 2],
  ['car', -228, -55, Math.PI], ['carriage', 63, -123, -Math.PI / 2], ['car', -60, -200, Math.PI / 2],
]);

async function build() {
  const started = performance.now();
  await Promise.all([models.preloadAssets(touch), preloadGroundTextures(!touch), preloadSkies()]);
  const course = getCourse('quarter');
  await models.loadModels(courseModelKeys('quarter', [], touch));
  await document.fonts.ready;
  const size = touch ? { width: 844, height: 390 } : { width: 1280, height: 720 };
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(size.width, size.height);
  document.body.append(renderer.domElement);
  const options = { lite: touch, flat: false };
  const scene = createScene({ ...course, ground: [], walls: [], terrain: [], checkpoints: [] }, options);
  stripPlainGround(scene);
  const map = createQuarterScene(course, options);
  scene.add(map.group);
  const cars = createTrafficView(scene, { lite: touch });
  const vehicle = getVehicleConfig('lodgy');
  const look = conditionsLook('night', 'clear');
  // As game.ts does on a real GPU: phones get the sky's light too, and no shadows.
  const conditions = applyConditions(scene, look, touch, vehicle.halfExtents, true, !touch);
  applySky(renderer, scene, look, 'night', true, 'clear', 'night');
  configureRenderer(renderer, look, !touch);
  const car = createVehicleMesh(vehicle, false, touch);
  scene.add(car);
  const place = (x, z, yaw) => {
    car.position.set(x, quarterHeight(z) + 0.9, z);
    car.rotation.set(0, yaw, 0);
  };
  const camera = new THREE.PerspectiveCamera(62, size.width / size.height, 0.1, 1000);
  renderer.info.autoReset = false;
  let now = 1;
  const shoot = (from, to, state = {}) => {
    camera.position.set(...from);
    camera.lookAt(...to);
    camera.updateMatrixWorld();
    place(...(state.car ?? [43, 290, 0]));
    for (let i = 0; i < 8; i++) {
      now += 0.1;
      map.update({ camera, now, parked: state.parked === true, signal: state.signal ?? null });
      cars.update(TRAFFIC, now);
    }
    conditions.update(camera.position, 0, new THREE.Vector3(...to));
    renderer.info.reset();
    renderer.render(scene, camera);
    renderer.getContext().finish();
    return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
  };
  // From along every road, four ways, as the car's camera is; the worst counts.
  const measure = () => {
    const worst = { calls: 0, triangles: 0, points: 0 };
    for (const e of QUARTER_ROADS.edges) {
      if (e.closed) continue;
      const [ax, az] = QUARTER_ROADS.nodes[e.from];
      const [bx, bz] = QUARTER_ROADS.nodes[e.to];
      const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 30));
      for (let i = 0; i < n; i++) {
        const x = ax + ((bx - ax) * (i + 0.5)) / n;
        const z = az + ((bz - az) * (i + 0.5)) / n;
        const y = quarterHeight(z) + 2.8;
        worst.points++;
        for (let k = 0; k < 4; k++) {
          const a = (k * Math.PI) / 2;
          const cost = shoot([x, y, z], [x + Math.sin(a) * 10, y - 0.8, z + Math.cos(a) * 10], { car: [x, z, a + Math.PI] });
          if (cost.calls > worst.calls) Object.assign(worst, { calls: cost.calls, callsAt: [Math.round(x), Math.round(z), k] });
          if (cost.triangles > worst.triangles) Object.assign(worst, { triangles: cost.triangles, trianglesAt: [Math.round(x), Math.round(z), k] });
        }
      }
    }
    return worst;
  };
  return { shoot, measure, started, bay: QUARTER_BAY };
}

build().then(({ shoot, measure, started }) => {
  window.shoot = shoot;
  window.measure = measure;
  window.result = { loadMs: performance.now() - started };
}, (error) => { window.result = { error: String(error?.stack ?? error) }; });
