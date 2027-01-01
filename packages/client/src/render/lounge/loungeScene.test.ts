import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CharacterId } from '@lodgy/shared';
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { setLiteHumans } from '../humanRig';
import { MODEL_MANIFEST } from '../modelManifest';
import { loadHumanSources } from '../modelTestHelper';
import type { HumanSources } from '../models';
import { LOUNGE_GAME_MODELS, LOUNGE_MODEL_NAMES, LOUNGE_ROOM_MODELS } from './loungeAssets';
import { readLoungeAssets } from './loungeFixture';
import { createLoungeScene, type LoungeScene } from './loungeScene';
import { loungeBotInputs, loungeView, newLounge, stepLounge, type LoungeView } from './shared';

const human = vi.hoisted(() => ({ sources: null as unknown }));
vi.mock('../models', async (original) => ({ ...(await original<typeof import('../models')>()), humanSources: () => human.sources as HumanSources | null }));

const ALL: CharacterId[] = ['huu', 'nandan', 'rafael', 'alexander', 'sounile', 'luiz'];
const PHONE = 19.5 / 9;
let files: Awaited<ReturnType<typeof readLoungeAssets>>;

beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => null, addEventListener: () => {} }) });
  human.sources = await loadHumanSources();
  files = await readLoungeAssets();
  setLiteHumans(true);
}, 60_000);
afterAll(() => {
  setLiteHumans(false);
  vi.unstubAllGlobals();
});

const built = (me: CharacterId): LoungeScene => {
  const scene = createLoungeScene({ lite: true, me, game: files.game });
  scene.build(files.assets);
  return scene;
};

const drawn = (root: THREE.Object3D): THREE.Mesh[] => {
  const out: THREE.Mesh[] = [];
  root.updateMatrixWorld(true);
  root.traverseVisible((o) => {
    if ((o as THREE.Mesh).isMesh || (o as THREE.Sprite).isSprite) out.push(o as THREE.Mesh);
  });
  return out;
};
// What the renderer would draw from here: draw calls and triangles.
function cost(root: THREE.Object3D, camera: THREE.PerspectiveCamera): { draws: number; triangles: number } {
  camera.updateMatrixWorld(true);
  const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  let draws = 0;
  let triangles = 0;
  for (const mesh of drawn(root)) {
    if (mesh.frustumCulled && !(mesh as unknown as THREE.Sprite).isSprite && !frustum.intersectsObject(mesh)) continue;
    const count = (mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh).count : 1;
    if (count === 0) continue;
    draws += 1;
    const all = mesh.geometry.index?.count ?? mesh.geometry.getAttribute('position').count;
    triangles += (Math.min(mesh.geometry.drawRange.count, all) / 3) * count;
  }
  return { draws, triangles };
}

// Bots play a whole lounge; `each` sees the view ten times a second.
function play(present: readonly CharacterId[], each: (view: LoungeView) => void): void {
  const lounge = newLounge({ seed: 7, present, suits: present });
  for (let i = 0; i < 3000 && lounge.phase !== 'done'; i++) {
    for (let k = 0; k < 2; k++) stepLounge(lounge, 0.05, loungeBotInputs(lounge, present), present);
    each(loungeView(lounge));
  }
  expect(lounge.phase).toBe('done');
}

describe('what a phone has to draw', () => {
  const cases: [string, CharacterId[], CharacterId][] = [
    ['six friends', ALL, 'huu'],
    ['Luiz alone', ['luiz'], 'luiz'],
    ['one friend who is no star', ['huu'], 'huu'],
  ];
  it.each(cases)('stays within 110 draw calls and 450,000 triangles: %s', (name, present, me) => {
    const scene = built(me);
    const most = new Map<string, { draws: number; triangles: number }>();
    play(present, (view) => {
      scene.update(view, 0.1, PHONE);
      const now = cost(scene.root, scene.camera);
      const key = view.phase === 'video' ? `video ${view.video!.kind}` : view.phase;
      const was = most.get(key) ?? { draws: 0, triangles: 0 };
      most.set(key, { draws: Math.max(was.draws, now.draws), triangles: Math.max(was.triangles, Math.round(now.triangles)) });
    });
    console.log(name, Object.fromEntries(most));
    for (const worst of most.values()) {
      expect(worst.draws).toBeLessThanOrEqual(110);
      expect(worst.triangles).toBeLessThanOrEqual(450_000);
    }
    scene.dispose();
  }, 120_000);

  it('plays all three star videos with six friends', () => {
    const kinds = new Set<string>();
    play(ALL, (view) => view.phase === 'video' && kinds.add(view.video!.kind));
    expect(kinds.size).toBeGreaterThanOrEqual(3);
  });
});

