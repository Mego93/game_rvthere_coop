import { LANES_VEHICLES, terrainHeightAt, type BuiltCourse, type LaneVehicle, type Vec3 } from '@lodgy/shared';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createAnimator, type Animator } from './humanAnimator';
import { createHuman, disposeHuman, type Human, type HumanLook } from './humanRig';
import { fitted, hasModel, instantiate, shadowed } from './models';
import { painted } from './villaKit';

// The six vehicles waiting in the lanes, their lamps and their people. Each is built facing -z and turned to its place.

export type Reaction = 'bread' | 'chickens' | 'tourists' | 'taxi' | 'call';

const LENGTH = 5;
const REACT_SECONDS = 7;
const CALL_SECONDS = 6;
// Half the gap between the lamps, their height and how far forward of the middle they sit.
const LAMP = { x: 0.68, y: 0.78, z: 2.45 };
const BEAM = 9;
const BEAM_OPACITY = 0.36;

// How much of a beam is left for someone at `p`, in the vehicle's own frame: none inside it or close by, all of it a few steps off.
export function beamClear(p: { x: number; z: number }): number {
  const along = Math.max(0, Math.min(1, (-p.z - LAMP.z) / BEAM));
  const nearest = -LAMP.z - along * BEAM;
  const off = Math.hypot(Math.max(0, Math.abs(p.x) - LAMP.x), p.z - nearest) - (0.09 + 1.26 * along);
  const t = Math.max(0, Math.min(1, (off - 0.5) / 2.5));
  return t * t * (3 - 2 * t);
}

// Light in dusty air: faint where the cone is seen edge on, so that it never shows an edge, and gone close to the eye.
function beamMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { strength: { value: BEAM_OPACITY } },
    vertexColors: true,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    vertexShader: `varying vec3 shade, way, face;
void main() {
  shade = color;
  face = normalMatrix * normal;
  vec4 seen = modelViewMatrix * vec4(position, 1.0);
  way = -seen.xyz;
  gl_Position = projectionMatrix * seen;
}`,
    fragmentShader: `uniform float strength;
varying vec3 shade, way, face;
void main() {
  float turned = abs(dot(normalize(face), normalize(way)));
  float soft = turned * sqrt(turned) * smoothstep(1.0, 4.0, length(way));
  gl_FragColor = vec4(shade, strength * soft);
  #include <colorspace_fragment>
}`,
  });
}

interface Body {
  model: string;
  // Turns the file to face -z.
  turn: number;
}

const BODIES: Readonly<Record<LaneVehicle, Body>> = {
  shuttle: { model: 'airport.minibus', turn: 0 },
  tourists: { model: 'airport.minibus', turn: 0 },
  bakery: { model: 'decor.town.van', turn: Math.PI },
  chickens: { model: 'decor.town.pickup', turn: Math.PI },
  taxi: { model: 'airport.taxi', turn: Math.PI },
};

const base = { skin: '#c98f66', top: '#444', trousers: '#2e3038', shoes: '#1d1b1a', hair: { style: 'short', colour: '#1d1713' }, facial: 'none', outfit: 'sweater', glasses: 'none', hat: 'none', face: 0 } satisfies HumanLook;
const PEOPLE: Readonly<Record<'driver' | 'baker' | 'cabby' | 'farmer' | 'touristA' | 'touristB' | 'touristC', HumanLook>> = {
  driver: { ...base, top: '#2f4858', outfit: 'jacket', under: '#d9d4c6', facial: 'moustache', hat: 'cap', face: 2 },
  baker: { ...base, skin: '#a86f48', top: '#f4f0e6', trousers: '#6a5848', outfit: 'tee', hat: 'turban', facial: 'beard', face: 1 },
  cabby: { ...base, top: '#7c5a36', outfit: 'halfzip', facial: 'moustache', hair: { style: 'bald', colour: '#2a211c' }, face: 4 },
  farmer: { ...base, skin: '#9c6238', top: '#5d6b43', robe: '#8d7a5c', hat: 'hood', facial: 'beard', face: 3 },
  touristA: { ...base, skin: '#f2c8a4', top: '#e2574c', trousers: '#cdbb94', outfit: 'tee', hat: 'cap', hair: { style: 'wavy', colour: '#b98a4a' }, face: 5 },
  touristB: { ...base, skin: '#f6d1a5', top: '#4a7fc1', trousers: '#5b6472', outfit: 'hoodie', hat: 'beanie', hair: { style: 'long', colour: '#8c4a2a' }, face: 0 },
  touristC: { ...base, skin: '#8d5a38', top: '#e8b23a', trousers: '#3d4a3a', outfit: 'sweatshirt', glasses: 'round', face: 2 },
};

