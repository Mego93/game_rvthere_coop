import type * as THREE from 'three';

// Vertical ribs and gullies down the steep faces of the land, as rain cuts red earth: the heightfield's cells are too coarse to shape them.
export function ribbed(material: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRibAt;\nvarying vec3 vRibFace;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvRibAt = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;\nvRibFace = normalize( mat3( modelMatrix ) * objectNormal );');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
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
float ribs( float u, float y ) {
  float wander = ribNoise( vec2( u / 9.0, y / 11.0 ) ) * 2.4;
  float wide = abs( ribNoise( vec2( u / 3.4 + wander, y / 40.0 ) ) - 0.5 ) * 2.0;
  float fine = abs( ribNoise( vec2( u / 1.3 + wander * 2.0, y / 14.0 ) ) - 0.5 ) * 2.0;
  return smoothstep( 0.0, 0.55, wide ) * 0.75 + fine * 0.25;
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  float steep = 1.0 - smoothstep( 0.55, 0.9, vRibFace.y );
  if ( steep > 0.0 ) {
    // Ribs run down both kinds of face, by z on one that looks along x and by x on one that looks along z.
    vec2 facing = vRibFace.xz * vRibFace.xz;
    float onX = facing.x / max( facing.x + facing.y, 1e-4 );
    float gully = mix( ribs( vRibAt.x, vRibAt.y ), ribs( vRibAt.z, vRibAt.y ), smoothstep( 0.25, 0.75, onX ) );
    float strata = ribNoise( vec2( ( vRibAt.x + vRibAt.z ) / 60.0, vRibAt.y / 2.6 ) );
    // The ground's own colour is laid from above and smears down a face: plain brick red takes its place.
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.23, 0.082, 0.052 ), steep * 0.85 );
    diffuseColor.rgb *= mix( 1.0, ( 0.55 + 0.7 * gully ) * ( 0.9 + 0.2 * strata ), steep );
  }
}`);
  };
  material.customProgramCacheKey = () => 'ribbed';
  return material;
}
