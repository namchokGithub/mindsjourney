import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { BufferAttribute, BufferGeometry, Points, ShaderMaterial } from 'three';
import { useViewStore } from '@/view/store';

/** One star for this many square pixels, about 130 in a laptop window. */
const PIXELS_PER_STAR = 10_000;
const FADE_SECONDS = 0.6;

const VERTEX = `
attribute float light;
uniform float pixelRatio;
varying float vLight;
void main() {
  vLight = light;
  // The place in the window, behind everything else, so the globe covers the stars.
  gl_Position = vec4(position.xy, 0.99999, 1.0);
  gl_PointSize = (1.4 + 1.4 * light) * pixelRatio;
}`;

const FRAGMENT = `
uniform float opacity;
varying float vLight;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float alpha = (1.0 - smoothstep(0.4, 1.0, d)) * (0.2 + 0.5 * vLight) * opacity;
  gl_FragColor = vec4(0.72, 0.82, 1.0, alpha);
  #include <colorspace_fragment>
}`;

/** The same stars after every reload and resize. */
function createRandom() {
  let seed = 7;
  return () => (seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647;
}

function buildStars(count: number) {
  const random = createRandom();
  const positions = new Float32Array(count * 3);
  const light = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const [x, y] = [random() * 2 - 1, random() * 2 - 1];
    positions.set([x, y, 0], i * 3);
    // Most stars are faint, and a few are bright. A bright one next to the text looks like a dot.
    const isNearText = x < 0.2 && y < 0.65;
    light[i] = isNearText ? 0 : random() ** 5;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('light', new BufferAttribute(light, 1));
  return geometry;
}

/**
 * Faint stars behind the globe while there is no journey. They stand still, so that they do not
 * draw the eye away from the text, and fade out when a journey opens.
 */
export function Stars() {
  const isEmpty = useViewStore((state) => state.status === 'empty');
  const count = useThree(({ size }) => Math.ceil((size.width * size.height) / PIXELS_PER_STAR));
  const pixelRatio = useThree((state) => state.viewport.dpr);
  const invalidate = useThree((state) => state.invalidate);

  const points = useMemo(() => {
    const material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { pixelRatio: { value: 1 }, opacity: { value: 0 } },
      transparent: true,
      depthWrite: false,
    });
    const points = new Points(new BufferGeometry(), material);
    points.frustumCulled = false;
    // Before the glow around the globe.
    points.renderOrder = -1;
    points.visible = false;
    return points;
  }, []);
  useEffect(() => () => points.material.dispose(), [points]);

  useEffect(() => {
    const geometry = buildStars(count);
    points.geometry = geometry;
    invalidate();
    return () => geometry.dispose();
  }, [points, count, invalidate]);

  useFrame((_, delta) => {
    const { uniforms } = points.material;
    const goal = isEmpty ? 1 : 0;
    const step = Math.min(delta, 0.05) / FADE_SECONDS;
    const { value } = uniforms.opacity;
    uniforms.opacity.value =
      goal > value ? Math.min(goal, value + step) : Math.max(goal, value - step);
    uniforms.pixelRatio.value = pixelRatio;
    points.visible = uniforms.opacity.value > 0;
    if (uniforms.opacity.value !== goal) invalidate();
  });

  return <primitive object={points} />;
}
