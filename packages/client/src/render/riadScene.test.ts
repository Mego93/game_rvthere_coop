import { RIAD_TABLES, SONG_BEAT_SECONDS, defaultAppearance, massageSong, type CharacterId } from '@lodgy/shared';
import * as THREE from 'three';
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { loadHumanSources } from './modelTestHelper';
import type { HumanSources } from './models';
import { MASSEURS } from './riadPeople';
import { createRiadScene, massageCamera, riadLook, type RiadFriend, type RiadScene } from './riadScene';
import { conditionsLook } from './conditions';

const loaded = vi.hoisted(() => ({ sources: null as unknown }));
vi.mock('./models', async (original) => ({ ...(await original<typeof import('./models')>()), humanSources: () => loaded.sources as HumanSources | null }));

beforeAll(async () => {
  loaded.sources = await loadHumanSources();
});

const SONG = massageSong(false);
const camera = new THREE.PerspectiveCamera();
const lying = (id: CharacterId, table: number, more: Partial<RiadFriend> = {}): RiadFriend => ({ id, appearance: defaultAppearance(id), table, place: 'table', ...more });
const run = (scene: RiadScene, friends: RiadFriend[], songTime: number | null, now = 1) => {
  scene.update({ camera, seconds: 0.016, now, massage: null, song: SONG, songTime, friends });
  scene.group.updateMatrixWorld(true);
};
const find = (scene: RiadScene, name: string) => scene.group.getObjectByName(name)!;
const bone = (root: THREE.Object3D, name: string) => root.getObjectByName(name)!.getWorldPosition(new THREE.Vector3());

