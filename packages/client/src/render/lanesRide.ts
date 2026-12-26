import { RIDE_SECONDS } from '@lodgy/shared';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { balloonGeometry } from './balloon';
import { grain } from './lanesLand';
import { painted } from './villaKit';
import { fitted, hasModel, instantiate } from './models';

// The cut after the search: the shuttle's lamps on a dirt track, then the balloons on the flying field, lit one after another by their burners.
// It stands far from the lanes, which are hidden while it shows.

export const RIDE_AT = { x: 600, z: 0 };
// s of the cut on the track before the field.
export const TRACK_SECONDS = 4;

const FIELD = [
  { x: 62, z: -16, size: 1, lean: 0, variant: 'striped' },
  { x: 78, z: 20, size: 0.95, lean: 0, variant: 'striped' },
  { x: 48, z: 15, size: 0.8, lean: 1.28, variant: 'coral' },
  { x: 104, z: -34, size: 0.9, lean: 0, variant: 'coral' },
  { x: 92, z: -2, size: 0.85, lean: 0.55, variant: 'striped' },
  { x: 130, z: 26, size: 1, lean: 0, variant: 'striped' },
  { x: 140, z: -12, size: 0.9, lean: 0, variant: 'striped' },
] as const;

export interface LanesRide {
  group: THREE.Group;
  // Draws the cut and takes the camera for it; `left` counts down and `ending` holds the last view.
  frame(args: { left: number; ending: boolean; camera: THREE.PerspectiveCamera; now: number }): void;
  hide(): void;
  dispose(): void;
}