describe('the scene', () => {
  const first = () => loungeView(newLounge({ seed: 1, present: ALL, suits: [] }));
  const inVideo = () => {
    const lounge = newLounge({ seed: 1, present: ALL, suits: [] });
    for (let i = 0; i < 100; i++) stepLounge(lounge, 0.05, {}, ALL);
    return loungeView(lounge);
  };

  it('stands without its files', () => {
    const scene = createLoungeScene({ lite: true, me: 'huu' });
    expect(drawn(scene.root.getObjectByName('lounge-set')!).length).toBeGreaterThan(5);
    expect(() => scene.update(inVideo(), 0.1, PHONE)).not.toThrow();
    scene.dispose();
  });

  it("frames the phone's picture 3.2 m wide", () => {
    const scene = built('huu');
    scene.update(inVideo(), 0.1, PHONE);
    scene.root.updateMatrixWorld(true);
    const size = new THREE.Box3().setFromObject(scene.root.getObjectByName('picture-corners')!).getSize(new THREE.Vector3());
    expect(size.x).toBeCloseTo(3.2, 1);
    scene.dispose();
  });

  it('frees what it made', () => {
    const scene = built('huu');
    scene.update(first(), 0.1, PHONE);
    const left = new Set<THREE.BufferGeometry>();
    scene.root.getObjectByName('lounge-set')!.traverse((o) => {
      const geometry = (o as THREE.Mesh).geometry;
      if (geometry && !geometry.userData.shared) left.add(geometry);
    });
    expect(left.size).toBeGreaterThan(0);
    for (const geometry of left) geometry.addEventListener('dispose', () => left.delete(geometry));
    scene.dispose();
    expect(left.size).toBe(0);
    expect(scene.root.children).toHaveLength(0);
  });
});

// A rectangle on the screen of something that faces the camera, its anchor at `centre` as a sprite's is.
function onScreen(object: THREE.Object3D, camera: THREE.PerspectiveCamera, width: number, height: number, centre = new THREE.Vector2(0.5, 0.5)): THREE.Box2 {
  const at = object.getWorldPosition(new THREE.Vector3()).applyMatrix4(camera.matrixWorldInverse);
  const corner = (u: number, v: number) => new THREE.Vector3(at.x + (u - centre.x) * width, at.y + (v - centre.y) * height, at.z).applyMatrix4(camera.projectionMatrix);
  const [a, b] = [corner(0, 0), corner(1, 1)];
  return new THREE.Box2(new THREE.Vector2(a.x, a.y), new THREE.Vector2(b.x, b.y));
}
const shownSprites = (root: THREE.Object3D, name: string) => drawn(root).filter((o) => o.name === name) as unknown as THREE.Sprite[];
const headOf = (root: THREE.Object3D, name: string) => root.getObjectByName(name)?.getObjectByName('Head')?.getWorldPosition(new THREE.Vector3());

