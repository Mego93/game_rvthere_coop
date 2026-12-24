import type * as THREE from 'three';
import { groundTexture } from './groundTextures';

// The steep faces of the land: rock laid on from the side, so it does not smear, in bands from brick red to orange with rain runnels.
export function ribbed(material: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const before = material.onBeforeCompile;
  const rock = groundTexture('red-earth', 'diffuse');
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    if (rock) shader.uniforms.uRock = { value: rock };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRibAt;\nvarying vec3 vRibFace;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvRibAt = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;\nvRibFace = normalize( mat3( modelMatrix ) * objectNormal );');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
${rock ? '#define ROCK_TEXTURE\nuniform sampler2D uRock;' : ''}
varying vec3 vRibAt;
varying vec3 vRibFace;
// A hash without sin, which stays clean kilometres from the origin.
float ribHash( vec2 p ) {
  vec3 q = fract( vec3( p.xyx ) * 0.1031 );
  q += dot( q, q.yzx + 33.33 );
  return fract( ( q.x + q.y ) * q.z );
}
float ribNoise( vec2 p ) {
  vec2 i = floor( p );
  vec2 f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( ribHash( i ), ribHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( ribHash( i + vec2( 0.0, 1.0 ) ), ribHash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y );
}
// Seen from one side: u along the face, y up it.
float ribSide( float u, float y ) {
  float wander = ribNoise( vec2( u / 7.0, y / 9.0 ) ) * 2.0;
  float runnel = abs( ribNoise( vec2( u / 1.6 + wander, y / 16.0 ) ) - 0.5 ) * 2.0;
  float crumb = ribNoise( vec2( u / 0.5, y / 0.8 ) );
  float shade = 0.72 + 0.4 * smoothstep( 0.0, 0.5, runnel ) + 0.16 * ( crumb - 0.5 );
  #ifdef ROCK_TEXTURE
    shade *= 0.45 + 2.2 * texture2D( uRock, vec2( u, y ) / 7.0 ).r;
  #endif
  return shade;
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  float steep = 1.0 - smoothstep( 0.62, 0.93, vRibFace.y );
  if ( steep > 0.0 ) {
    vec2 facing = vRibFace.xz * vRibFace.xz;
    float onX = smoothstep( 0.2, 0.8, facing.x / max( facing.x + facing.y, 1e-4 ) );
    float shade = mix( ribSide( vRibAt.x, vRibAt.y ), ribSide( vRibAt.z, vRibAt.y ), onX );
    float warp = ribNoise( vRibAt.xz / 23.0 ) * 5.0 + ribNoise( vRibAt.xz / 6.0 ) * 1.2;
    float band = ribNoise( vec2( ( vRibAt.y + warp ) / 3.4, 0.5 ) ) * 0.65 + ribNoise( vec2( ( vRibAt.y + warp ) / 11.0, 4.5 ) ) * 0.35;
    vec3 earth = mix( vec3( 0.21, 0.052, 0.028 ), vec3( 0.44, 0.15, 0.062 ), smoothstep( 0.3, 0.72, band ) );
    // Scrub clinging to the gentler parts.
    float scrub = smoothstep( 0.62, 0.72, ribNoise( vRibAt.xz / 4.0 ) ) * smoothstep( 0.45, 0.7, ribNoise( vRibAt.xz / 17.0 + 9.0 ) ) * smoothstep( 0.45, 0.7, vRibFace.y );
    vec3 face = mix( earth * shade, vec3( 0.075, 0.095, 0.045 ) * ( 0.7 + ribNoise( vRibAt.xz / 0.7 ) ), scrub );
    diffuseColor.rgb = mix( diffuseColor.rgb, face, steep );
  }
}`);
  };
  material.customProgramCacheKey = () => (rock ? 'ribbed-rock' : 'ribbed');
  return material;
}