describe('the riad', () => {
  test('a friend on his table lies along it, face down, under a towel, with his head to the north', () => {
    const scene = createRiadScene({ lite: true });
    run(scene, [lying('huu', 2)], null);
    const root = find(scene, 'friend-huu');
    const table = RIAD_TABLES[2]!;
    const head = bone(root, 'Head');
    const hips = bone(root, 'pelvis');
    expect(Math.abs(head.x - table.x)).toBeLessThan(0.25);
    expect(head.z).toBeLessThan(hips.z - 0.4);
    // His head is at the head of the table, not sunk into it.
    expect(head.z).toBeGreaterThan(table.z - 1);
    expect(head.z).toBeLessThan(table.z - 0.65);
    expect(head.y - table.y).toBeGreaterThan(0.78);
    expect(hips.y - table.y).toBeGreaterThan(0.75);
    expect(hips.y - table.y).toBeLessThan(1.15);
    // Face down: the toes are lower than the heels.
    expect(bone(root, 'ball_l').y).toBeLessThan(bone(root, 'foot_l').y);
    expect(find(scene, 'towel-2').visible).toBe(true);
    expect(find(scene, 'towel-0').visible).toBe(false);
    scene.dispose();
  });

  test('the towel covers the seat of a quiet friend, clear of his shoulders and his feet', () => {
    const scene = createRiadScene({ lite: true });
    run(scene, [lying('huu', 2)], null);
    const root = find(scene, 'friend-huu');
    const towel = find(scene, 'towel-2') as THREE.Mesh;
    const at = towel.geometry.getAttribute('position');
    expect(Array.from(at.array).every(Number.isFinite)).toBe(true);
    const box = new THREE.Box3().setFromBufferAttribute(at as THREE.BufferAttribute).translate(towel.position);
    const hips = bone(root, 'pelvis');
    expect(box.min.z).toBeLessThan(hips.z - 0.1);
    expect(box.min.z).toBeGreaterThan(bone(root, 'neck_01').z + 0.25);
    expect(box.max.z).toBeLessThan(bone(root, 'foot_l').z - 0.12);
    scene.dispose();
  });

  test('he wears no shoes on the table, and his slippers wait on the floor', () => {
    const scene = createRiadScene({ lite: true });
    run(scene, [lying('huu', 2)], null);
    const slippers = find(scene, 'slippers') as THREE.InstancedMesh;
    const matrix = new THREE.Matrix4();
    const worn = Array.from({ length: slippers.count }, (_, i) => (slippers.getMatrixAt(i, matrix), matrix.clone())).filter((m) => m.determinant() !== 0);
    expect(worn).toHaveLength(2);
    for (const m of worn) expect(new THREE.Vector3().setFromMatrixPosition(m).y - RIAD_TABLES[2]!.y).toBeLessThan(0.1);
    scene.dispose();
  });

  test('a yell lifts his head, opens his mouth and kicks one leg, and the masseur does not move', () => {
    const scene = createRiadScene({ lite: true });
    run(scene, [lying('huu', 2)], null, 1);
    const root = find(scene, 'friend-huu');
    const before = { head: bone(root, 'Head'), left: bone(root, 'foot_l'), right: bone(root, 'foot_r'), masseur: bone(find(scene, 'masseur-2'), 'Head') };
    scene.yell('huu', 2);
    run(scene, [lying('huu', 2)], null, 2.4);
    expect(bone(root, 'Head').y).toBeGreaterThan(before.head.y + 0.03);
    expect(root.getObjectByName('open-mouth')!.visible).toBe(true);
    expect(bone(root, 'foot_l').distanceTo(before.left)).toBeGreaterThan(0.05);
    expect(bone(root, 'foot_r').distanceTo(before.right)).toBeLessThan(0.02);
    expect(bone(find(scene, 'masseur-2'), 'Head').distanceTo(before.masseur)).toBeLessThan(0.03);
    scene.dispose();
  });

  test('the six masseurs are six different men', () => {
    expect(new Set(MASSEURS.map((m) => m.look.skin)).size).toBe(6);
    expect(new Set(MASSEURS.map((m) => `${m.look.hair.style} ${m.look.hair.colour} ${m.look.facial}`)).size).toBe(6);
    expect(new Set(MASSEURS.map((m) => `${m.wide} ${m.tall}`)).size).toBe(6);
  });

  test('a masseur faces the back he works on', () => {
    const scene = createRiadScene({ lite: true });
    run(scene, [lying('huu', 2)], null);
    const masseur = find(scene, 'masseur-2');
    expect(bone(masseur, 'ball_l').x).toBeLessThan(bone(masseur, 'foot_l').x - 0.05);
    scene.dispose();
  });

  test('on the beat the masseur has both hands on the back of a friend, and off it he has them away', () => {
    const scene = createRiadScene({ lite: true });
    for (const lane of [0, 1, 2, 3] as const) {
      const move = SONG.find((m) => m.lane === lane && SONG.every((o) => o === m || Math.abs(o.beat - m.beat) > 1))!;
      const beat = move.beat * SONG_BEAT_SECONDS;
      run(scene, [lying('huu', 2)], beat);
      const masseur = find(scene, 'masseur-2');
      const friend = find(scene, 'friend-huu');
      const back = bone(friend, 'spine_01').add(bone(friend, 'neck_01')).multiplyScalar(0.5);
      const hit = ['hand_l', 'hand_r'].map((name) => bone(masseur, name));
      for (const hand of hit) {
        expect(Math.hypot(hand.x - back.x, hand.z - back.z), `lane ${lane} across`).toBeLessThan(0.55);
        expect(hand.y - back.y, `lane ${lane} height`).toBeLessThan(0.36);
      }
      let travel = 0;
      for (const off of [-0.18, 0.2]) {
        run(scene, [lying('huu', 2)], beat + off);
        travel = Math.max(travel, ...['hand_l', 'hand_r'].map((name, i) => bone(masseur, name).distanceTo(hit[i]!)));
      }
      expect(travel, `lane ${lane} moves`).toBeGreaterThan(0.12);
    }
    scene.dispose();
  });

  test('a mark closes on the back before a move and bursts on its beat, only for tables with a friend on them', () => {
    const scene = createRiadScene({ lite: true });
    const rings = () => (find(scene, 'massage-rings') as THREE.InstancedMesh).count;
    const bursts = () => (find(scene, 'massage-bursts') as THREE.InstancedMesh).count;
    const beat = SONG[0]!.beat * SONG_BEAT_SECONDS;
    run(scene, [lying('huu', 2), lying('luiz', 3)], beat - 0.2);
    expect([rings(), bursts()]).toEqual([2, 0]);
    run(scene, [lying('huu', 2), lying('luiz', 3)], beat + 0.02);
    expect([rings(), bursts()]).toEqual([0, 2]);
    run(scene, [lying('huu', 2, { out: true })], beat - 0.2);
    expect(rings()).toBe(0);
    scene.dispose();
  });

  test('cold water falls on a friend and stops; the calm turns the room gold for a moment', () => {
    const scene = createRiadScene({ lite: true });
    run(scene, [lying('huu', 2)], 10, 1);
    scene.coldWater('huu', 1);
    scene.calm(1);
    run(scene, [lying('huu', 2)], 10, 1.5);
    expect(find(scene, 'cold-water').visible).toBe(true);
    expect(find(scene, 'calm-gold').visible).toBe(true);
    run(scene, [lying('huu', 2)], 10, 4);
    expect(find(scene, 'cold-water').visible).toBe(false);
    expect(find(scene, 'calm-gold').visible).toBe(false);
    scene.dispose();
  });

  test('the camera of a table sees its back above the middle of the picture, on a wide and a phone screen', () => {
    for (let table = 0; table < 6; table++) {
      const { position, target, fov } = massageCamera(table);
      for (const aspect of [1280 / 720, 667 / 375]) {
        const eye = new THREE.PerspectiveCamera(fov, aspect, 0.05, 100);
        eye.position.copy(position);
        eye.lookAt(target);
        eye.updateMatrixWorld();
        const at = RIAD_TABLES[table]!;
        const back = new THREE.Vector3(at.x, at.y + 1.05, at.z - 0.3).project(eye);
        expect(back.y).toBeGreaterThan(0.12);
        expect(back.y).toBeLessThan(0.65);
        expect(Math.abs(back.x)).toBeLessThan(0.35);
      }
    }
  });

  test('indoors has no falling rain and no sun to speak of', () => {
    const look = riadLook(conditionsLook('midday', 'rain'));
    expect(look.rain).toBe(false);
    expect(look.sunIntensity).toBeLessThan(0.3);
  });
});
