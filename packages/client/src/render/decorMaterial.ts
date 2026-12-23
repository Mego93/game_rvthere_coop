import * as THREE from 'three';
import { FADE_HALF_WIDTH } from './decorLook';

export interface DecorShading {
  tint: number | THREE.Color | null;
  // The furthest a plant's top moves, m; 0 stands still.
  sway: number;
  // Which side of the switch this is, when the model has a far version.
  fade: { side: 'near' | 'far'; distance: number } | null;
  time: { value: number };
}

export const needsPlace = (shading: DecorShading): boolean => shading.sway > 0 || shading.fade !== null;

// A copy of a loaded material, tinted and, per instance, swayed or dithered out; the original is left as it is.
export function decorMaterial(source: THREE.Material, shading: DecorShading): THREE.Material {
  const material = source.clone();
  material.userData = {};
  const colour = (material as THREE.MeshStandardMaterial).color;
  if (shading.tint !== null && colour) colour.multiply(new THREE.Color(shading.tint as THREE.ColorRepresentation));
  const { sway, fade, time } = shading;
  if (!needsPlace(shading)) return material;
  material.onBeforeCompile = (shader) => {
    const declare = ['attribute vec3 instancePlace;'];
    const project = ['vec4 mvPosition = vec4( transformed, 1.0 );', '#ifdef USE_INSTANCING', 'mvPosition = instanceMatrix * mvPosition;', '#endif'];
    if (sway > 0) {
      shader.uniforms.decorTime = time;
      declare.push('uniform float decorTime;');
      // Grows with the square of the height over the model's foot, so the foot stays put.
      project.push(
        'float decorHeight = clamp( ( mvPosition.y - instancePlace.y ) / 6.0, 0.0, 1.0 );',
        `mvPosition.xz += sin( decorTime * 1.7 + instancePlace.x * 0.7 + instancePlace.z * 0.5 ) * ${sway.toFixed(3)} * decorHeight * decorHeight * vec2( 1.0, 0.6 );`,
      );
    }
    project.push('mvPosition = modelViewMatrix * mvPosition;', 'gl_Position = projectionMatrix * mvPosition;');
    if (fade) {
      shader.uniforms.decorFade = { value: fade.distance };
      declare.push('uniform float decorFade;', 'varying float vDecorFade;');
      project.push(`vDecorFade = clamp( ( distance( cameraPosition.xz, instancePlace.xz ) - decorFade + ${FADE_HALF_WIDTH.toFixed(1)} ) / ${(2 * FADE_HALF_WIDTH).toFixed(1)}, 0.0, 1.0 );`);
      // The two versions keep complementary pixels of one screen pattern, so neither a hole nor a pop shows.
      const keep = fade.side === 'near' ? 'vDecorFade > decorDither' : 'vDecorFade <= decorDither';
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vDecorFade;')
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nfloat decorDither = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );\nif ( ${keep} ) discard;`);
    }
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${declare.join('\n')}`).replace('#include <project_vertex>', project.join('\n'));
  };
  material.customProgramCacheKey = () => `decor:${sway.toFixed(3)}:${fade?.side ?? ''}`;
  return material;
}
