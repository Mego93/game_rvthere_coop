import * as THREE from 'three';
import { bakeRoomLight, lightTextures, type RoomLightInput } from './palaisLight';
import { paintSheet, type Layer } from './palaisSheet';

// The materials of the two rooms. They take their light from the baked picture and none from the scene, so they look the same on every device.

// What a see-through shape is, in the last number of its finish.
export const SEE_THROUGH = { floor: 0, water: 1, glass: 2, shadow: 3 } as const;

const VERTEX_HEAD = /* glsl */ `
varying vec3 vAt;
varying vec3 vOut;
#ifdef ROOM_SHEET
attribute vec2 aUv;
attribute vec4 aFinish;
varying vec2 vSheet;
varying vec4 vFinish;
#endif
`;

const VERTEX_END = /* glsl */ `
#include <project_vertex>
{
  vec4 roomAt = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  roomAt = instanceMatrix * roomAt;
  #endif
  vAt = (modelMatrix * roomAt).xyz;
  vOut = inverseTransformDirection(transformedNormal, viewMatrix);
  #ifdef ROOM_SHEET
  vSheet = aUv;
  vFinish = aFinish;
  #endif
}
`;

const FRAGMENT_HEAD = /* glsl */ `
uniform sampler3D uLight;
uniform sampler3D uToward;
uniform vec3 uFrom;
uniform vec3 uSize;
uniform float uMost;
uniform vec3 uStage;
uniform vec4 uBall;
uniform float uTime;
uniform vec4 uFinish;
// Follow spots (x, z, radius, strength), the fire's flash (place, strength) and a light that fills the dark places.
uniform vec4 uSpot[ROOM_SPOTS];
uniform vec4 uFlare;
uniform float uFill;
varying vec3 vAt;
varying vec3 vOut;
#ifdef ROOM_SHEET
uniform highp sampler2DArray uSheet;
varying vec2 vSheet;
varying vec4 vFinish;
#endif
vec3 roomLight(vec3 at) {
  vec3 c = texture(uLight, (at - uFrom) / uSize).rgb;
  c = c * c * uMost;
  // Close to a lamp the light levels off, so that nothing burns out.
  return c / (1.0 + max(c.r, max(c.g, c.b)) * 0.38);
}
float ripple(vec2 p) {
  return sin(p.x * 5.1 + uTime * 0.9 + sin(p.y * 3.3 + uTime * 0.6) * 1.4) + sin(p.y * 6.7 - uTime * 0.8 + sin(p.x * 2.9 - uTime * 0.5) * 1.6);
}
`;

