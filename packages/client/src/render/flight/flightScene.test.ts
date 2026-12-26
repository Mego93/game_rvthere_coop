import { CHARACTER_IDS, type CharacterId } from '@lodgy/shared';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createHuman, lookFor } from '../humanRig';
import { loadHumanSources } from '../modelTestHelper';
import type { HumanSources } from '../models';
import { blanketGeometry } from './flightProps';
import { createFlightScene, type FlightFriendPose } from './flightScene';
import { BASKET, FLIGHT_STOPS, GARMENTS, levelY, placeOf, SUNRISE_SECONDS, TIP_AT, TOUCHDOWN_AT, type FlightFriendView, type FlightPart, type FlightView, type MissingThing } from './shared';

const loaded = vi.hoisted(() => ({ sources: null as unknown, baked: 0 }));
vi.mock('../humanRig', async (original) => {
  const rig = await original<typeof import('../humanRig')>();
  return { ...rig, createHuman: (...args: Parameters<typeof rig.createHuman>) => (loaded.baked++, rig.createHuman(...args)) };
});
vi.mock('../models', async (original) => ({ ...(await original<typeof import('../models')>()), humanSources: () => loaded.sources as HumanSources | null }));
beforeAll(async () => {
  loaded.sources = await loadHumanSources();
});

const friend = (over: Partial<FlightFriendView> = {}): FlightFriendView => ({ state: 'up', left: 0, help: 0, health: 80, falls: 0, missing: [...GARMENTS], bag: [], ...over });

// Every thing of the stop in sight, on its decks in turn.
const thingsOf = (stop: number): FlightView['things'] => {
  const decks = FLIGHT_STOPS[stop - 1]!.places.filter((p) => p.kind === 'high');
  return GARMENTS.slice(0, 6).map((garment, i) => ({ id: `${CHARACTER_IDS[i]}-${garment}`, owner: CHARACTER_IDS[i]!, garment, place: decks[i % decks.length]!.id, level: decks[i % decks.length]!.level }));
};

const view = (part: FlightPart, over: Partial<FlightView> = {}, t = 20): FlightView => {
  const stop = part.startsWith('stop') || part.startsWith('ride') ? Number(part.slice(4)) : part === 'takeoff' ? 1 : 4;
  return { part, left: 30, stop, level: 0, basketY: 0, burn: null, burner: null, friends: {}, things: [], gas: [], absent: [], drift: { part, t }, ...over };
};

const STATES: Partial<FlightFriendView>[] = [{ state: 'up' }, { bag: ['gas', { id: 'x', owner: 'huu', garment: 'scarf' }] }, { state: 'chute', left: 6 }, { state: 'down', help: 0.5 }, { state: 'lift', left: 3 }, {}];
const poses = (ids: readonly CharacterId[]): FlightFriendPose[] => ids.map((id, i) => ({ id, pos: { x: i * 0.4 - 1, y: i === 5 ? 1 : 0, z: -1 }, yaw: 0, velocity: { x: 0, y: -1, z: 0 }, grounded: i !== 5 }));

const everyone = () => Object.fromEntries(CHARACTER_IDS.map((id, i) => [id, friend(STATES[i])]));

const show = (scene: ReturnType<typeof createFlightScene>, v: FlightView, camera = new THREE.Vector3(0, 3, 8), seconds = 3) =>
  scene.update({ view: v, seconds, dt: 0.05, camera, friends: poses(Object.keys(v.friends) as CharacterId[]), self: null });

function cost(root: THREE.Object3D): { calls: number; triangles: number } {
  let calls = 0;
  let triangles = 0;
  const walk = (o: THREE.Object3D) => {
    if (!o.visible) return;
    const mesh = o as THREE.Mesh;
    if ((o as THREE.Sprite).isSprite) [calls, triangles] = [calls + 1, triangles + 2];
    else if ((o as THREE.Points).isPoints) calls += 1;
    else if (mesh.isMesh) {
      const geometry = mesh.geometry;
      const count = geometry.index ? geometry.index.count : geometry.getAttribute('position').count;
      calls += 1;
      triangles += (count / 3) * ((o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh).count : 1);
    }
    for (const child of o.children) walk(child);
  };
  walk(root);
  return { calls, triangles };
}