interface Person {
  human: Human;
  animator: Animator;
  root: THREE.Group;
  asleep: boolean;
  home: number;
}

interface Waiting {
  group: THREE.Group;
  kind: LaneVehicle;
  body: THREE.Object3D | null;
  people: Person[];
  beams: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  extras: THREE.Object3D[];
}

function coloured(geometry: THREE.BufferGeometry, hex: string): THREE.BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  if (flat !== geometry) geometry.dispose();
  flat.deleteAttribute('uv');
  const colour = new THREE.Color(hex);
  const array = new Float32Array(flat.getAttribute('position').count * 3);
  for (let i = 0; i < array.length; i += 3) colour.toArray(array, i);
  flat.setAttribute('color', new THREE.BufferAttribute(array, 3));
  return flat;
}
const join = (parts: THREE.BufferGeometry[]) => {
  const out = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  return out;
};
const slab = (hex: string, w: number, h: number, d: number, x: number, y: number, z: number) => coloured(new RoundedBoxGeometry(w, h, d, 2, Math.min(0.04, w / 3, h / 3, d / 3)).translate(x, y, z), hex);

// A plump hen facing +z, about 0.4 m long, on her feet at y = 0.
export function henGeometry(body = '#f3ead8'): THREE.BufferGeometry {
  const ball = (hex: string, r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, seg = 12) => coloured(new THREE.SphereGeometry(r, seg, Math.ceil(seg * 0.7)).scale(sx, sy, sz).translate(x, y, z), hex);
  const cone = (hex: string, r: number, h: number, x: number, y: number, z: number, tip: number) => coloured(new THREE.ConeGeometry(r, h, 7).rotateX(tip).translate(x, y, z), hex);
  return join([
    ball(body, 0.13, 0, 0.2, 0, 0.95, 0.95, 1.25),
    ball(body, 0.075, 0, 0.33, 0.13, 1, 1.25, 1),
    ball(body, 0.09, 0.085, 0.215, -0.01, 0.4, 0.8, 1.2, 8),
    ball(body, 0.09, -0.085, 0.215, -0.01, 0.4, 0.8, 1.2, 8),
    cone(body, 0.075, 0.18, 0, 0.3, -0.18, -0.75),
    cone('#e7a83a', 0.025, 0.07, 0, 0.355, 0.22, Math.PI / 2),
    ball('#c9362c', 0.03, 0, 0.425, 0.14, 0.45, 1, 1.3, 8),
    ball('#c9362c', 0.02, 0, 0.32, 0.2, 0.6, 1.3, 0.8, 8),
    ball('#111111', 0.011, 0.055, 0.365, 0.17, 1, 1, 1, 6),
    ball('#111111', 0.011, -0.055, 0.365, 0.17, 1, 1, 1, 6),
    ...[-0.05, 0.05].map((x) => coloured(new THREE.CylinderGeometry(0.009, 0.009, 0.1, 5).translate(x, 0.05, 0), '#d8942f')),
    ...[-0.05, 0.05].map((x) => coloured(new THREE.BoxGeometry(0.045, 0.01, 0.07).translate(x, 0.005, 0.02), '#d8942f')),
  ]);
}

