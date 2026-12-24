import { PALAIS_DANCES, PALAIS_SEATS, defaultAppearance, dinnerSeat, vec3, type DinnerView, type PlayerSnapshot } from '@lodgy/shared';
import * as THREE from 'three';
import { beforeAll, describe, expect, test, vi } from 'vitest';
import type { HumanSources } from './models';
import { loadHumanSources } from './modelTestHelper';
import { createDinnerFriends } from './palaisFriends';
import { createPlayerMesh } from './playerMesh';

const human = vi.hoisted(() => ({ sources: null as unknown }));
vi.mock('./models', async (original) => ({ ...(await original<typeof import('./models')>()), humanSources: () => human.sources as HumanSources | null }));

beforeAll(async () => {
  human.sources = await loadHumanSources();
  // Name tags draw on a canvas.
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => ({ width: 1 }), set: () => true }), width: 0, height: 0 }) });
}, 60_000);

const chair = PALAIS_SEATS.find((s) => s.id === dinnerSeat('rafael'))!.seat;
const at = (x: number, z: number): PlayerSnapshot => ({ playerId: 'p', pos: vec3(x, chair.y, z), yaw: 2, seat: null, downed: null, respawnIn: null }) as unknown as PlayerSnapshot;
const view = (over: Partial<DinnerView> = {}): DinnerView => ({ part: 'meal', left: 10, friends: {}, luizGuest: false, ...over });
const figure = () => createPlayerMesh('R', '#ff0000', defaultAppearance('rafael'));
const bone = (mesh: THREE.Group, name: string) => {
  mesh.updateMatrixWorld(true);
  return mesh.getObjectByName(name)!.getWorldPosition(new THREE.Vector3());
};
const gesture = (choice: 'menu' | 'phone' | 'ceiling') => view({ part: 'fire', friends: { rafael: { dances: 0, good: 0, paid: 0, dodged: 0, gesture: choice } } });
const settle = (run: () => void) => {
  for (let i = 0; i < 40; i++) run();
};

describe('the friends at the dinner', () => {
  test('leaves the arrival to the game, then sits each on his own chair, facing the table', () => {
    const friends = createDinnerFriends();
    const mesh = figure();
    expect(friends.act(mesh, at(chair.x, chair.z), 'rafael', view({ part: 'arrival' }), 0.05, 1)).toBe(false);
    expect(friends.act(mesh, at(chair.x, chair.z), 'rafael', view(), 0.05, 1)).toBe(true);
    expect(mesh.rotation.y).toBeCloseTo(chair.yaw);
    expect(Math.hypot(mesh.position.x - chair.x, mesh.position.z - chair.z)).toBeLessThan(0.35);
    expect(mesh.position.y).toBeLessThan(chair.y + 0.2);
  });

  test('each gesture shows: the menu before the face, the phone at the ear, the eyes on the ceiling', () => {
    const friends = createDinnerFriends();
    const mesh = figure();
    let now = 1;
    const play = (v: DinnerView) => settle(() => friends.act(mesh, at(chair.x, chair.z), 'rafael', v, 0.05, (now += 0.05)));
    const forward = () => new THREE.Vector3(-Math.sin(mesh.rotation.y), 0, -Math.cos(mesh.rotation.y));
    play(view());
    const restHand = bone(mesh, 'hand_r');
    play(gesture('menu'));
    const menu = mesh.getObjectByName('menu-card')!;
    expect(menu.visible).toBe(true);
    const head = bone(mesh, 'Head');
    const card = menu.getWorldPosition(new THREE.Vector3());
    expect(card.sub(head).dot(forward())).toBeGreaterThan(0.1);
    play(gesture('phone'));
    expect(menu.visible).toBe(false);
    expect(mesh.getObjectByName('hand-phone')!.visible).toBe(true);
    expect(bone(mesh, 'hand_r').distanceTo(bone(mesh, 'Head'))).toBeLessThan(0.35);
    const level = mesh.getObjectByName('Head')!.getWorldQuaternion(new THREE.Quaternion());
    play(gesture('ceiling'));
    const up = mesh.getObjectByName('Head')!.getWorldQuaternion(new THREE.Quaternion());
    expect(up.angleTo(level)).toBeGreaterThan(0.3);
    // And it all goes when the tip is over.
    play(view());
    expect(mesh.getObjectByName('hand-phone')!.visible).toBe(false);
    expect(bone(mesh, 'hand_r').distanceTo(restHand)).toBeLessThan(0.12);
  });

  test('claps with the beat while others dance, hands meeting on it', () => {
    const friends = createDinnerFriends();
    const mesh = figure();
    let now = 1;
    const gap = (beatStartIn: number) => {
      const v = view({ part: 'dances1', wave: { invited: ['huu'], accepted: ['huu'], beatStartIn, period: 1, beats: 12 } });
      settle(() => friends.act(mesh, at(chair.x, chair.z), 'rafael', v, 0.05, (now += 0.05)));
      return bone(mesh, 'hand_r').distanceTo(bone(mesh, 'hand_l'));
    };
    expect(gap(-3)).toBeLessThan(gap(-3.5) - 0.1);
  });

  test('a dancer\'s partner stands on the floor at the dance spot, facing her', () => {
    const friends = createDinnerFriends();
    const mesh = figure();
    const spot = PALAIS_DANCES[0]!.friend;
    const v = view({ part: 'dances1', wave: { invited: ['rafael'], accepted: ['rafael'], beatStartIn: -2, period: 1, beats: 12 } });
    settle(() => friends.act(mesh, at(spot.x, spot.z), 'rafael', v, 0.05, 2));
    expect(Math.abs(Math.atan2(Math.sin(mesh.rotation.y - spot.yaw), Math.cos(mesh.rotation.y - spot.yaw)))).toBeLessThan(0.5);
    expect(Math.hypot(mesh.position.x - spot.x, mesh.position.z - spot.z)).toBeLessThan(0.2);
  });
});
