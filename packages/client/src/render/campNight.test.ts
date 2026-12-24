import { CAMP_SOLIDS, getCourse, vec3 } from '@lodgy/shared';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { campHeight, wallLanterns } from './campGround';
import { bakeLamps, fireAt, insideTent, lampLight, lampLit, lampUniforms, sees, type Lamp } from './campLamps';
import { CAMP, FLOOR_PIECES } from './campLayout';
import { CAMP_RAIN_FOG, campLook } from './campLook';
import { rugGeometry } from './campRugs';
import { createCampScene } from './campScene';
import { clearness, createCampSky } from './campSky';
import { conditionsLook } from './conditions';
import { disposeScene } from './disposeScene';

const lamp = (over: Partial<Lamp> = {}): Lamp => ({ x: 0, y: 1, z: 5, strength: 1, reach: 6, halo: 1, ...over });
const luma = (hex: number) => new THREE.Color(hex).getHSL({ h: 0, s: 0, l: 0 });

describe('the camp\'s night look', () => {
  it('changes the night only', () => {
    for (const time of ['dawn', 'midday', 'sunset'] as const) {
      const look = conditionsLook(time, 'clear');
      expect(campLook(look, time)).toBe(look);
    }
  });

  it('is far lighter than the plain night and still darker than the evening', () => {
    const plain = conditionsLook('night', 'clear');
    const night = campLook(plain, 'night');
    const evening = conditionsLook('sunset', 'clear');
    const light = (look: typeof night) => (look.sunIntensity + look.ambient) * look.exposure;
    expect(light(night)).toBeGreaterThan(4 * light(plain));
    expect(night.environmentIntensity).toBeLessThan(evening.environmentIntensity);
    expect(night.sunDirection).toEqual(plain.sunDirection);
    // Blue: the lamps are the warm ones.
    for (const hex of [night.sky, night.sunColour, night.fog.colour]) expect(new THREE.Color(hex).b).toBeGreaterThan(new THREE.Color(hex).r);
    expect(night.headlights).toBe(true);
    expect(night.playerLights).toBe(true);
  });

  it('is darker and nearer in the rain, and a sandstorm keeps its own sky and fog', () => {
    const clear = campLook(conditionsLook('night', 'clear'), 'night');
    const rain = campLook(conditionsLook('night', 'rain'), 'night');
    expect(rain.sunIntensity).toBeLessThan(clear.sunIntensity);
    expect(luma(rain.sky).l).toBeLessThan(luma(clear.sky).l);
    expect(clearness(rain.fog.far)).toBe(0);
    expect(clearness(clear.fog.far)).toBe(1);
    expect(clearness(CAMP_RAIN_FOG + 90)).toBeCloseTo(0.5, 6);
    const plain = conditionsLook('night', 'sandstorm');
    const sand = campLook(plain, 'night');
    expect([sand.sky, sand.fog]).toEqual([plain.sky, plain.fog]);
    expect(clearness(sand.fog.far)).toBe(0);
  });
});