const FRAGMENT_END = /* glsl */ `
{
  vec3 albedo = diffuseColor.rgb;
  vec4 finish = uFinish;
  vec3 N = normalize(vOut);
  vec3 V = normalize(cameraPosition - vAt);
  vec3 P = vAt;
  float height = 0.0;
  #ifdef ROOM_SHEET
  finish = vec4(vFinish.x, vFinish.yz / 255.0, vFinish.w);
  vec3 painted = texture(uSheet, vec3(vSheet, floor(finish.x + 0.5))).rgb;
  albedo *= painted;
  height = dot(painted, vec3(0.3, 0.5, 0.2));
  #endif
  float gloss = finish.y;
  float metal = finish.z;
  // Below the floor everything is the room's reflection, lit as the thing itself.
  float plane = P.z > uStage.x && P.z < uStage.y ? uStage.z : 0.0;
  #ifndef ROOM_CLEAR
  if (P.y < plane - 0.02) {
    P.y = 2.0 * plane - P.y;
    N.y = -N.y;
    V.y = -V.y;
  }
  #endif
  if (dot(N, V) < 0.0) N = -N;
  #if defined(ROOM_BUMP) && defined(ROOM_SHEET)
  {
    vec3 px = dFdx(vAt), py = dFdy(vAt);
    vec3 r1 = cross(py, N), r2 = cross(N, px);
    float det = dot(px, r1);
    // Fades with the distance, where the relief is finer than a pixel.
    float near = clamp(1.6 - length(cameraPosition - vAt) / 12.0, 0.0, 1.0);
    vec3 slope = sign(det) * (dFdx(height) * r1 + dFdy(height) * r2) * 0.012 * near * (abs(finish.x - ROOM_VELVET) < 0.5 ? 0.0 : 1.0);
    N = normalize(abs(det) * N - slope);
  }
  #endif
  float facing = clamp(dot(N, V), 0.0, 1.0);
  vec3 at = P + N * 0.16;
  vec3 light = roomLight(at);
  vec3 toward = texture(uToward, (at - uFrom) / uSize).rgb * 2.0 - 1.0;
  float strong = min(length(toward), 1.0);
  vec3 D = toward / max(strong, 0.001);
  float lit = 0.5 + 0.5 * dot(N, D);
  vec3 diffuse = light * (1.0 - strong * 0.85 + strong * 1.9 * lit * lit);
  vec3 R = reflect(-V, N);
  float glint = pow(max(dot(R, D), 0.0), mix(5.0, 48.0, gloss));
  #ifdef ROOM_BUMP
  vec3 seen = roomLight(P + N * 0.1 + R * 1.3);
  #else
  vec3 seen = light;
  #endif
  float rim = pow(1.0 - facing, 4.0);
  vec3 shine = seen * (0.35 + glint * strong * gloss * 5.0) * gloss;
  // Polished metal shows a bright room above, a dark floor below and a line of light between them.
  float line = (R.y - 0.12) * 7.0;
  shine *= mix(1.0, 0.45 + 1.1 * smoothstep(-0.25, 0.75, R.y) + 1.5 * exp(-line * line), metal);
  if (uBall.w > 0.0) {
    // The mirror ball throws a turning net of small lights.
    vec3 from = P - uBall.xyz;
    float far = length(from);
    vec3 ray = from / far;
    float a = atan(ray.z, ray.x) + uTime * 0.12;
    float e = asin(clamp(ray.y, -1.0, 1.0)) * 7.0;
    float row = floor(e);
    float around = max(3.0, floor(38.0 * cos(row / 7.0)));
    vec2 cell = fract(vec2(a / 6.2832 * around, e)) - 0.5;
    float pick = fract(sin(row * 12.9 + floor(a / 6.2832 * around) * 7.3) * 43758.5);
    float spot = smoothstep(0.3, 0.12, length(cell)) * step(0.45, pick) * smoothstep(uBall.w, uBall.w * 0.4, far) * max(dot(N, -ray), 0.0);
    vec3 tone = pick > 0.82 ? vec3(1.0, 0.35, 0.4) : pick > 0.65 ? vec3(0.35, 0.55, 1.0) : vec3(1.0, 0.93, 0.8);
    diffuse += tone * spot * 1.1;
  }
  diffuse += vec3(1.0, 0.82, 0.66) * uFill;
  #ifdef ROOM_FIGURE
  // A figure beside a candle keeps its own colour: its light is held down and drawn towards white.
  diffuse = mix(vec3(dot(diffuse, vec3(0.3, 0.55, 0.15))), diffuse, 0.5);
  diffuse *= min(1.0, ROOM_FIGURE_MOST / max(max(diffuse.r, max(diffuse.g, diffuse.b)), 0.001));
  shine = min(shine, vec3(0.06));
  #endif
  float follow = 0.0;
  for (int i = 0; i < ROOM_SPOTS; i++) {
    float far = distance(P.xz, uSpot[i].xy);
    follow = max(follow, smoothstep(uSpot[i].z, uSpot[i].z * 0.35, far) * uSpot[i].w);
  }
  follow *= 1.0 - smoothstep(2.2, 3.2, P.y);
  diffuse += vec3(1.0, 0.84, 0.62) * follow * (0.75 + 0.25 * max(N.y, 0.0));
  if (uFlare.w > 0.0) {
    vec3 to = uFlare.xyz - P;
    float away = length(to);
    diffuse += vec3(1.0, 0.45, 0.12) * uFlare.w * (0.35 + 0.65 * max(dot(N, to / away), 0.0)) / (1.0 + away * away * 0.12);
  }
  float mirror = mix(0.05 + 0.5 * rim, 1.0, metal);
  vec3 body = albedo * diffuse * (1.0 - metal * 0.75) + mix(vec3(1.0), albedo * 1.3, metal) * shine * mirror;
  #ifdef ROOM_CLEAR
  int kind = int(finish.w + 0.5);
  if (kind == 3) {
    float r = length(vSheet - 0.5) * 2.0;
    body = vec3(0.0);
    diffuseColor.a = 0.55 * smoothstep(1.0, 0.15, r);
  } else if (kind == 2) {
    body = albedo * diffuse * 0.7 + seen * (0.12 + rim * 0.8 + glint * 2.5);
    diffuseColor.a = clamp(0.16 + rim * 0.55 + glint, 0.0, 1.0);
  } else if (kind == 1) {
    float wave = ripple(vAt.xz);
    float fresnel = 0.3 + 0.62 * pow(1.0 - facing, 2.2);
    body = albedo * light * (0.5 + 0.12 * wave) + seen * 0.05 * smoothstep(1.2, 1.9, wave);
    diffuseColor.a = 1.0 - metal * clamp(fresnel + 0.05 * wave, 0.0, 0.92);
  } else {
    // Joints and worn places mirror less.
    float fresnel = (0.2 + 0.7 * pow(1.0 - facing, 3.0)) * smoothstep(0.1, 0.45, height);
    diffuseColor.a = 1.0 - metal * fresnel;
    body = albedo * diffuse + shine * mix(0.05 + 0.5 * rim, 0.03, metal);
  }
  #else
  #ifdef ROOM_SHEET
  // Pile catches the light at its edges.
  if (abs(finish.x - ROOM_VELVET) < 0.5) body += albedo * light * pow(1.0 - facing, 2.0) * 1.6;
  body += albedo * finish.w / 40.0;
  #else
  body += albedo * finish.w;
  #endif
  #endif
  outgoingLight = body;
}
#include <opaque_fragment>
`;

type Kind = 'solid' | 'clear' | 'model' | 'figure';