describe('who can be seen', () => {
  const tables: [string, CharacterId[], CharacterId][] = [['six friends', ALL, 'huu'], ['Luiz alone', ['luiz'], 'luiz'], ['one friend', ['huu'], 'huu'], ['Luiz and one', ['luiz', 'huu'], 'luiz']];

  it.each(tables)('keeps what Luiz says off the REC tag, the names and the face of the star: %s', (_, present, me) => {
    const scene = built(me);
    const wrong = new Set<string>();
    let said = 0;
    play(present, (view) => {
      scene.update(view, 0.1, PHONE);
      scene.root.updateMatrixWorld(true);
      const [speech] = shownSprites(scene.root, 'speech');
      if (!speech || view.phase !== 'video') return;
      said++;
      const bubble = onScreen(speech, scene.camera, speech.scale.x, speech.scale.y, speech.center);
      const hit = (box: THREE.Box2, what: string) => bubble.intersectsBox(box) && wrong.add(`${view.video!.kind} ${view.video!.seconds.toFixed(0)}: ${what}`);
      hit(onScreen(scene.root.getObjectByName('picture-rec')!, scene.camera, 1, 0.225), 'REC');
      for (const name of shownSprites(scene.root, 'label')) hit(onScreen(name, scene.camera, 1.45, 0.3), 'a name');
      const star = view.video!.star;
      const head = star === 'luiz' ? headOf(scene.root, 'luiz') : headOf(scene.root, `friend-${star}`);
      if (head) {
        const at = head.clone().project(scene.camera);
        if (bubble.containsPoint(new THREE.Vector2(at.x, at.y))) wrong.add(`${view.video!.kind} ${view.video!.seconds.toFixed(0)}: the face`);
      }
    });
    expect(said).toBeGreaterThan(0);
    expect([...wrong]).toEqual([]);
    scene.dispose();
  }, 120_000);

  it('gives Luiz the front of his own video', () => {
    const scene = built('huu');
    let looked = 0;
    play(['luiz'], (view) => {
      scene.update(view, 0.1, PHONE);
      if (view.phase !== 'video' || view.video!.seconds < 2) return;
      looked++;
      scene.root.updateMatrixWorld(true);
      const seat = scene.root.getObjectByName('luiz-seat')!;
      expect(seat.position.z).toBeGreaterThan(-0.5);
      expect(seat.scale.x).toBeGreaterThan(1.2);
      const stand = scene.root.getObjectByName('tripod')!;
      expect(Math.abs(stand.position.x - seat.position.x)).toBeGreaterThan(1.4);
    });
    expect(looked).toBeGreaterThan(0);
    scene.dispose();
  }, 120_000);

  it('stands the phone beside a star who has nobody to hold it, turned to them', () => {
    for (const id of ['alexander', 'huu', 'luiz'] as CharacterId[]) {
      const scene = built(id);
      let looked = 0;
      play([id], (view) => {
        scene.update(view, 0.1, PHONE);
        if (view.phase !== 'video' || view.picture.by !== 'tripod' || view.video!.seconds < 2) return;
        looked++;
        const stand = scene.root.getObjectByName('tripod')!;
        const star = id === 'luiz' ? view.luiz.x : view.star!.x;
        expect(Math.abs(stand.position.x - star)).toBeGreaterThan(1.15);
        // Its back, -z, looks across at the star.
        expect(Math.sin(stand.rotation.y) * (star - stand.position.x)).toBeLessThan(0);
      });
      expect(looked).toBeGreaterThan(0);
      scene.dispose();
    }
  }, 120_000);

  it('lights Luiz with a pool at his feet, nothing upright against the window', () => {
    const scene = built('luiz');
    play(['luiz'], (view) => {
      scene.update(view, 0.1, PHONE);
      if (view.phase !== 'video') return;
      const patch = scene.root.getObjectByName('light-patch') as THREE.Mesh;
      expect(patch.visible).toBe(true);
      // The floor part alone: two triangles.
      expect(patch.geometry.drawRange.count).toBe(6);
    });
    scene.dispose();
  }, 120_000);

  it("has the pusher's hands on the trolley's bars", () => {
    const scene = built('huu');
    let looked = 0;
    for (const present of [ALL, ['luiz']] as CharacterId[][]) {
      play(present, (view) => {
        scene.update(view, 0.1, PHONE);
        if (view.phase !== 'slide' || !view.trolley) return;
        scene.root.updateMatrixWorld(true);
        const pusher = scene.root.getObjectByName(view.trolley.by === 'staff' ? 'staff' : `friend-${view.trolley.by}`)!;
        for (const side of ['hand_l', 'hand_r']) {
          const hand = pusher.getObjectByName(side)!.getWorldPosition(new THREE.Vector3());
          // The bars stand at the trolley's end, 0.85 m from its middle.
          expect(hand.x - view.trolley.x).toBeGreaterThan(0.65);
          expect(hand.x - view.trolley.x).toBeLessThan(1);
          expect(hand.y).toBeGreaterThan(0.85);
          expect(hand.y).toBeLessThan(1.35);
        }
        looked++;
      });
    }
    expect(looked).toBeGreaterThan(0);
    scene.dispose();
  }, 120_000);
});

describe('what may be shown', () => {
  const credits = readFileSync(join(import.meta.dirname, '../../../../../CREDITS.md'), 'utf8');

  it('credits every model that someone else made', () => {
    // CREDITS.md says the other terminal models are the project's own.
    const terminal = ['lantern', 'lounge-chesterfield', 'lounge-armchair'].map((name) => `${name}.glb`);
    const game = LOUNGE_GAME_MODELS.map((key) => MODEL_MANIFEST[key].file.split('/').at(-1)!);
    const room = Object.values(LOUNGE_ROOM_MODELS).map((model) => model.file.split('/').at(-1)!);
    expect([...terminal, ...game, ...room].filter((file) => !credits.includes(file))).toEqual([]);
    expect(credits).toContain("The other models of the folder are the project's own");
  });

  it('names no real brand', () => {
    const folders = [import.meta.dirname, join(import.meta.dirname, '../../../../shared/src/story/lounge')];
    const wrong = folders.flatMap((folder) =>
      readdirSync(folder)
        .filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'))
        .filter((file) => /american express|amex|instagram/i.test(readFileSync(join(folder, file), 'utf8'))),
    );
    expect(wrong).toEqual([]);
  });
});