describe('the lamplight baked into the camp', () => {
  it('falls off with distance, ends at its reach and leaves a surface turned away dark', () => {
    const at = (d: number, ny = 1) => lampLight([lamp({ y: d })], 0, 0, 5, 0, ny, 0)[0];
    expect(at(1)).toBeGreaterThan(2 * at(2));
    expect(at(2)).toBeGreaterThan(at(4));
    expect(at(6)).toBe(0);
    expect(at(1, -1)).toBe(0);
    expect(lampLight([lamp()], 0, 0, 5, 0, -1, 0, false, true)[0]).toBeCloseTo(at(1), 9);
  });

  it('keeps the fire apart from the lamps, and never burns out under many lamps', () => {
    expect(lampLight([lamp({ fire: true })], 0, 0, 5, 0, 1, 0)[0]).toBe(0);
    expect(lampLight([lamp({ fire: true })], 0, 0, 5, 0, 1, 0)[1]).toBeGreaterThan(0);
    const many = lampLight(Array.from({ length: 50 }, () => lamp()), 0, 0, 5, 0, 1, 0)[0];
    expect(many).toBeLessThanOrEqual(1.7);
    expect(many).toBeGreaterThan(1.5);
  });

  it('is stopped by the great tent\'s cloth, but goes in and out by its door', () => {
    const out = lamp({ x: 0, y: 1, z: 0 });
    expect(insideTent(0, -5)).toBe(true);
    expect(sees(out, 0, 0, 3, false)).toBe(true);
    expect(sees(out, 0, 0, -5, true)).toBe(true);
    expect(sees(out, 6, 0, -5, true)).toBe(false);
    expect(sees(lamp({ x: 0, y: 1, z: -5 }), 0, 0, 0, false)).toBe(true);
    // Behind the tent, away from the door.
    expect(sees(lamp({ x: 0, y: 1, z: -11 }), 0, 0, -14, false)).toBe(false);
  });

  it('is written where the geometry stands', () => {
    const geometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    bakeLamps(geometry, new THREE.Matrix4().makeTranslation(0, 0, 5), [lamp()], 'where it stands', false);
    const near = geometry.getAttribute('lamp').getX(0);
    expect(near).toBeGreaterThan(0.2);
    bakeLamps(geometry, new THREE.Matrix4().makeTranslation(20, 0, 5), [lamp()], 'where it stands', false);
    expect(geometry.getAttribute('lamp').getX(0)).toBe(0);
    bakeLamps(geometry, new THREE.Matrix4().makeTranslation(0, 0, 5), [lamp()], 'in', false);
    expect(geometry.getAttribute('lamp').getX(0)).toBe(0);
  });

  it('is added by a copy of the material that finds its places in three\'s shaders', () => {
    const uniforms = lampUniforms();
    for (const [source, chunk] of [[new THREE.MeshStandardMaterial(), 'standard'], [new THREE.MeshLambertMaterial(), 'lambert']] as const) {
      source.userData.shared = true;
      const made = lampLit(source, uniforms);
      expect(made).not.toBe(source);
      expect(made.userData.shared).toBe(false);
      const lib = THREE.ShaderLib[chunk];
      const shader = { uniforms: {} as Record<string, unknown>, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader };
      made.onBeforeCompile(shader as never, null as never);
      expect(shader.vertexShader).toContain('vLamp = lamp;');
      expect(shader.vertexShader).toContain('attribute vec2 lamp;');
      expect(shader.fragmentShader).toContain('vLamp.y * fireColour');
      expect(shader.fragmentShader).toContain('uniform vec3 lampColour;');
      expect(shader.uniforms.fireColour).toBe(uniforms.fireColour);
    }
  });

  it('flickers round 1', () => {
    let sum = 0;
    for (let i = 0; i < 4000; i++) {
      const v = fireAt(i * 0.05);
      expect(v).toBeGreaterThan(0.7);
      expect(v).toBeLessThan(1.3);
      sum += v;
    }
    expect(sum / 4000).toBeCloseTo(1, 1);
  });
});