export interface FollowSpot {
  x: number;
  z: number;
  radius: number;
  strength: number;
  // Drawn on the floor as well.
  pool?: boolean;
}
export const SPOTS = 12;

export interface RoomMaterials {
  layers: readonly Layer[];
  lite: boolean;
  solid: THREE.MeshBasicMaterial;
  clear: THREE.MeshBasicMaterial;
  figure: THREE.MeshBasicMaterial;
  model(map: THREE.Texture | null, cutout: boolean, tint: number, gloss: number, metal: number, glow: number): THREE.MeshBasicMaterial;
  light(input: RoomLightInput): void;
  ball(x: number, y: number, z: number, reach: number): void;
  // The share of the lamps that is on.
  dim(share: number): void;
  fill(amount: number): void;
  spots(list: readonly FollowSpot[]): void;
  flare(x: number, y: number, z: number, strength: number): void;
  update(seconds: number): void;
  dispose(): void;
}

// `stage` is the part of the room, along z, whose floor lies at `y`; elsewhere the floor is at 0.
export function createRoomMaterials(layers: readonly Layer[], stage: { z0: number; z1: number; y: number }, lite: boolean): RoomMaterials {
  const shared = {
    uLight: { value: null as THREE.Texture | null },
    uToward: { value: null as THREE.Texture | null },
    uFrom: { value: new THREE.Vector3() },
    uSize: { value: new THREE.Vector3(1, 1, 1) },
    uMost: { value: 1 },
    uStage: { value: new THREE.Vector3(stage.z0, stage.z1, stage.y) },
    uBall: { value: new THREE.Vector4() },
    uTime: { value: 0 },
    uSpot: { value: Array.from({ length: SPOTS }, () => new THREE.Vector4(0, 0, 1, 0)) },
    uFlare: { value: new THREE.Vector4() },
    uFill: { value: 0 },
    uSheet: { value: paintSheet(layers, lite) },
  };
  const made: THREE.Material[] = [];
  let most = 1;
  let share = 1;
  const make = (kind: Kind, parameters: THREE.MeshBasicMaterialParameters, finish: THREE.Vector4): THREE.MeshBasicMaterial => {
    const material = new THREE.MeshBasicMaterial({ fog: false, ...parameters });
    material.name = `room-${kind}`;
    const sheet = kind === 'solid' || kind === 'clear';
    material.defines = { ...(sheet ? { ROOM_SHEET: '' } : {}), ...(kind === 'clear' ? { ROOM_CLEAR: '' } : {}), ...(lite ? {} : { ROOM_BUMP: '' }), ROOM_VELVET: `${layers.indexOf('velvet')}.0`, ROOM_SPOTS: SPOTS, ...(kind === 'figure' ? { ROOM_FIGURE: '', ROOM_FIGURE_MOST: '0.7' } : {}) };
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, shared, { uFinish: { value: finish } });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${VERTEX_HEAD}`)
        .replace('#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )', '#if 1')
        .replace('#include <project_vertex>', VERTEX_END);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${FRAGMENT_HEAD}`).replace('#include <opaque_fragment>', FRAGMENT_END);
    };
    material.customProgramCacheKey = () => `room-${kind}`;
    made.push(material);
    return material;
  };
  const none = new THREE.Vector4();
  return {
    layers,
    lite,
    solid: make('solid', { vertexColors: true, side: THREE.DoubleSide }, none),
    clear: make('clear', { vertexColors: true, side: THREE.DoubleSide, transparent: true, forceSinglePass: true }, none),
    figure: make('figure', { vertexColors: true, side: THREE.DoubleSide }, new THREE.Vector4(0, 0.3, 0, 0.03)),
    model: (map, cutout, tint, gloss, metal, glow) => make('model', { map, color: tint, side: THREE.DoubleSide, ...(cutout ? { alphaTest: 0.4 } : {}) }, new THREE.Vector4(0, gloss, metal, glow)),
    light(input) {
      const baked = bakeRoomLight(input);
      const { colour, toward } = lightTextures(baked);
      shared.uLight.value?.dispose();
      shared.uToward.value?.dispose();
      shared.uLight.value = colour;
      shared.uToward.value = toward;
      const b = baked.bounds;
      shared.uFrom.value.set(b.x0, b.y0, b.z0);
      shared.uSize.value.set(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0);
      most = baked.most;
      shared.uMost.value = most * share;
    },
    ball: (x, y, z, reach) => void shared.uBall.value.set(x, y, z, reach),
    dim(to) {
      share = to;
      shared.uMost.value = most * share;
    },
    fill: (amount) => void (shared.uFill.value = amount),
    spots(list) {
      shared.uSpot.value.forEach((spot, i) => {
        const s = list[i];
        if (s) spot.set(s.x, s.z, s.radius, s.strength);
        else spot.w = 0;
      });
    },
    flare: (x, y, z, strength) => void shared.uFlare.value.set(x, y, z, strength),
    update: (seconds) => void (shared.uTime.value = (shared.uTime.value + seconds) % 3600),
    dispose() {
      for (const material of made) material.dispose();
      shared.uLight.value?.dispose();
      shared.uToward.value?.dispose();
      shared.uSheet.value.dispose();
    },
  };
}