// The wooden crates of the chicken truck, over its bed at the back (+z).
function crates(): THREE.BufferGeometry {
  const wood = '#9a6b3f';
  const parts: THREE.BufferGeometry[] = [];
  for (const [y, z] of [[1.0, 1.0], [1.0, 1.95], [1.55, 1.45]] as const) {
    for (const x of [-0.72, 0.72]) for (const dz of [-0.4, 0.4]) parts.push(slab(wood, 0.07, 0.55, 0.07, x, y + 0.27, z + dz));
    for (const dy of [0.02, 0.52]) {
      for (const dz of [-0.4, 0.4]) parts.push(slab(wood, 1.5, 0.05, 0.05, 0, y + dy, z + dz));
      for (const x of [-0.72, 0.72]) parts.push(slab(wood, 0.05, 0.05, 0.8, x, y + dy, z));
    }
    for (let x = -0.54; x < 0.6; x += 0.18) for (const dz of [-0.4, 0.4]) parts.push(coloured(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 5).translate(x, y + 0.27, z + dz), '#c39a68'));
    for (let dz = -0.22; dz < 0.3; dz += 0.22) for (const x of [-0.72, 0.72]) parts.push(coloured(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 5).translate(x, y + 0.27, z + dz), '#c39a68'));
  }
  return join(parts);
}

// The small balloon painted on the right shuttle's doors: stripes, ropes, a basket.
const balloonBadge = () =>
  painted(
    256,
    7,
    (c, size) => {
      c.clearRect(0, 0, size, size);
      c.fillStyle = '#f6f1e4';
      c.beginPath();
      c.arc(size / 2, size / 2, size * 0.49, 0, Math.PI * 2);
      c.fill();
      c.save();
      c.beginPath();
      c.moveTo(128, 180);
      c.bezierCurveTo(108, 156, 52, 128, 52, 90);
      c.bezierCurveTo(52, 14, 204, 14, 204, 90);
      c.bezierCurveTo(204, 128, 148, 156, 128, 180);
      c.clip();
      ['#d8402f', '#f2a541', '#2f6fb0', '#f2a541', '#d8402f'].forEach((hex, i) => {
        c.fillStyle = hex;
        c.fillRect(52 + i * 30.5, 20, 31, 170);
      });
      c.restore();
      c.strokeStyle = '#4a3a2a';
      c.lineWidth = 4;
      for (const x of [112, 144]) {
        c.beginPath();
        c.moveTo(x, 164);
        c.lineTo(x < 128 ? 116 : 140, 196);
        c.stroke();
      }
      c.fillStyle = '#8a5a32';
      c.fillRect(112, 196, 32, 24);
    },
    false,
  );

const bubble = (words: string) =>
  painted(
    128,
    3,
    (c, size) => {
      c.clearRect(0, 0, size, size);
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.ellipse(64, 56, 60, 44, 0, 0, Math.PI * 2);
      c.moveTo(48, 90);
      c.lineTo(40, 122);
      c.lineTo(76, 96);
      c.fill();
      c.fillStyle = '#20222a';
      c.font = '800 40px system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(words, 64, 58, 100);
    },
    false,
  );

// A headlamp's beam: an open cone, bright at the lamp and gone at its end.
function beam(x: number): THREE.BufferGeometry {
  const cone = new THREE.CylinderGeometry(0.09, 1.35, BEAM, 20, 8, true);
  const at = cone.getAttribute('position');
  const shade = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) {
    const fade = ((at.getY(i) + BEAM / 2) / BEAM) ** 2.2;
    shade.set([fade, 0.93 * fade, 0.74 * fade], i * 3);
  }
  cone.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  cone.rotateX(Math.PI / 2 - 0.09);
  cone.translate(x, LAMP.y - 0.4, -LAMP.z - BEAM / 2);
  return cone;
}

