import { BRIDGE_ABUTMENT, CORRIDOR_OUTER, WATER_DEPTH_BELOW_ROAD, routeFrame, type BuiltCourse } from '@lodgy/shared';
import * as THREE from 'three';
import type { SceneOptions } from './groundTextures';
import { landHeight } from './terrain';

export interface WaterPlane {
  // Centre of the plane.
  x: number;
  y: number;
  z: number;
  // Turn about the vertical axis that puts the plane's long side along the road.
  yaw: number;
  length: number;
  width: number;
}

// Across the ravine; the land beyond rises over the plane's edges, so it only needs to be wide enough to fill the cut.
export const WATER_WIDTH = 2 * CORRIDOR_OUTER;

// One plane under each ravine span, between the abutments, WATER_DEPTH_BELOW_ROAD under the approach deck.
export function waterPlanes(course: BuiltCourse): WaterPlane[] {
  if (course.ravines.length === 0) return [];
  const frame = routeFrame(course);
  return course.ravines.flatMap((span) => {
    const from = span.from + BRIDGE_ABUTMENT;
    const to = span.to - BRIDGE_ABUTMENT;
    if (to <= from) return [];
    const a = frame.pointAt(from);
    const b = frame.pointAt(to);
    const middle = frame.pointAt((from + to) / 2);
    // The deck at the abutment, not in the middle, where a broken bridge dips.
    const deck = frame.heightAtAlong(from + 1);
    return [{ x: middle.x, y: deck - WATER_DEPTH_BELOW_ROAD, z: middle.z, yaw: Math.atan2(-(b.z - a.z), b.x - a.x), length: to - from, width: WATER_WIDTH }];
  });
}

const WATER_COLOUR = 0x2f6f8f;
const SCROLL_SPEED = 0.012;

// A small tiling normal map from layered sines, so the water needs no file.
function rippleNormals(): THREE.DataTexture {
  const size = 64;
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      heights[y * size + x] = Math.sin(u * 2 + Math.sin(v * 3)) * 0.5 + Math.sin(v * 3 + u) * 0.3 + Math.sin(u * 5 - v * 2) * 0.2;
    }
  }
  const data = new Uint8Array(size * size * 4);
  const at = (x: number, y: number) => heights[((y + size) % size) * size + ((x + size) % size)]!;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * 2;
      const dy = (at(x, y + 1) - at(x, y - 1)) * 2;
      const length = Math.hypot(dx, dy, 1);
      data.set([Math.round(((-dx / length) * 0.5 + 0.5) * 255), Math.round(((-dy / length) * 0.5 + 0.5) * 255), Math.round(((1 / length) * 0.5 + 0.5) * 255), 255], (y * size + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

// The water's material: translucent, with a slowly scrolling normal. Phones (lite) get a flat colour with no sky reflection and no normal map.
function waterMaterial({ lite = false, flat = false }: SceneOptions): { material: THREE.MeshStandardMaterial; normals: THREE.DataTexture | null } {
  const normals = lite || flat ? null : rippleNormals();
  const material = new THREE.MeshStandardMaterial({
    color: WATER_COLOUR,
    transparent: true,
    opacity: 0.72,
    roughness: lite || flat ? 1 : 0.26,
    metalness: 0,
    envMapIntensity: lite || flat ? 0 : 1,
    depthWrite: false,
    normalMap: normals,
  });
  return { material, normals };
}

// m between the river's vertices, fine enough for the foam to follow the bank.
const RIVER_CELL = 2;
// m, a depth for water with no bed to measure.
const OPEN_WATER = 3;

// Colour from the depth, and white water where the bed comes up to the surface, along the banks and around rocks.
function shaded(material: THREE.MeshStandardMaterial, time: { value: number }): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.vertexShader = `attribute float depth;\nvarying float vDepth;\nvarying vec2 vRiverAt;\n${shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvDepth = depth;\nvRiverAt = ( modelMatrix * vec4( position, 1.0 ) ).xz;')}`;
    shader.fragmentShader = `uniform float uTime;\nvarying float vDepth;\nvarying vec2 vRiverAt;\n${shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      // Waves at unrelated headings, gone by the distance where they would turn into a grid of dots.
      float near = 1.0 - smoothstep( 20.0, 90.0, length( vViewPosition ) );
      float wave = near * ( sin( dot( vRiverAt, vec2( 1.9, 0.7 ) ) + uTime * 1.3 + sin( dot( vRiverAt, vec2( -0.31, 0.53 ) ) ) * 3.0 ) * 0.6 + sin( dot( vRiverAt, vec2( -0.9, 2.6 ) ) - uTime * 1.7 + sin( vRiverAt.x * 0.77 ) * 2.0 ) * 0.4 );
      // The waterline wanders: the bed is shaped in ruled lines, the river should not be.
      float bank = 0.5 + 0.27 * sin( vRiverAt.x * 0.13 + 2.0 * sin( vRiverAt.y * 0.11 ) ) + 0.15 * sin( dot( vRiverAt, vec2( 0.29, 0.21 ) ) + 1.7 * sin( vRiverAt.x * 0.07 ) ) + 0.08 * sin( dot( vRiverAt, vec2( -0.57, 0.83 ) ) );
      // As a depth, so the shallow edge turns into small bays and spits.
      float shore = 0.08 + 0.8 * bank * bank;
      vec3 shallow = vec3( 0.17, 0.2, 0.09 );
      vec3 deep = vec3( 0.035, 0.085, 0.06 );
      diffuseColor.rgb = mix( shallow, deep, smoothstep( 0.0, 1.1, vDepth - shore ) ) * ( 1.0 + wave * 0.1 );
      float foam = 1.0 - smoothstep( shore, shore + 0.4 + wave * 0.18, vDepth );
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.75, 0.78, 0.74 ), foam * 0.85 );
      diffuseColor.a = ( mix( 0.6, 0.92, smoothstep( 0.0, 0.8, vDepth - shore ) ) + foam * 0.2 ) * smoothstep( shore - 0.25, shore, vDepth );`)}`;
    // Two layers of ripples at different sizes and headings instead of the map's one tile.
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `#ifdef USE_NORMALMAP_TANGENTSPACE
      vec2 broad = texture2D( normalMap, vRiverAt / 13.0 + uTime * vec2( 0.017, 0.011 ) ).xy;
      vec2 small = texture2D( normalMap, mat2( 0.5, 0.866, -0.866, 0.5 ) * vRiverAt / 4.7 - uTime * vec2( 0.031, 0.019 ) ).xy;
      vec2 slope = ( broad + small - 1.0 ) * 0.9 * ( 1.0 - smoothstep( 20.0, 90.0, length( vViewPosition ) ) );
      normal = normalize( normal + ( viewMatrix * vec4( slope.x, 0.0, slope.y, 0.0 ) ).xyz );
    #endif`);
  };
  material.customProgramCacheKey = () => 'river';
}