describe('the camp drawn by night', () => {
  const course = { ...getCourse('camp'), spots: [] };
  const made = (night: boolean, lite: boolean) => createCampScene(course, { lite, flat: lite, night });
  const count = (group: THREE.Object3D) => {
    const out = { meshes: 0, points: 0, lights: 0 };
    group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) out.meshes++;
      if ((o as THREE.Points).isPoints) out.points++;
      if ((o as THREE.Light).isLight) out.lights++;
    });
    return out;
  };

  it('keeps the phone\'s budget: at most 10 meshes and no light, two draws of points; a desktop has no more lights than by day', () => {
    const phone = count(made(true, true).group);
    expect(phone.meshes).toBeLessThanOrEqual(10);
    expect(phone).toMatchObject({ points: 2, lights: 0 });
    expect(count(made(true, false).group).lights).toBe(count(made(false, false).group).lights);
  });

  it('is the same as ever by day', () => {
    const { group } = made(false, true);
    expect(count(group)).toEqual({ meshes: 7, points: 0, lights: 0 });
    group.traverse((o) => expect((o as THREE.Mesh).geometry?.getAttribute('lamp')).toBeUndefined());
  });

  it('lights the paths between the tents: every rug on the terrace has lamplight on it', () => {
    const { group } = made(true, true);
    const rugs = (group.getObjectByName('camp-terrace') as THREE.Mesh).geometry;
    const light = rugs.getAttribute('lamp');
    const at = rugs.getAttribute('position');
    expect(FLOOR_PIECES.filter((piece) => piece.kind !== 'paving').length).toBeGreaterThan(10);
    for (const piece of FLOOR_PIECES.filter((p) => p.kind !== 'paving')) {
      let best = 0;
      for (let i = 0; i < at.count; i++) if (Math.hypot(at.getX(i) - piece.x, at.getZ(i) - piece.z) < piece.d / 2) best = Math.max(best, light.getX(i) + light.getY(i));
      expect(best, `${piece.kind} at ${piece.x}, ${piece.z}`).toBeGreaterThan(0.1);
    }
  });

  it('burns: the flames stand in the pit and the fire\'s light on the ground flickers', () => {
    const camp = made(true, true);
    const pit = CAMP_SOLIDS.find((s) => s.kind === 'fire-pit')!;
    const ground = (camp.group.getObjectByName('camp-ground') as THREE.Mesh).material as THREE.MeshStandardMaterial;
    const shader = { uniforms: {} as Record<string, { value: THREE.Color }>, vertexShader: '', fragmentShader: '' };
    ground.onBeforeCompile(shader as never, null as never);
    const steady = shader.uniforms.lampColour!.value.r;
    camp.update({ feet: vec3(0, 0, 0), now: 1.2 });
    const before = shader.uniforms.fireColour!.value.r;
    camp.update({ feet: vec3(0, 0, 0), now: 1 });
    expect(shader.uniforms.fireColour!.value.r).not.toBeCloseTo(before, 3);
    expect(shader.uniforms.lampColour!.value.r).toBe(steady);
    const tongues: THREE.Mesh[] = [];
    camp.group.traverse((o) => o.name === 'fire-tongue' && tongues.push(o as THREE.Mesh));
    expect(tongues.length).toBe(2);
    for (const tongue of tongues) {
      expect(tongue.visible).toBe(true);
      const { uFrom, uAlong } = (tongue.material as THREE.ShaderMaterial).uniforms;
      expect(Math.hypot(uFrom!.value.x - pit.x, uFrom!.value.z - pit.z)).toBeLessThan(pit.w / 2);
      expect(uAlong!.value.y).toBeGreaterThan(5 * Math.hypot(uAlong!.value.x, uAlong!.value.z));
    }
  });

  it('frees what it made', () => {
    const scene = new THREE.Scene();
    const camp = made(true, true);
    scene.add(camp.group);
    const freed: string[] = [];
    scene.traverse((o) => (o as THREE.Mesh).geometry?.addEventListener('dispose', () => freed.push(o.name)));
    disposeScene(scene);
    for (const name of ['camp-sky', 'camp-stars', 'camp-halos', 'fire-tongue', 'camp-ground']) expect(freed).toContain(name);
  });

  it('stands lanterns along the top of the wall round the terrace, out of the way', () => {
    const lanterns = wallLanterns(course);
    expect(lanterns.length).toBeGreaterThan(12);
    for (const [x, y, z] of lanterns) {
      expect(Math.abs(x) === CAMP.half.x || Math.abs(z) === CAMP.half.z).toBe(true);
      expect(y - campHeight(course, x, z)).toBeGreaterThan(0.7);
    }
  });

  it('puts the moon where its light comes from, among stars above the hills', () => {
    const from = conditionsLook('night', 'clear').sunDirection;
    const { stars, dome } = createCampSky(from, { stars: 50 });
    const at = stars.geometry.getAttribute('position');
    expect(at.count).toBe(51);
    const moon = new THREE.Vector3().fromBufferAttribute(at, 50).normalize();
    expect(moon.angleTo(new THREE.Vector3(from.x, from.y, from.z))).toBeCloseTo(0, 5);
    for (let i = 0; i < at.count; i++) expect(at.getY(i)).toBeGreaterThan(0);
    // Inside the camera's far plane of 1000 m.
    dome.geometry.computeBoundingSphere();
    expect(dome.geometry.boundingSphere!.radius).toBeLessThan(900);
  });
});

it('a rug cut into squares covers what the plain one does', () => {
  const plain = rugGeometry(FLOOR_PIECES);
  const cut = rugGeometry(FLOOR_PIECES, 0.6);
  for (const geometry of [plain, cut]) geometry.computeBoundingBox();
  expect(cut.boundingBox!.min.distanceTo(plain.boundingBox!.min)).toBeCloseTo(0, 5);
  expect(cut.boundingBox!.max.distanceTo(plain.boundingBox!.max)).toBeCloseTo(0, 5);
  expect(cut.index!.count / 3).toBeLessThanOrEqual(4_500);
  expect(cut.getAttribute('normal').getY(0)).toBeCloseTo(1, 5);
});
