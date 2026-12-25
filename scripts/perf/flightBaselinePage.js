// Draws the flight as the game would, with six of the game's figures standing in for the friends.
import { CHARACTER_IDS, defaultAppearance, vec3 } from '@lodgy/shared';
import * as THREE from 'three';
import { applyConditions, configureRenderer } from '../../packages/client/src/render/conditions.ts';
import { createFlightScene } from '../../packages/client/src/render/flight/flightScene.ts';
import { createAnimator } from '../../packages/client/src/render/humanAnimator.ts';
import { createHuman, lookFor, setLiteHumans } from '../../packages/client/src/render/humanRig.ts';
import * as models from '../../packages/client/src/render/models.ts';
import { VIEWS } from './flightViews.js';

const touch = new URLSearchParams(location.search).get('profile') === 'phone';

async function build() {
  setLiteHumans(touch);
  await models.preloadAssets(touch);
  const size = touch ? { width: 844, height: 390 } : { width: 1280, height: 720 };
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(size.width, size.height);
  document.body.append(renderer.domElement);
  const camera = new THREE.PerspectiveCamera(touch ? 62 : 60, size.width / size.height, 0.1, 1000);
  renderer.info.autoReset = false;

  return (name) => {
    const shot = VIEWS.find((v) => v.name === name);
    const scene = new THREE.Scene();
    const flight = createFlightScene({ lite: touch });
    scene.add(flight.group);
    camera.position.set(...shot.from);
    camera.lookAt(...shot.to);
    camera.updateMatrixWorld();
    const basketY = shot.basketY ?? 0;
    const friends = {};
    const poses = [];
    const figures = shot.friends.map((friend, i) => {
      const id = CHARACTER_IDS[i];
      const pos = vec3(friend.x, friend.y, friend.z);
      friends[id] = { state: friend.state, left: friend.left ?? 0, help: friend.help ?? 0, health: 70, falls: 0, missing: ['top', 'trousers', 'jacket', 'leftShoe', 'rightShoe', 'sock', 'secondSock', 'scarf', 'glove'], bag: friend.bag ?? [] };
      poses.push({ id, pos, yaw: friend.yaw, velocity: vec3(...(friend.velocity ?? [0, 0, 0])), grounded: friend.grounded ?? true });
      const human = createHuman(lookFor(defaultAppearance(id)));
      const root = new THREE.Group();
      human.root.rotation.y = Math.PI;
      root.add(human.root);
      root.position.set(pos.x, pos.y, pos.z);
      root.rotation.y = friend.yaw;
      // One's own body is not drawn in first person.
      root.visible = shot.self !== id;
      scene.add(root);
      const animator = createAnimator(human);
      if (friend.emote) animator.emote(friend.emote, 0);
      for (let k = 0; k < 12; k++) animator.update({ base: friend.clip ?? 'idle' }, 0.1, 0.1 * (k + 1));
      return root;
    });
    const view = {
      part: shot.part,
      left: 30,
      stop: shot.part.startsWith('stop') || shot.part.startsWith('ride') ? Number(shot.part.slice(4)) : shot.part === 'takeoff' ? 1 : 4,
      level: 0,
      basketY,
      burn: shot.burn ?? null,
      burner: null,
      friends,
      things: shot.things ?? [],
      gas: shot.gas ?? [],
      absent: [],
      drift: { part: shot.part, t: shot.t },
    };
    const conditions = applyConditions(scene, flight.look(), touch, vec3(1, 1, 2), false, !touch);
    // Twice: the first frame builds what the second one poses.
    for (let k = 0; k < 2; k++) flight.update({ view, seconds: shot.seconds + k * 0.016, dt: 0.016, camera: camera.position, friends: poses, self: shot.self ?? null });
    const look = flight.look();
    configureRenderer(renderer, look, !touch);
    conditions.setLook(look, 1);
    conditions.update(camera.position, 0, vec3(0, basketY, 0));
    renderer.info.reset();
    renderer.render(scene, camera);
    renderer.getContext().finish();
    const cost = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
    conditions.dispose();
    flight.dispose();
    for (const figure of figures) figure.removeFromParent();
    return cost;
  };
}

build().then((shoot) => {
  window.shoot = shoot;
  window.names = VIEWS.map((v) => v.name);
  window.ready = true;
}, (error) => { document.body.textContent = String(error?.stack ?? error); throw error; });
