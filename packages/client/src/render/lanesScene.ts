import { LANES_TREES, lanesOutside, terrainHeightAt, type BuiltCourse, type SearchView, type Vec3 } from '@lodgy/shared';
import * as THREE from 'three';
import { buildLanesDress } from './lanesDress';
import { buildLanesLand } from './lanesLand';
import { createLanesRide } from './lanesRide';
import { createLanesSky } from './lanesSky';
import { createLanesVehicles, type Reaction } from './lanesVehicles';
import { mergeStatic } from './mergeStatic';
import { fitted, hasModel, instantiate, instantiateFar } from './models';
import type { SceneOptions } from './groundTextures';
import { seeded } from './villaKit';

export interface LanesScene {
  group: THREE.Group;
  // `search` is null during the ride, which shows the track and the balloons from where the shuttle stops.
  update(args: { search: SearchView | null; ride: { left: number; ending: boolean } | null; feet: Vec3 | null; camera: THREE.PerspectiveCamera; now: number }): void;
  react(kind: Reaction, pos: Vec3, now: number): void;
  dispose(): void;
}

// The olives: those of the walkable groves, and more beyond the walls.
export function scenicTrees(course: BuiltCourse, count: number): { x: number; y: number; z: number; yaw: number; size: number }[] {
  const random = seeded(71);
  const trees: { x: number; y: number; z: number; yaw: number; size: number }[] = [];
  const stand = (x: number, z: number, yaw: number, size: number) => trees.push({ x, y: (terrainHeightAt(course, x, z) ?? 0) - 0.08, z, yaw, size });
  for (const tree of LANES_TREES) stand(tree.x, tree.z, tree.yaw, tree.size);
  for (let tries = 0; tries < 6000 && trees.length < LANES_TREES.length + count; tries++) {
    const [x, z] = [random() * 180 - 95, random() * 180 - 90];
    const out = lanesOutside(x, z);
    // Near enough to a wall to be seen over it.
    if (out < 2.4 || out > 13 || trees.some((t) => Math.hypot(t.x - x, t.z - z) < 5.5)) continue;
    stand(x, z, random() * 6.3, 3.8 + random() * 2.2);
  }
  return trees;
}

export function createLanesScene(course: BuiltCourse, options: SceneOptions = {}): LanesScene {
  const lite = options.lite === true;
  const group = new THREE.Group();
  const land = buildLanesLand(course, lite);
  group.add(land);
  const dress = buildLanesDress(course, lite);
  group.add(dress.group);

  const groves = new THREE.Group();
  if (hasModel('decor.tree.olive'))
    scenicTrees(course, lite ? 70 : 130).forEach((tree, index) => {
      // A phone draws in full only the trees one can walk among; those behind the walls are the flat far ones.
      const far = lite && index >= LANES_TREES.length ? instantiateFar('decor.tree.olive') : null;
      const olive = fitted(far ?? instantiate('decor.tree.olive')!, { y: tree.size }, tree.yaw);
      olive.position.set(tree.x, tree.y, tree.z);
      olive.traverse((object) => (object.receiveShadow = true));
      groves.add(olive);
    });
  group.add(groves);
  mergeStatic(group, [groves], 100);

  const sky = createLanesSky();
  group.add(sky.mesh);
  const vehicles = createLanesVehicles(course, lite);
  group.add(vehicles.group);

  const cut = createLanesRide(lite);
  group.add(cut.group);

  let dawn = 0;
  return {
    group,
    update({ search, ride, feet, camera, now }) {
      dress.update(now);
      // Whatever stands in the lanes is put away during the cut.
      for (const child of group.children) child.visible = ride === null || child === sky.mesh;
      if (ride) cut.frame({ ...ride, camera, now });
      else {
        cut.hide();
        vehicles.update({ vehicles: search?.vehicles ?? null, called: search?.called === true, feet, eye: camera.position, now });
      }
      // By the ride the pink has come.
      sky.update(ride ? Math.max(75, dawn) : (search?.dawn ?? 0), camera.position);
      dawn = search?.dawn ?? dawn;
    },
    react(kind, pos, now) {
      vehicles.react(kind, pos, now);
    },
    dispose() {
      sky.dispose();
      vehicles.dispose();
      cut.dispose();
      dress.dispose();
    },
  };
}