const figureGeometries = (scene: ReturnType<typeof createFlightScene>) => {
  const out: THREE.BufferGeometry[] = [];
  scene.group.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) out.push((o as THREE.SkinnedMesh).geometry); });
  return out;
};

const tourists = (scene: ReturnType<typeof createFlightScene>) => {
  const out: THREE.Object3D[] = [];
  scene.group.traverse((o) => { if (o.name.startsWith('tourist-')) out.push(o); });
  return out;
};
const worn = (scene: ReturnType<typeof createFlightScene>) => tourists(scene).flatMap((o) => (o.userData.things as MissingThing[]).map((t) => t.id)).sort();
const named = (scene: ReturnType<typeof createFlightScene>, prefix: string) => {
  const out: THREE.Object3D[] = [];
  scene.group.traverse((o) => {
    if (!o.name.startsWith(prefix)) return;
    for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return;
    out.push(o);
  });
  return out;
};

describe('the flight’s picture', () => {
  it('keeps within a phone’s draw calls and triangles at every stop and ride with six friends', () => {
    const friends = createHuman(lookFor({ characterId: 'huu', skin: 'default', top: 'default', glasses: 'default', hat: 'none' } as never))!;
    const stand = cost(friends.root);
    const scene = createFlightScene({ lite: true });
    for (const part of ['takeoff', 'stop1', 'ride1', 'stop2', 'ride2', 'stop3', 'ride3', 'stop4', 'sunrise'] as const) {
      const stop = view(part).stop;
      const v = view(part, { friends: everyone(), burn: { way: 1, by: 'pilot', warn: false }, things: part.startsWith('stop') ? thingsOf(stop) : [], gas: part.startsWith('stop') ? [{ place: 'g', level: 0 }] : [], absent: ['a'] }, 8);
      // Long enough for a neighbour or two to fire their burners.
      for (let s = 0; s < 20; s += 1.3) {
        show(scene, v, undefined, s);
        const c = cost(scene.group);
        expect(c.calls + 6 * stand.calls, `${part} calls`).toBeLessThanOrEqual(110);
        expect(c.triangles + 6 * stand.triangles, `${part} triangles`).toBeLessThanOrEqual(450_000);
      }
    }
    scene.dispose();
  });

  it('stands a stranger’s balloon where the shared layout says, at rest at a stop', () => {
    const scene = createFlightScene({ lite: true });
    for (let stop = 1; stop <= 4; stop++) {
      show(scene, view(`stop${stop}` as FlightPart));
      for (const place of FLIGHT_STOPS[stop - 1]!.places) {
        const balloon = scene.group.getObjectByName(`balloon-${stop}-${place.id}`)!;
        const at = balloon.getWorldPosition(new THREE.Vector3());
        expect([at.x, at.y, at.z]).toEqual([place.x, levelY(place.level), place.z]);
      }
    }
    scene.dispose();
  });

  it('brings the absent place’s balloon in later, still below the others', () => {
    const scene = createFlightScene({ lite: true });
    show(scene, view('stop2', { absent: ['a'] }, 1));
    const at = scene.group.getObjectByName('balloon-2-a')!.getWorldPosition(new THREE.Vector3());
    const place = placeOf(FLIGHT_STOPS[1]!, 'a');
    expect(at.y).toBeLessThan(levelY(place.level) - 10);
    scene.dispose();
  });

  it('dresses a tourist in a thing that is seen, and takes it off when it is carried away or back', () => {
    const scene = createFlightScene({ lite: true });
    const things = thingsOf(2);
    show(scene, view('stop2', { friends: everyone(), things }));
    expect(worn(scene)).toEqual(things.map((t) => t.id).sort());
    // Out of sight again: still on him.
    show(scene, view('stop2', { friends: everyone() }));
    expect(worn(scene)).toHaveLength(things.length);
    const [first, second] = things;
    const friends = everyone();
    friends.sounile = friend({ bag: [first!] });
    friends[second!.owner] = friend({ missing: GARMENTS.filter((g) => g !== second!.garment) });
    show(scene, view('stop2', { friends }));
    expect(worn(scene)).toEqual(things.slice(2).map((t) => t.id).sort());
    scene.dispose();
  });

  it('marks every thing in sight with a name tag and a model, and nothing else', () => {
    const scene = createFlightScene({ lite: true });
    show(scene, view('stop1', { things: thingsOf(1).slice(0, 2), gas: [{ place: 'g', level: 0 }] }));
    expect(named(scene, 'tag-')).toHaveLength(3);
    expect(named(scene, 'gas-bottle')).toHaveLength(1);
    show(scene, view('stop1'));
    expect(named(scene, 'tag-')).toHaveLength(0);
    scene.dispose();
  });

  it('gives a parachute, a blanket, a rucksack and a landing ring to whoever needs one', () => {
    const scene = createFlightScene({ lite: true });
    show(scene, view('stop1', { friends: everyone() }));
    expect(named(scene, 'parachute-').map((o) => o.name)).toEqual(['parachute-nandan']);
    expect(named(scene, 'blanket-').map((o) => o.name)).toEqual(['blanket-alexander']);
    expect(named(scene, 'rucksack-').map((o) => o.name)).toEqual(['rucksack-rafael']);
    // The sixth is in the air over the basket's floor.
    expect(named(scene, 'ring-').map((o) => o.name)).toEqual(['ring-huu']);
    scene.dispose();
  });

  it('flickers the burner while it warns and burns full while the balloon moves', () => {
    const scene = createFlightScene({ lite: true });
    const flame = () => scene.group.getObjectByName('group-flame')!;
    show(scene, view('stop2'));
    expect(flame().visible).toBe(false);
    const strengths = (warn: boolean) => [1, 1.05, 1.1, 1.17].map((s) => (show(scene, view('stop2', { burn: { way: 1, by: 'huu', warn } }), undefined, s), flame().userData.strength as number));
    expect(new Set(strengths(true)).size).toBeGreaterThan(1);
    expect(Math.min(...strengths(false))).toBeGreaterThan(Math.max(...strengths(true)));
    scene.dispose();
  });

  it('rests the tipping basket on the drawn ground at every moment, and lays its cloth slack on the sand', () => {
    const scene = createFlightScene({ lite: true });
    const balloon = scene.group.getObjectByName('group-balloon') as THREE.Mesh;
    const rest = Float32Array.from(balloon.geometry.getAttribute('position').array);
    const point = new THREE.Vector3();
    // Heights above the drawn ground, and how near anything comes to the strip the friends are set on.
    const measure = () => {
      scene.group.updateMatrixWorld(true);
      const ground = scene.group.getObjectByName('land-scroll')!.position.y;
      const at = balloon.geometry.getAttribute('position');
      let basket = Infinity;
      let lowest = Infinity;
      let strip = 0;
      const cloth: number[] = [];
      for (let i = 0; i < at.count; i++) {
        point.fromBufferAttribute(at, i).applyMatrix4(balloon.matrixWorld);
        const y = point.y - ground;
        lowest = Math.min(lowest, y);
        if (rest[i * 3 + 1]! < 3.5) basket = Math.min(basket, y);
        else cloth.push(y);
        if (y < 2 && Math.abs(point.z) < 2.75 && point.x > BASKET.halfX + 1.5 - 0.5) strip++;
      }
      return { basket, lowest, cloth, strip };
    };
    for (let t = TOUCHDOWN_AT; t <= SUNRISE_SECONDS; t += 0.25) {
      show(scene, view('sunrise', {}, t));
      const m = measure();
      expect(Math.abs(m.basket), `basket at ${t}`).toBeLessThanOrEqual(0.06);
      expect(Math.abs(m.lowest), `lowest at ${t}`).toBeLessThanOrEqual(0.06);
      if (t >= TIP_AT) expect(m.strip, `the friends’ strip at ${t}`).toBe(0);
    }
    const { cloth } = measure();
    expect(Math.max(...cloth)).toBeLessThan(1.2);
    // Wrinkled, not a smooth sheet.
    expect(cloth.filter((y) => y > 0.3).length).toBeGreaterThan(cloth.length * 0.05);
    const pilot = scene.group.getObjectByName('pilot')!.getWorldPosition(new THREE.Vector3());
    expect(pilot.y).toBeCloseTo(-0.2, 5);
    expect(named(scene, 'landing-shadow')).toHaveLength(1);
    show(scene, view('stop1'));
    scene.group.updateMatrixWorld(true);
    expect(new THREE.Box3().setFromObject(balloon, true).max.y).toBeGreaterThan(21.9);
    expect(named(scene, 'landing-shadow')).toHaveLength(0);
    scene.dispose();
  });

  it('keeps the group’s design for the group alone', () => {
    const scene = createFlightScene({ lite: true });
    // The atlas's own u runs from 4 for the first design.
    const firstDesign = (o: THREE.Object3D) => {
      const uv = (o as THREE.Mesh).geometry.getAttribute('uv');
      return Array.from({ length: uv.count }, (_, i) => uv.getX(i)).some((u) => u >= 3.9 && u <= 5.1);
    };
    expect(firstDesign(scene.group.getObjectByName('group-balloon')!)).toBe(true);
    scene.group.traverse((o) => { if (o.name.startsWith('balloon-')) expect(firstDesign(o), o.name).toBe(false); });
    scene.dispose();
  });

  it('bakes no figure after it is made, and frees the clothes it owns', () => {
    const scene = createFlightScene({ lite: true });
    const made = loaded.baked;
    const before = figureGeometries(scene);
    const own = before.filter((g) => !g.userData.shared);
    // One to each of the four stops’ tourists.
    expect(own.length).toBe(17);
    const freed = new Set<THREE.BufferGeometry>();
    for (const g of own) g.addEventListener('dispose', () => freed.add(g));
    for (const part of ['takeoff', 'stop1', 'ride1', 'stop2', 'ride2', 'stop3', 'stop4', 'sunrise'] as const) {
      show(scene, view(part, { friends: everyone(), things: part.startsWith('stop') ? thingsOf(view(part).stop) : [] }));
    }
    show(scene, view('stop4', { friends: everyone(), things: thingsOf(4).slice(1) }));
    expect(loaded.baked).toBe(made);
    expect(figureGeometries(scene)).toEqual(before);
    scene.dispose();
    expect(freed.size).toBe(own.length);
  });

  it('draws and names both bottles where an earlier one has been left beside this stop’s', () => {
    const scene = createFlightScene({ lite: true });
    show(scene, view('stop2', { friends: everyone(), gas: [{ place: 'a', level: 0 }, { place: 'g', level: 0 }] }));
    const spots = named(scene, 'gas-bottle').map((bottle) => bottle.position.toArray());
    expect(spots).toHaveLength(2);
    expect(spots[0]).not.toEqual(spots[1]);
    expect(named(scene, 'tag-gas')).toHaveLength(2);
    // One is taken, the other stays.
    show(scene, view('stop2', { friends: { ...everyone(), huu: friend({ bag: ['gas'] }) }, gas: [{ place: 'g', level: 0 }] }));
    expect(named(scene, 'gas-bottle').map((bottle) => bottle.position.toArray())).toEqual([spots[1]]);
  });

  it('draws this stop’s bottle while somebody still carries an earlier one', () => {
    const scene = createFlightScene({ lite: true });
    const carrying = { ...everyone(), huu: friend({ bag: ['gas'] }) };
    show(scene, view('stop2', { friends: carrying, gas: [{ place: 'g', level: 0 }] }));
    expect(named(scene, 'gas-bottle')).toHaveLength(1);
    expect(named(scene, 'tag-gas')).toHaveLength(1);
    // Out of sight again it is still there; once somebody takes it, it is not.
    show(scene, view('stop2', { friends: carrying }));
    expect(named(scene, 'gas-bottle')).toHaveLength(1);
    show(scene, view('stop2', { friends: { ...carrying, luiz: friend({ bag: ['gas'] }) } }));
    expect(named(scene, 'gas-bottle')).toHaveLength(0);
    scene.dispose();
  });

  it('holds everything still for reduced motion', () => {
    for (const calm of [false, true]) {
      const scene = createFlightScene({ lite: true, calm });
      show(scene, view('stop1', { friends: everyone() }));
      const uniforms: number[] = [];
      scene.group.traverse((o) => {
        const material = (o as THREE.Mesh).material as { uniforms?: { calm?: { value: number } } } | undefined;
        if (o.name.startsWith('balloon-') || o.name === 'group-balloon') uniforms.push(material!.uniforms!.calm!.value);
      });
      expect(new Set(uniforms)).toEqual(new Set([calm ? 1 : 0]));
      const chute = scene.group.getObjectByName('parachute-nandan')!;
      const tilts = [1, 2].map((s) => (show(scene, view('stop1', { friends: everyone() }), undefined, s), chute.rotation.z));
      expect(tilts[0] === tilts[1]).toBe(calm);
      scene.dispose();
    }
  });

  it('keeps the burners and their light steady for reduced motion', () => {
    for (const calm of [false, true]) {
      const scene = createFlightScene({ lite: false, calm });
      const flame = scene.group.getObjectByName('group-flame')!;
      const cloth = (scene.group.getObjectByName('group-balloon') as THREE.Mesh).material as unknown as { uniforms: { glow: { value: number } } };
      const light = scene.group.getObjectByName('burner-light') as THREE.PointLight;
      for (const [part, burn] of [['stop2', { way: 1, by: 'huu', warn: true }], ['takeoff', null]] as const) {
        const seen = new Set<string>();
        for (const s of [1, 1.05, 1.1, 1.17, 3, 12]) {
          show(scene, view(part, { burn }, 4), undefined, s);
          const neighbours: number[] = [];
          scene.group.traverse((o) => { if (o.name.startsWith('balloon-')) neighbours.push(((o as THREE.Mesh).material as unknown as typeof cloth).uniforms.glow.value); });
          seen.add(JSON.stringify([flame.userData.strength, cloth.uniforms.glow.value, light.intensity, neighbours.filter((n) => n > 0)]));
        }
        expect(seen.size === 1, `${part} ${calm}`).toBe(calm);
      }
      const times = new Set<number>();
      const mesh = flame.children[0]!.type === 'Mesh' ? (flame.children[0] as THREE.Mesh) : (flame.children[0]!.children[0] as THREE.Mesh);
      for (let i = 0; i < 3; i++) {
        vi.spyOn(performance, 'now').mockReturnValue(1000 + i * 77);
        mesh.onBeforeRender(null as never, null as never, null as never, null as never, null as never, null as never);
        times.add((mesh.material as THREE.ShaderMaterial).uniforms.time!.value as number);
        vi.restoreAllMocks();
      }
      expect(times.size === 1).toBe(calm);
      scene.dispose();
    }
  }, 30_000);

  it('wraps a friend who is down with the head out and the body covered in front', () => {
    const geometry = blanketGeometry();
    const at = geometry.getAttribute('position');
    // Sitting, the figure's head is 0.96 up and its chin a little under 0.9; -z is ahead.
    const front = Array.from({ length: at.count }, (_, i) => ({ x: at.getX(i), y: at.getY(i), z: at.getZ(i) })).filter((p) => p.z < -0.03 && Math.abs(p.x) < 0.1);
    expect(Math.max(...front.map((p) => p.y))).toBeLessThan(0.86);
    expect(Math.max(...front.map((p) => p.y))).toBeGreaterThan(0.68);
    expect(Math.min(...front.map((p) => p.y))).toBeLessThan(0.05);
  });

  it('gives the dawn’s look, darker at take-off than at sunrise', () => {
    const scene = createFlightScene({ lite: true });
    show(scene, view('takeoff', {}, 0));
    const early = scene.look().sunIntensity;
    show(scene, view('sunrise', {}, 45));
    expect(scene.look().sunIntensity).toBeGreaterThan(early);
    scene.dispose();
  });

  it('disposes of everything it made', () => {
    const scene = createFlightScene({ lite: true });
    const left = new Set<object>();
    const watch = () => scene.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      for (const item of [mesh.geometry, ...[mesh.material].flat()]) {
        if (!item || item.userData?.shared || (o as THREE.Sprite).isSprite && item === mesh.geometry || left.has(item)) continue;
        left.add(item);
        item.addEventListener('dispose', () => left.delete(item));
      }
    });
    for (const part of ['stop1', 'ride3', 'stop4', 'sunrise'] as const) {
      show(scene, view(part, { friends: everyone(), things: thingsOf(view(part).stop), gas: [{ place: 'g', level: 0 }] }));
      watch();
    }
    scene.dispose();
    expect(left.size).toBe(0);
    expect(scene.group.children).toHaveLength(0);
  });
});