export interface LanesVehicles {
  group: THREE.Group;
  update(args: { vehicles: readonly LaneVehicle[] | null; called: boolean; feet: Vec3 | null; eye: Vec3 | null; now: number }): void;
  // Somebody at `pos` used the vehicle there.
  react(kind: Reaction, pos: Vec3, now: number): void;
  dispose(): void;
}

export function createLanesVehicles(course: BuiltCourse, lite: boolean): LanesVehicles {
  const group = new THREE.Group();
  group.name = 'lanes-vehicles';
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0, emissive: 0x000000 });
  const badge = balloonBadge();
  const badgeMaterial = new THREE.MeshStandardMaterial({ map: badge, transparent: true, roughness: 0.5, emissive: 0xffffff, emissiveMap: badge, emissiveIntensity: 0.04, color: 0xb8b8b8, polygonOffset: true, polygonOffsetFactor: -2 });
  const bubbles = new Map(['!', '?!', 'Zz'].map((words) => [words, new THREE.SpriteMaterial({ map: bubble(words), transparent: true, depthWrite: false })]));
  const lampGlow = painted(
    64,
    5,
    (c, size) => {
      const fade = c.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
      fade.addColorStop(0, 'rgba(255,255,255,1)');
      fade.addColorStop(0.18, 'rgba(255,244,214,0.75)');
      fade.addColorStop(1, 'rgba(255,220,150,0)');
      c.fillStyle = fade;
      c.fillRect(0, 0, size, size);
    },
    false,
  );
  const points = (count: number, size: number, map: THREE.Texture | null, name: string) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3).fill(1), 3));
    const made = new THREE.Points(geometry, new THREE.PointsMaterial({ size, map, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
    made.frustumCulled = false;
    made.name = name;
    group.add(made);
    return made;
  };
  // Two white and two red a vehicle: seen through anything but walls, far off.
  const lamps = points(LANES_VEHICLES.length * 4, 1.15, lampGlow, 'lanes-lamps');
  const motes = LANES_VEHICLES.length * (lite ? 22 : 40);
  const dust = points(motes, 0.055, lampGlow, 'lanes-dust');

  const hens = new THREE.InstancedMesh(henGeometry(), paint, 10);
  hens.name = 'lanes-hens';
  hens.frustumCulled = false;
  hens.castShadow = true;
  group.add(hens);

  let waiting: Waiting[] = [];
  let order = '';
  let reaction: { kind: Reaction; place: number; at: Vec3; start: number } | null = null;
  let last: number | null = null;
  let flashing: number | null = null;
  let called = false;

  const ground = (x: number, z: number) => terrainHeightAt(course, x, z) ?? 0;

  const person = (holder: THREE.Group, look: HumanLook, x: number, z: number, yaw: number, sitting: boolean, asleep: boolean): Person | null => {
    const human = createHuman(look, { whole: true });
    if (!human) return null;
    const root = new THREE.Group();
    root.add(human.root);
    // The figure's front is +z.
    root.position.set(x, sitting ? 0.06 : 0, z);
    root.rotation.y = yaw;
    const animator = createAnimator(human);
    animator.update({ base: sitting ? 'sit' : 'idle' }, 0.5);
    holder.add(root);
    if (sitting) {
      const stool = new THREE.Mesh(join([slab('#3a5a8a', 0.42, 0.32, 0.42, 0, 0.2, -0.02), slab('#6a4a30', 0.46, 0.05, 0.46, 0, 0.385, -0.02)]), paint);
      stool.position.set(x, 0, z);
      holder.add(stool);
    }
    return { human, animator, root, asleep, home: yaw };
  };

  const build = (kind: LaneVehicle): Waiting => {
    const holder = new THREE.Group();
    holder.name = `vehicle-${kind}`;
    const { model, turn } = BODIES[kind];
    let body: THREE.Object3D | null = null;
    if (hasModel(model)) {
      body = shadowed(fitted(instantiate(model)!, { z: LENGTH }, turn));
      holder.add(body);
    }
    const extras: THREE.Object3D[] = [];
    const add = <T extends THREE.Object3D>(object: T): T => {
      holder.add(object);
      extras.push(object);
      return object;
    };
    const beams = new THREE.Mesh(join([beam(-LAMP.x), beam(LAMP.x)]), beamMaterial());
    beams.name = 'beams';
    beams.renderOrder = 4;
    holder.add(beams);
    const size = body ? new THREE.Box3().setFromObject(body).getSize(new THREE.Vector3()) : new THREE.Vector3(2.1, 2.1, LENGTH);
    const side = size.x / 2;
    const people: (Person | null)[] = [];
    // All face out from the vehicle's near side (+x), where a friend walks up.
    if (kind === 'shuttle') {
      for (const s of [-1, 1]) {
        const mark = add(new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), badgeMaterial));
        mark.name = 'balloon-badge';
        mark.position.set(s * (side + 0.012), 1.12, -0.95);
        mark.rotation.y = (s * Math.PI) / 2;
      }
      people.push(person(holder, PEOPLE.driver, side + 0.55, -1.9, Math.PI / 2, false, false));
    } else if (kind === 'tourists') {
      people.push(
        person(holder, PEOPLE.touristA, side + 0.5, -1.6, Math.PI / 2, false, false),
        person(holder, PEOPLE.touristB, side + 0.55, 0.2, Math.PI / 2 - 0.2, true, true),
        person(holder, PEOPLE.touristC, side + 0.55, 1.15, Math.PI / 2 + 0.25, true, true),
      );
    } else if (kind === 'bakery') {
      people.push(person(holder, PEOPLE.baker, side + 0.6, 1.3, Math.PI / 2, false, false));
      // A table of trays by the back doors, heaped with round loaves.
      const table = [slab('#8a6038', 0.7, 0.06, 1.3, side + 0.45, 0.82, 2.0)];
      for (const x of [-0.28, 0.28]) for (const z of [-0.56, 0.56]) table.push(slab('#5a3c22', 0.06, 0.8, 0.06, side + 0.45 + x, 0.4, 2.0 + z));
      for (let i = 0; i < 14; i++) {
        const layer = i < 9 ? 0 : 1;
        table.push(coloured(new THREE.SphereGeometry(0.13, 12, 8).scale(1, 0.42, 1).translate(side + 0.3 + (i % 3) * 0.17 - layer * 0.02, 0.89 + layer * 0.07, 1.55 + Math.floor(i / 3) * 0.26 - layer * 0.5), i % 4 ? '#d9a055' : '#c4853c'));
      }
      const heap = add(new THREE.Mesh(join(table), paint));
      heap.name = 'bread';
    } else if (kind === 'chickens') {
      people.push(person(holder, PEOPLE.farmer, side + 0.55, -1.2, Math.PI / 2, false, false));
      const load = add(new THREE.Mesh(crates(), paint));
      load.name = 'crates';
      load.castShadow = true;
      for (let i = 0; i < 8; i++) {
        const hen = add(new THREE.Mesh(henGeometry(i % 3 === 1 ? '#b8733a' : '#f3ead8'), paint));
        hen.position.set(-0.45 + (i % 3) * 0.45, i < 6 ? 1.04 : 1.6, i < 6 ? 0.85 + Math.floor(i / 3) * 0.95 : 1.45);
        hen.rotation.y = i * 2.1;
        hen.scale.setScalar(0.85);
      }
    } else {
      people.push(person(holder, PEOPLE.cabby, side + 0.55, -0.4, Math.PI / 2, true, true));
    }
    group.add(holder);
    return { group: holder, kind, body, people: people.filter((p) => p !== null), beams, extras };
  };

  const clear = () => {
    for (const each of waiting) {
      group.remove(each.group);
      for (const p of each.people) disposeHuman(p.human);
      each.group.traverse((object) => {
        if (object instanceof THREE.Mesh && each.extras.includes(object) && object.material === paint) object.geometry.dispose();
      });
      each.beams.geometry.dispose();
      each.beams.material.dispose();
    }
    waiting = [];
  };

  const sprites = Array.from({ length: 4 }, () => {
    const sprite = new THREE.Sprite(bubbles.get('Zz')!);
    sprite.scale.set(0.5, 0.5, 1);
    sprite.visible = false;
    group.add(sprite);
    return sprite;
  });

  const matrix = new THREE.Matrix4();
  const turned = new THREE.Quaternion();
  const spot = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  const local = new THREE.Vector3();

  return {
    group,
    update({ vehicles, called: now_called, feet, eye, now }) {
      const seconds = last === null ? 0 : Math.max(0, now - last);
      last = now;
      group.visible = vehicles !== null;
      if (!vehicles) return;
      const wanted = vehicles.join();
      if (wanted !== order) {
        order = wanted;
        clear();
        waiting = vehicles.map((kind, i) => {
          const made = build(kind);
          const place = LANES_VEHICLES[i]!;
          made.group.position.set(place.x, ground(place.x, place.z), place.z);
          made.group.rotation.y = place.yaw;
          made.group.updateMatrixWorld(true);
          return made;
        });
        const lamp = lamps.geometry.getAttribute('position') as THREE.BufferAttribute;
        const tint = lamps.geometry.getAttribute('color') as THREE.BufferAttribute;
        waiting.forEach((each, i) => {
          [[-LAMP.x, -LAMP.z - 0.06], [LAMP.x, -LAMP.z - 0.06], [-LAMP.x, LAMP.z + 0.06], [LAMP.x, LAMP.z + 0.06]].forEach(([x, z], k) => {
            each.group.localToWorld(local.set(x!, LAMP.y, z!));
            lamp.setXYZ(i * 4 + k, local.x, local.y, local.z);
            if (k < 2) tint.setXYZ(i * 4 + k, 1, 0.95, 0.8);
            else tint.setXYZ(i * 4 + k, 0.55, 0.05, 0.03);
          });
        });
        lamp.needsUpdate = tint.needsUpdate = true;
      }
      if (now_called && !called) flashing = now;
      called = now_called;
      const flash = flashing !== null && now - flashing < CALL_SECONDS && Math.floor((now - flashing) * 4) % 2 === 0;
      lamps.material.size = 1.15;

      const since = reaction ? now - reaction.start : Infinity;
      if (since > REACT_SECONDS) reaction = null;
      let sprite = 0;
      waiting.forEach((each, i) => {
        let clear = 1;
        for (const who of [eye, feet]) if (who) clear = Math.min(clear, beamClear(each.group.worldToLocal(local.set(who.x, who.y, who.z))));
        each.beams.material.uniforms.strength!.value = BEAM_OPACITY * clear * (flash && each.kind === 'shuttle' ? 3 : 1);
        const active = reaction?.place === i ? reaction : null;
        // The engine runs: a shiver.
        if (each.body) each.body.position.y = Math.sin(now * 37 + i) * 0.006;
        const near = feet === null || Math.hypot(feet.x - each.group.position.x, feet.z - each.group.position.z) < (lite ? 30 : 45);
        for (const extra of each.extras) extra.visible = near;
        for (const p of each.people) {
          p.root.visible = near;
          if (!near) continue;
          const awake = !p.asleep || active !== null;
          p.animator.bend(awake ? null : { arms: 0, spine: 0.45 });
          p.animator.update({ base: p.asleep ? 'sit' : 'idle' }, seconds, now);
          // Woken or bothered, he turns to whoever did it.
          if (active) {
            p.root.getWorldPosition(spot);
            p.root.rotation.y = Math.atan2(active.at.x - spot.x, active.at.z - spot.z) - each.group.rotation.y;
          } else p.root.rotation.y = p.home;
          const words = active ? (active.kind === 'tourists' ? '?!' : active.kind === 'taxi' ? '!' : null) : p.asleep ? 'Zz' : null;
          if (words && sprite < sprites.length) {
            const mark = sprites[sprite++]!;
            mark.material = bubbles.get(words)!;
            p.root.getWorldPosition(mark.position).y += (p.asleep ? 1.55 : 2.05) + (words === 'Zz' ? Math.sin(now * 2 + sprite) * 0.06 : Math.abs(Math.sin(now * 9 + sprite)) * 0.12);
            mark.scale.setScalar(words === 'Zz' ? 0.34 : 0.55);
            mark.visible = true;
          }
        }
      });
      for (; sprite < sprites.length; sprite++) sprites[sprite]!.visible = false;

      // Out of their crates, round and round whoever opened them.
      const burst = reaction?.kind === 'chickens' ? reaction : null;
      hens.visible = burst !== null;
      if (burst) {
        const t = now - burst.start;
        for (let i = 0; i < hens.count; i++) {
          const angle = t * (2.2 + (i % 3) * 0.5) * (i % 2 ? 1 : -1) + i * 0.63;
          const radius = 0.7 + (i % 4) * 0.33 + Math.max(0, 1 - t) * 0.2 + Math.max(0, t - REACT_SECONDS + 2) * 1.2;
          const [x, z] = [burst.at.x + Math.sin(angle) * radius, burst.at.z + Math.cos(angle) * radius];
          const hop = Math.abs(Math.sin(t * 9 + i)) * 0.18 + Math.max(0, 1 - t * 1.4) * 1.1;
          turned.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, angle + (i % 2 ? Math.PI / 2 : -Math.PI / 2));
          hens.setMatrixAt(i, matrix.compose(spot.set(x, ground(x, z) + hop, z), turned, one));
        }
        hens.instanceMatrix.needsUpdate = true;
      }

      // Dust turning in the beams, and here and there a moth.
      const at = dust.geometry.getAttribute('position') as THREE.BufferAttribute;
      const shade = dust.geometry.getAttribute('color') as THREE.BufferAttribute;
      const each = motes / LANES_VEHICLES.length;
      waiting.forEach((vehicle, v) => {
        for (let k = 0; k < each; k++) {
          const i = v * each + k;
          const moth = k < 4;
          const phase = now * (moth ? 2.6 + k * 0.4 : 0.12) + i * 2.399;
          const along = moth ? 0.35 + 0.35 * Math.abs(Math.sin(phase * 0.7)) : ((k * 0.618 + now * 0.035) % 1) * 6 + 0.2;
          const spread = moth ? 0.25 : 0.1 + along * 0.12;
          vehicle.group.localToWorld(local.set((k % 2 ? LAMP.x : -LAMP.x) + Math.sin(phase * 1.7) * spread, LAMP.y - along * 0.07 + Math.cos(phase * 2.3) * spread, -LAMP.z - along));
          at.setXYZ(i, local.x, local.y, local.z);
          const bright = moth ? 1 : 0.55 * Math.max(0, 1 - along / 6.5);
          shade.setXYZ(i, bright, bright * 0.93, bright * (moth ? 0.7 : 0.75));
        }
      });
      at.needsUpdate = shade.needsUpdate = true;
    },
    react(kind, pos, now) {
      let place = 0;
      LANES_VEHICLES.forEach((v, i) => {
        if (Math.hypot(v.x - pos.x, v.z - pos.z) < Math.hypot(LANES_VEHICLES[place]!.x - pos.x, LANES_VEHICLES[place]!.z - pos.z)) place = i;
      });
      reaction = { kind, place, at: { x: pos.x, y: pos.y, z: pos.z }, start: now };
      if (kind === 'call') flashing = now;
    },
    dispose() {
      clear();
      hens.geometry.dispose();
      for (const cloud of [lamps, dust]) {
        cloud.geometry.dispose();
        cloud.material.dispose();
      }
      for (const material of [paint, badgeMaterial, ...bubbles.values()]) material.dispose();
      for (const material of bubbles.values()) material.map?.dispose();
      badge?.dispose();
      lampGlow?.dispose();
    },
  };
}
