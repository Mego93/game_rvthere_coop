// Builds Sunday's arrival as game.ts does; takes its pictures, counts frames along its three routes and says what they are made of.
import { ARRIVAL_ROUTES, PLAYER_EYE_HEIGHT, TERMINAL_GROUND, getCourse, getVehicleConfig, vec3 } from '@lodgy/shared';
import * as THREE from 'three';
import { ARRIVAL_CAMERA_CEILING } from '../../packages/client/src/render/terminal/terminalCamera.ts';
import { arrivalLook, arrivalSkyTime, warmHemisphere } from '../../packages/client/src/render/arrivalLighting.ts';
import { PODIUM_COLOUR } from '../../packages/client/src/render/arrivalLayout.ts';
import { createArrivalScene } from '../../packages/client/src/render/arrivalScene.ts';
import { applyConditions, conditionsLook, configureRenderer } from '../../packages/client/src/render/conditions.ts';
import { createCorridorTerrain } from '../../packages/client/src/render/corridorMesh.ts';
import { DESKTOP_DECOR, TOUCH_DECOR, courseReach } from '../../packages/client/src/render/decorChunks.ts';
import { applySky, preloadSkies } from '../../packages/client/src/render/environment.ts';
import { preloadGroundTextures } from '../../packages/client/src/render/groundTextures.ts';
import * as models from '../../packages/client/src/render/models.ts';
import { createScene } from '../../packages/client/src/render/scene.ts';
import { cameraPlacement } from '../../packages/client/src/render/shoulderCamera.ts';
import { loadTerminalAssets } from '../../packages/client/src/render/terminal/terminalAssets.ts';
import { TerminalBatch } from '../../packages/client/src/render/terminal/terminalBatch.ts';
import { loadLightPack } from '../../packages/client/src/render/arrivalLight.ts';
import { createVehicleMesh } from '../../packages/client/src/render/vehicleMesh.ts';

const query = new URLSearchParams(location.search);
const touch = query.get('profile') === 'phone';
const time = query.get('time') ?? 'midday';

// With ?detail, who pours how many triangles into which group of the terminal, by the function that asked and the file it came from.
const poured = new Map();
const fileOf = new Map();
if (query.has('detail')) {
  const add = TerminalBatch.prototype.add;
  TerminalBatch.prototype.add = function patched(group, zone, surface, geometry, options) {
    if (options?.levels !== undefined && (options.levels & 1) === 0) return add.call(this, group, zone, surface, geometry, options);
    const file = fileOf.get(geometry.uuid);
    const stack = file ? '' : new Error().stack.split('\n').slice(2, 7).map((line) => /at (?:Module\.)?(\w+)/.exec(line)?.[1]).filter((name) => name && !['pour', 'block', 'tube', 'ball', 'slab', 'panel', 'ring', 'shape'].includes(name))[0];
    const key = `${group}|${file ?? `${stack} ${geometry.type}`}`;
    const entry = poured.get(key) ?? { triangles: 0, pieces: 0 };
    entry.triangles += (geometry.index?.count ?? geometry.getAttribute('position').count) / 3;
    entry.pieces++;
    poured.set(key, entry);
    return add.call(this, group, zone, surface, geometry, options);
  };
}