function waterPlane(material: THREE.Material, normals: THREE.DataTexture | null, length: number, width: number, yaw: number, at: { x: number; y: number; z: number }, course?: BuiltCourse, time?: { value: number }): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(length, width, course ? Math.ceil(length / RIVER_CELL) : 1, course ? Math.ceil(width / RIVER_CELL) : 1);
  const local = geometry.getAttribute('position');
  const depth = new Float32Array(local.count).fill(OPEN_WATER);
  if (course) {
    // The plane is laid flat (x stays, y turns to -z) and then turned by `yaw`.
    for (let i = 0; i < local.count; i++) {
      const u = local.getX(i);
      const v = -local.getY(i);
      // The ends of the reach are pushed out unevenly, so the water does not stop on a ruled line.
      const end = Math.abs(u) > length / 2 - 0.01 ? Math.sign(u) * (5 + 4 * Math.sin(v * 0.11) + 3 * Math.sin(v * 0.37 + 1.3)) : 0;
      local.setX(i, u + end);
      // Near the ends the bed is read some metres farther out, by a distance that changes along the bank: spits of dry
      // ground reach into the river.
      const reach = u + end + (Math.abs(u) > length / 2 - 16 ? Math.sign(u) * Math.max(0, 4 + 4.5 * Math.sin(v * 0.075 + 2 * Math.sin(v * 0.029)) + 2.5 * Math.sin(v * 0.23 + u)) : 0);
      depth[i] = at.y - landHeight(course, at.x + reach * Math.cos(yaw) + v * Math.sin(yaw), at.z - reach * Math.sin(yaw) + v * Math.cos(yaw));
    }
  }
  geometry.setAttribute('depth', new THREE.BufferAttribute(depth, 1));
  // The ripples repeat every 6 m on every plane.
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * length) / 6, (uv.getY(i) * width) / 6);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.order = 'YXZ';
  mesh.rotation.set(-Math.PI / 2, yaw, 0);
  mesh.position.set(at.x, at.y, at.z);
  mesh.renderOrder = 1;
  mesh.onBeforeRender = () => {
    if (time) time.value = performance.now() / 1000;
    normals?.offset.set((performance.now() * SCROLL_SPEED) % 1, (performance.now() * SCROLL_SPEED * 0.6) % 1);
  };
  return mesh;
}

export function createWaterMeshes(course: BuiltCourse, options: SceneOptions = {}): THREE.Group {
  const group = new THREE.Group();
  const planes = waterPlanes(course);
  if (planes.length === 0) return group;
  const { material, normals } = waterMaterial(options);
  const time = { value: 0 };
  shaded(material, time);
  for (const plane of planes) group.add(waterPlane(material, normals, plane.length, plane.width, plane.yaw, plane, course, time));
  return group;
}

// A pool's water: a plane `x0..x1` by `z0..z1` at height y, in the water's own look.
export function createPoolWater(bounds: { x0: number; x1: number; z0: number; z1: number; y: number }, options: SceneOptions = {}): THREE.Mesh {
  const { material, normals } = waterMaterial(options);
  return waterPlane(material, normals, bounds.x1 - bounds.x0, bounds.z1 - bounds.z0, 0, { x: (bounds.x0 + bounds.x1) / 2, y: bounds.y, z: (bounds.z0 + bounds.z1) / 2 });
}
