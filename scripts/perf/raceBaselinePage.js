// Builds one race course's world as game.ts does and reports what a frame costs at five route points.
import { getCourse, getCourseDef, getVehicleConfig, vec3 } from '@lodgy/shared';
import * as THREE from 'three';
import { createAgafayScene } from '../../packages/client/src/render/agafayScene.ts';
import { applyConditions, conditionsLook, configureRenderer } from '../../packages/client/src/render/conditions.ts';
import { createCorridorTerrain } from '../../packages/client/src/render/corridorMesh.ts';
import { DESKTOP_DECOR, TOUCH_DECOR } from '../../packages/client/src/render/decorChunks.ts';
import * as courses from '../../packages/client/src/render/courseModels.ts';
import * as road from '../../packages/client/src/render/roadDecals.ts';
import * as blend from '../../packages/client/src/render/groundBlend.ts';
import { createDecorRenderer } from '../../packages/client/src/render/decorRenderer.ts';
import { preloadGroundTextures, tintFor } from '../../packages/client/src/render/groundTextures.ts';
import * as models from '../../packages/client/src/render/models.ts';
import { createScene } from '../../packages/client/src/render/scene.ts';
import { surfaceYAt, terrainHeight } from '../../packages/client/src/render/terrain.ts';
import { createVehicleMesh } from '../../packages/client/src/render/vehicleMesh.ts';
import { decorFor } from '../../packages/client/src/render/warm.ts';
import * as airportSights from '../../packages/client/src/render/airportSights.ts';
import * as stageBackdrop from '../../packages/client/src/render/backdrop.ts';
import * as stageFlags from '../../packages/client/src/render/flags.ts';
import * as mountain from '../../packages/client/src/render/mountainScenery.ts';
import { worldVehicleId } from '../../packages/client/src/render/worldVehicle.ts';

const extras = { flags: stageFlags, backdrop: stageBackdrop, sights: airportSights };

export const POINTS = [0.1, 0.3, 0.5, 0.7, 0.9];

async function measure(courseId, touch) {
  const started = performance.now();
  await Promise.all([models.preloadAssets(touch), preloadGroundTextures(!touch)]);
  const course = getCourse(courseId);
  const theme = getCourseDef(courseId).theme;
  // forDevice is absent before step 43c's dressing.
  const placements = courses?.forDevice?.(decorFor(courseId), touch) ?? decorFor(courseId);
  // Absent before step 43c, when every file was part of the preload.
  await models.loadModels?.([...placements.map((p) => p.model), ...(courseId === 'mountain' ? courses.SCENERY_MODELS : [])], touch);
  const tint = tintFor(theme);
  const size = touch ? { width: 844, height: 390 } : { width: 1280, height: 720 };
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(size.width, size.height);
  document.body.append(renderer.domElement);
  // Absent before step 43c's dressing.
  const ground = theme && blend?.createGroundLook(course.route, theme, { lite: touch });
  const scene = createScene(course, { lite: touch, tint, ground });
  const decals = theme && road?.createRoadDecals(course, getCourseDef(courseId));
  if (decals) scene.add(decals.group);
  const decor = createDecorRenderer(placements, course.route, { touch, softwareGl: false, theme });
  scene.add(decor.group);
  // The dressing's own meshes, absent before step 43c.
  if (extras && theme) {
    scene.add(extras.flags.createFlags(placements).group, extras.backdrop.createStageBackdrop(theme).group);
    if (courseId === 'airport-road') scene.add(extras.sights.createAirportSights(course).group);
  }
  const terrain = createCorridorTerrain(course, (touch ? TOUCH_DECOR : DESKTOP_DECOR).radius, { lite: touch, tint, ground });
  if (terrain) scene.add(terrain.group);
  if (courseId === 'agafay') scene.add(createAgafayScene(course).group);
  const scenery = theme === 'mountain' ? mountain.createMountainScenery(course, { lite: touch }) : null;
  if (scenery) scene.add(scenery.group);
  const vehicle = getVehicleConfig(worldVehicleId(courseId, 'lodgy', courseId === 'agafay'));
  const look = conditionsLook('midday', 'clear');
  const conditions = applyConditions(scene, look, touch, vehicle.halfExtents, false, !touch);
  configureRenderer(renderer, look, !touch);
  const mesh = createVehicleMesh(vehicle, false, touch);
  scene.add(mesh);
  const camera = new THREE.PerspectiveCamera(60, size.width / size.height, 0.1, 1000);
  const lengths = [0];
  for (let i = 1; i < course.route.length; i++) lengths.push(lengths[i - 1] + Math.hypot(course.route[i][0] - course.route[i - 1][0], course.route[i][1] - course.route[i - 1][1]));
  renderer.info.autoReset = false;
  const points = [];
  let loadMs = 0;
  let clock = 0;
  for (const share of POINTS) {
    const along = share * lengths.at(-1);
    const i = Math.max(1, lengths.findIndex((l) => l >= along));
    const [x0, z0] = course.route[i - 1];
    const [x1, z1] = course.route[i];
    const span = lengths[i] - lengths[i - 1] || 1;
    const t = (along - lengths[i - 1]) / span;
    const x = x0 + (x1 - x0) * t;
    const z = z0 + (z1 - z0) * t;
    const tx = (x1 - x0) / span;
    const tz = (z1 - z0) / span;
    const y = surfaceYAt(course, x, z) ?? terrainHeight(course, x, z);
    camera.position.set(x - tx * 9, y + 4, z - tz * 9);
    camera.lookAt(x + tx * 5, y + 1, z + tz * 5);
    mesh.position.set(x, y + 1, z);
    mesh.rotation.y = Math.atan2(-tx, -tz);
    clock += 10;
    decor.update(camera.position, clock);
    terrain?.update(camera.position, clock, true);
    conditions.update(camera.position, 0, vec3(x, y, z));
    renderer.info.reset();
    renderer.render(scene, camera);
    renderer.getContext().finish();
    loadMs ||= performance.now() - started;
    points.push({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles });
  }
  // For raceViews.mjs, which takes pictures of the world just measured.
  window.world = { roadHeight: (x, z) => surfaceYAt(course, x, z) ?? terrainHeight(course, x, z), course, scene, renderer, camera, decor, terrain, conditions, scenery, mesh, clock };
  return { points, loadMs };
}

const query = new URLSearchParams(location.search);
measure(query.get('course'), query.get('profile') === 'phone').then(
  (result) => { window.result = result; },
  (error) => { window.result = { error: String(error?.stack ?? error) }; },
);