async function build() {
  const times = {};
  const timed = async (name, run) => {
    const at = performance.now();
    const out = await run();
    times[name] = Math.round(performance.now() - at);
    return out;
  };
  const started = performance.now();
  // The lobby loads these before the day starts.
  await timed('lobby', () => Promise.all([models.preloadAssets(touch), preloadGroundTextures(!touch), preloadSkies()]));
  await document.fonts.ready;
  if (query.has('detail')) {
    const assets = await loadTerminalAssets();
    for (const name of (await import('../../packages/client/src/render/terminal/terminalAssets.ts')).TERMINAL_MODEL_NAMES) assets.model(name)?.traverse((o) => o.isMesh && fileOf.set(o.geometry.uuid, `file:${name}`));
    for (const key of ['airport.seatsRow', 'airport.luggageTrolley', 'airport.baggageCart', 'airport.bin', 'airport.trafficCone']) models.instantiate(key)?.traverse((o) => o.isMesh && fileOf.set(o.geometry.uuid, `file:${key}`));
  }
  const course = getCourse('arrival');
  const size = touch ? { width: 844, height: 390 } : { width: 1280, height: 720 };
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(size.width, size.height);
  document.body.append(renderer.domElement);
  renderer.localClippingEnabled = true;
  const options = { lite: touch, flat: false };
  const opened = performance.now();
  const scene = await timed('plain', () => createScene({ ...course, walls: [], ground: course.ground.filter((box) => !TERMINAL_GROUND.includes(box)) }, { ...options, kerb: PODIUM_COLOUR, wholeTerrain: true }));
  const land = createCorridorTerrain(course, Math.min((touch ? TOUCH_DECOR : DESKTOP_DECOR).radius, courseReach('arrival')), options);
  if (land) scene.add(land.group);
  const arrival = await timed('arrival', () => createArrivalScene(course, { ...options, timeOfDay: time }));
  scene.add(arrival.group);
  // The terminal's furniture is poured once its files are in.
  await timed('arrivalFiles', () => Promise.all([loadTerminalAssets(), loadLightPack()]));
  await timed('furnish', async () => {
    while (!arrival.outdoors || !arrival.terminal.group.getObjectByName('terminal:sheet:baked')) await new Promise((done) => setTimeout(done, 5));
    if (!query.has('detail')) return;
    poured.clear();
    arrival.terminal.build(await loadTerminalAssets(), await loadLightPack());
  });
  const vehicle = getVehicleConfig('lodgy');
  const look = arrivalLook(conditionsLook(time, 'clear'), time);
  const conditions = applyConditions(scene, look, touch, vehicle.halfExtents, true, !touch);
  warmHemisphere(scene);
  applySky(renderer, scene, look, arrivalSkyTime(time), true, 'clear', time);
  configureRenderer(renderer, look, !touch);
  const car = createVehicleMesh(vehicle, false, touch);
  const spawn = course.checkpoints[0].spawn;
  car.position.set(spawn.pos.x, spawn.pos.y, spawn.pos.z);
  car.quaternion.copy(spawn.rot);
  scene.add(car);

  const camera = new THREE.PerspectiveCamera(60, size.width / size.height, 0.1, 1000);
  const boxes = [...course.ground, ...course.walls, ARRIVAL_CAMERA_CEILING];
  renderer.info.autoReset = false;
  let parts = null;
  const count = (mesh, pass) => {
    if (!parts) return;
    const geometry = mesh.geometry;
    const triangles = Math.min(geometry.drawRange.count, geometry.index?.count ?? geometry.getAttribute('position').count) / 3 * (mesh.isInstancedMesh ? mesh.count : 1);
    const names = [];
    for (let o = mesh; o && o !== scene; o = o.parent) if (o.name) names.unshift(o.name);
    const key = `${pass}|${names.join('/') || 'unnamed'}`;
    const entry = parts.get(key) ?? { calls: 0, triangles: 0 };
    entry.calls++;
    entry.triangles += triangles;
    parts.set(key, entry);
  };
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const before = o.onBeforeRender;
    o.onBeforeRender = (...given) => {
      before.apply(o, given);
      count(o, 'seen');
    };
    o.onBeforeShadow = () => count(o, 'shadow');
  });
  const shoot = (feet, yaw, pitch = 0) => {
    const { position, target } = cameraPlacement(vec3(feet[0], feet[1] + PLAYER_EYE_HEIGHT, feet[2]), yaw, pitch, boxes);
    camera.position.set(position.x, position.y, position.z);
    camera.lookAt(target.x, target.y, target.z);
    camera.updateMatrixWorld();
    for (const mesh of arrival.outdoors?.meshes ?? []) if (mesh.gaze) mesh.gaze.camera = camera;
    land?.update({ x: position.x, z: position.z }, 0, true);
    arrival.update(camera.position, vec3(...feet));
    conditions.update(camera.position, 0, vec3(...feet));
    renderer.info.reset();
    renderer.render(scene, camera);
    return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
  };
  // Every few metres of the three routes, four ways; the frames are drawn very small, which counts the same.
  const measure = (step = 4) => {
    renderer.setSize(size.width / 20, size.height / 20, false);
    const zones = {};
    const worst = { calls: { calls: 0 }, triangles: { triangles: 0 }, frames: 0 };
    const seen = new Set();
    for (const route of ARRIVAL_ROUTES) {
      for (let i = 0; i + 1 < route.points.length; i++) {
        const [a, b] = [route.points[i], route.points[i + 1]];
        const n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / step));
        for (let k = 0; k < n; k++) {
          const feet = ['x', 'y', 'z'].map((axis) => Math.round((a[axis] + (b[axis] - a[axis]) * (k / n)) * 10) / 10);
          if (seen.has(feet.join())) continue;
          seen.add(feet.join());
          for (let turn = 0; turn < 4; turn++) {
            const yaw = (turn * Math.PI) / 2;
            const cost = { ...shoot(feet, yaw), feet, turn };
            worst.frames++;
            const zone = window.zoneAt(feet[0], feet[1] + 1, feet[2]);
            const area = (zones[zone] ??= { calls: 0, triangles: 0 });
            area.calls = Math.max(area.calls, cost.calls);
            area.triangles = Math.max(area.triangles, cost.triangles);
            if (cost.calls > worst.calls.calls) worst.calls = cost;
            if (cost.triangles > worst.triangles.triangles) worst.triangles = cost;
          }
        }
      }
    }
    renderer.setSize(size.width, size.height);
    return { ...worst, zones };
  };
  const breakdown = (feet, yaw, pitch) => {
    parts = new Map();
    shoot(feet, yaw, pitch);
    const out = [...parts].map(([name, cost]) => ({ name, ...cost })).sort((x, y) => y.triangles - x.triangles);
    parts = null;
    return out;
  };
  const first = performance.now();
  shoot([0, 0, 22], 0);
  renderer.getContext().finish();
  times.firstFrame = Math.round(performance.now() - first);
  times.open = Math.round(performance.now() - opened);
  times.all = Math.round(performance.now() - started);
  return { shoot, measure, breakdown, times, scene, renderer, arrival };
}

window.zoneAt = (await import('../../packages/client/src/render/terminal/terminalZones.ts')).zoneAt;
build().then((made) => {
  Object.assign(window, made);
  window.result = { times: made.times, memory: made.renderer.info.memory, poured: [...poured].map(([name, cost]) => ({ name, ...cost })).sort((a, b) => b.triangles - a.triangles) };
}, (error) => { window.result = { error: String(error?.stack ?? error) }; });
