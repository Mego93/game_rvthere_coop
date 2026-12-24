import { PALAIS_BOUNDS, PALAIS_LUIZ, PALAIS_SEATS, PALAIS_TABLE, palaisFloorAt, type BuiltCourse, type DinnerView } from '@lodgy/shared';
import * as THREE from 'three';
import type { Look } from './conditions';
import { RoomKit } from './palaisKit';
import { fillOfPart, foodAt, lightOfPart, type ActFriend } from './palaisActing';
import { createDinnerFriends, createLuizGuest } from './palaisFriends';
import { createRoomMaterials, type FollowSpot } from './palaisMaterials';
import { createPalaisPeople, type PalaisAct } from './palaisPeople';
import { BALL, buildPalais, palaisAmbient } from './palaisRooms';
import { createPools } from './palaisPools';
import { pizzaGeometry, tajineGeometry } from './palaisProps';
import { PALAIS_LAYERS } from './palaisSheet';

export interface RoomView {
  seconds: number;
  viewer: { x: number; y: number; z: number };
}

export interface RoomScene {
  group: THREE.Group;
  // With `dinner` the evening follows it and `act` is not read; `friends` are those who are here, where they are.
  update(view: RoomView & { act?: PalaisAct; dinner?: DinnerView | null; friends?: readonly ActFriend[] }): void;
  // The photographer's flash.
  flash?(): void;
  // Where the follow spots are.
  lit?(): readonly FollowSpot[];
  // Lights a figure of the game (a friend, Luiz) by the room's lamps, as its own people are.
  light(figure: THREE.Object3D): void;
  dispose(): void;
}

// A step after a stall must not throw everybody across the room.
export const MAX_STEP = 0.1;

export function lightFigures(material: THREE.Material): (figure: THREE.Object3D) => void {
  return (figure) => figure.traverse((node) => {
    const mesh = node as THREE.SkinnedMesh;
    if (mesh.isSkinnedMesh && mesh.geometry.getAttribute('color')) mesh.material = material;
  });
}

// Every small mirror of the ball shows something else.
function mirrorTiles(across: number, down: number): THREE.DataTexture {
  const data = new Uint8Array(across * down * 4);
  const tones = [[255, 236, 200], [40, 46, 70], [120, 150, 235], [16, 18, 30], [220, 80, 96], [70, 76, 100], [235, 240, 255], [30, 32, 48]];
  for (let i = 0; i < across * down; i++) data.set([...tones[(i * 7 + Math.floor(i / across) * 3 + ((i * i) % 5)) % tones.length]!, 255], i * 4);
  const texture = new THREE.DataTexture(data, across, down);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createPalaisScene(_course: BuiltCourse, { lite }: { lite: boolean }): RoomScene {
  const group = new THREE.Group();
  group.name = 'palais';
  const materials = createRoomMaterials(PALAIS_LAYERS, { z0: -5.3, z1: 8.5, y: 0.3 }, lite);
  const kit = new RoomKit(materials);
  buildPalais(kit);
  const b = PALAIS_BOUNDS;
  materials.light({ bounds: { x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1, y0: -0.2, y1: 6.8 }, cell: lite ? 0.55 : 0.32, lamps: kit.lamps, walls: kit.blocks, ambient: palaisAmbient });
  materials.ball(BALL.x, BALL.y, BALL.z, 15);
  const built = kit.flush(group);

  const facets = new THREE.SphereGeometry(BALL.r, lite ? 16 : 24, lite ? 10 : 15).toNonIndexed();
  facets.computeVertexNormals();
  const tones = mirrorTiles(lite ? 16 : 24, lite ? 10 : 15);
  const ball = new THREE.Mesh(facets, materials.model(tones, false, 0xffffff, 1, 0.7, 0.25));
  ball.name = 'mirror-ball';
  ball.position.set(BALL.x, BALL.y, BALL.z);
  group.add(ball);

  const people = createPalaisPeople(group, materials.figure, { lite, model: materials.model });
  let act: PalaisAct = 'evening';
  let light = 1;
  let fill = fillOfPart(undefined);
  // The spots come up and go down instead of jumping.
  let shown: FollowSpot[] = [];
  const pools = createPools();
  group.add(pools.mesh);
  // One dish for every chair, made once and shown when its friend is served.
  const dishes = { tajine: tajineGeometry(), pizza: pizzaGeometry() };
  for (const geometry of Object.values(dishes)) geometry.userData.shared = true;
  const top = (palaisFloorAt(PALAIS_TABLE.x, PALAIS_TABLE.z) ?? 0) + PALAIS_TABLE.h;
  const places = new Map(PALAIS_SEATS.map(({ id, seat }) => {
    const [dx, dz] = [-Math.sin(seat.yaw), -Math.cos(seat.yaw)];
    const inward = Math.abs(dx) > 0.5 ? 0.56 : 0.5;
    const mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(dishes.tajine, materials.figure);
    mesh.name = `dish-${id}`;
    mesh.visible = false;
    mesh.position.set(seat.x + dx * inward, top + 0.015, seat.z + dz * inward);
    group.add(mesh);
    return [id, mesh];
  }));
  const relight = lightFigures(materials.figure);
  const luiz = createLuizGuest(group, relight);
  const luizActing = createDinnerFriends();
  let clock = 0;
  return {
    group,
    update(view) {
      const seconds = Math.min(MAX_STEP, Math.max(0, view.seconds));
      if (view.act) act = view.act;
      clock += seconds;
      materials.update(seconds);
      const { dinner } = view;
      luiz.dinner(dinner, luizActing, seconds, clock);
      const part = dinner?.part ?? (act === 'finale' ? 'finale' : undefined);
      const quick = Math.min(1, seconds * 2.5);
      light += ((part ? lightOfPart(part) : 1) - light) * quick;
      fill += (fillOfPart(part) - fill) * quick;
      materials.dim(light);
      materials.fill(fill);
      const served = dinner ? foodAt(dinner.part, view.friends ?? [], dinner.luizGuest) : [];
      for (const [id, mesh] of places) {
        const dish = served.find((entry) => entry.seat === id);
        mesh.visible = dish !== undefined;
        if (dish) mesh.geometry = dishes[dish.kind];
      }
      for (const glow of built.glows) glow.update(seconds);
      ball.rotation.y -= seconds * 0.12;
      people.update({ seconds, viewer: view.viewer, act, dinner, friends: view.friends });
      const wanted = people.lit!();
      shown = wanted.map((s, i) => {
        const was = shown[i]?.strength ?? 0;
        return { ...s, strength: was + (s.strength - was) * Math.min(1, seconds * 4) };
      });
      materials.spots(shown);
      pools.set(shown);
      const glare = people.glare!();
      materials.flare(glare.x, glare.y, glare.z, glare.strength);
    },
    flash: () => people.flash!(),
    lit: () => shown,
    light: relight,
    dispose() {
      luiz.dispose();
      pools.dispose();
      people.dispose();
      built.dispose();
      facets.dispose();
      tones.dispose();
      dishes.tajine.dispose();
      dishes.pizza.dispose();
      materials.dispose();
      group.clear();
    },
  };
}

// Deep night: the place brings its own light, the sky is all but black and the game's own lamps stay off.
export function palaisLook(look: Look): Look {
  return {
    ...look, sky: 0x060a1c, sunColour: 0x8fa3ff, sunIntensity: 0.12, ambient: 0.35, environmentIntensity: 0.25, backgroundIntensity: 0.1, hdriBackground: false, exposure: 1, rain: false, headlights: false, playerLights: false,
    fog: { colour: 0x060a1c, near: 60, far: 300 },
  };
}
