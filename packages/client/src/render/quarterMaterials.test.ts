import { describe, expect, test } from 'vitest';
import { bakeQuarterLight } from './quarterLight';
import { SIGN_FADE, createQuarterMaterials } from './quarterMaterials';

const shaderOf = (kind: 'sign' | 'stone') => {
  const materials = createQuarterMaterials(true, true, bakeQuarterLight([]), null);
  const material = materials.get(kind);
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: '#include <common>\n#include <clipping_planes_fragment>\n#include <emissivemap_fragment>\n#include <opaque_fragment>' };
  material.onBeforeCompile(shader as never, undefined as never);
  materials.dispose();
  return shader.fragmentShader;
};

describe('a street sign close to the eye', () => {
  test('thins away within 3 m, so that it cannot fill the screen; walls do not', () => {
    expect(SIGN_FADE[1]).toBeGreaterThanOrEqual(3);
    expect(shaderOf('sign')).toContain(`smoothstep(${SIGN_FADE[0].toFixed(1)}, ${SIGN_FADE[1].toFixed(1)}, distance(vQuarterPos, cameraPosition))`);
    expect(shaderOf('sign')).toContain('discard');
    expect(shaderOf('stone')).not.toContain('discard');
  });
});