export function createLanesRide(lite: boolean): LanesRide {
  const group = new THREE.Group();
  group.name = 'lanes-ride';
  group.position.set(RIDE_AT.x, 0, RIDE_AT.z);
  group.visible = false;
  const earth = new THREE.PlaneGeometry(420, 300, 140, 100).rotateX(-Math.PI / 2).translate(80, 0, 0);
  const at = earth.getAttribute('position') as THREE.BufferAttribute;
  const shade = new Float32Array(at.count * 3);
  const [soil, rut, scrub] = [new THREE.Color('#6b4c36'), new THREE.Color('#a9835c'), new THREE.Color('#4d4a2c')];
  const out = new THREE.Color();
  for (let i = 0; i < at.count; i++) {
    const [x, z] = [at.getX(i), at.getZ(i)];
    // The track runs east along z = 0, two ruts in it.
    const off = Math.abs(z);
    at.setY(i, grain(x * 0.3, z * 0.3) * Math.min(1, Math.max(0, off - 3) / 6) * 0.7);
    out.copy(soil).lerp(scrub, Math.max(0, grain(x * 0.2 + 3, z * 0.2)) * (off > 5 ? 1 : 0));
    if (off < 2.6 && x < 40) out.lerp(rut, Math.abs(off - 1.2) < 0.9 ? 0.9 : 0.45);
    out.multiplyScalar(1 + grain(x, z) * 0.18).toArray(shade, i * 3);
  }
  earth.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  earth.computeVertexNormals();
  const land = new THREE.Mesh(earth, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  group.add(land);
  // Stones along the track, to show the speed.
  const stones: THREE.BufferGeometry[] = [];
  for (let x = -90; x < 40; x += 3.4) for (const s of [-1, 1]) stones.push(new THREE.DodecahedronGeometry(0.18 + Math.abs(grain(x, s)) * 0.3, 1).scale(1.3, 0.7, 1).translate(x + grain(s, x) * 2, 0.1, s * (3.2 + Math.abs(grain(x * 2, s)))));
  const rocks = new THREE.Mesh(mergeGeometries(stones)!, new THREE.MeshStandardMaterial({ color: 0x8a6f58, roughness: 1 }));
  for (const stone of stones) stone.dispose();
  group.add(rocks);

  const shuttle = new THREE.Group();
  if (hasModel('airport.minibus')) shuttle.add(fitted(instantiate('airport.minibus')!, { z: 5 }, -Math.PI / 2));
  const lamps = new THREE.SpotLight(0xfff0d0, 90, 40, 0.55, 0.7, 1);
  lamps.position.set(2.6, 0.9, 0);
  lamps.target.position.set(12, 0, 0);
  shuttle.add(lamps, lamps.target);
  group.add(shuttle);

  // Each balloon's cloth lights from within when its burner roars.
  const balloons = FIELD.map((spot, i) => {
    const flare = { value: 0 };
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.flare = flare;
      shader.fragmentShader = `uniform float flare;\n${shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.72, 0.42) * flare;')}`;
    };
    material.customProgramCacheKey = () => 'ride-balloon';
    const mesh = new THREE.Mesh(balloonGeometry(spot.variant, !lite && i < 3 ? 'near' : 'far'), material);
    mesh.position.set(spot.x, spot.lean ? spot.lean * 3 : 0, spot.z);
    mesh.scale.setScalar(spot.size);
    mesh.rotation.x = spot.lean;
    group.add(mesh);
    return { mesh, flare };
  });
  const flames = new THREE.BufferGeometry().setFromPoints(FIELD.map((spot) => new THREE.Vector3(spot.x, 3.4, spot.z)));
  flames.setAttribute('color', new THREE.BufferAttribute(new Float32Array(FIELD.length * 3), 3));
  const flame = painted(
    64,
    9,
    (c, size) => {
      const fade = c.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
      fade.addColorStop(0, 'rgba(255,255,255,1)');
      fade.addColorStop(1, 'rgba(255,150,60,0)');
      c.fillStyle = fade;
      c.fillRect(0, 0, size, size);
    },
    false,
  );
  const fire = new THREE.Points(flames, new THREE.PointsMaterial({ size: 4.5, map: flame, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
  group.add(fire);
  let ended: number | null = null;

  return {
    group,
    frame({ left, ending, camera, now }) {
      group.visible = true;
      if (!ending) ended = null;
      else ended ??= now;
      const elapsed = ending ? RIDE_SECONDS + (now - ended!) : RIDE_SECONDS - left;
      const track = elapsed < TRACK_SECONDS;
      shuttle.position.set(track ? -62 + elapsed * 11 : 26, 0.02 + Math.abs(Math.sin(now * 11)) * (track ? 0.05 : 0), 0);
      if (track) {
        camera.position.set(RIDE_AT.x + shuttle.position.x - 12, 4.6, RIDE_AT.z + 6);
        camera.lookAt(RIDE_AT.x + shuttle.position.x + 7, 0.6, RIDE_AT.z - 0.5);
      } else {
        const t = Math.min(1, (elapsed - TRACK_SECONDS) / (RIDE_SECONDS - TRACK_SECONDS));
        const ease = t * t * (3 - 2 * t);
        camera.position.set(RIDE_AT.x + 8 + ease * 8, 2.4 + ease * 4.5, RIDE_AT.z + 8 - ease * 6);
        camera.lookAt(RIDE_AT.x + 70, 6 + ease * 8, RIDE_AT.z - 4);
      }
      const colour = flames.getAttribute('color') as THREE.BufferAttribute;
      balloons.forEach(({ flare }, i) => {
        // They catch one after the other, then breathe.
        const lit = elapsed - TRACK_SECONDS - 0.2 - i * 0.7;
        const roar = lit < 0 ? 0 : 0.55 + 0.45 * Math.max(0, Math.sin(lit * 2.6 + i)) ** 3;
        flare.value = roar * (1.15 + 0.15 * Math.sin(now * 23 + i));
        colour.setXYZ(i, roar, roar * 0.6, roar * 0.2);
      });
      colour.needsUpdate = true;
    },
    hide() {
      group.visible = false;
      ended = null;
    },
    dispose() {
      earth.dispose();
      rocks.geometry.dispose();
      for (const { mesh } of balloons) {
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
      }
      flames.dispose();
      fire.material.dispose();
      flame?.dispose();
    },
  };
}
