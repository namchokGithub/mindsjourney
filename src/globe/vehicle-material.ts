import { Mesh, PlaneGeometry, ShaderMaterial } from 'three';

/** In front of the ground, which would cut through a leaning model. Its own faces keep their order. */
const IN_FRONT = 'gl_Position.z = mix(-gl_Position.w, gl_Position.z, 0.1);';

const MODEL_VERTEX = `
attribute vec3 tint;
attribute vec3 finish;
varying vec3 vTint;
varying vec3 vFinish;
varying vec3 vNormal;
varying float vUp;
void main() {
  vTint = tint;
  vFinish = finish;
  vNormal = normalMatrix * normal;
  vUp = normal.y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  ${IN_FRONT}
}`;

/**
 * Three lights that stay with the window, so a turn of the model shows on its faces: a warm key light
 * from the upper left, a cool fill light from the right, and a thin rim light from behind. The scene
 * has no lights of its own, and this needs one pass without textures.
 */
const MODEL_FRAGMENT = `
varying vec3 vTint;
varying vec3 vFinish;
varying vec3 vNormal;
varying float vUp;
const vec3 KEY = vec3(-0.463, 0.720, 0.517);
const vec3 KEY_HALF = vec3(-0.266, 0.413, 0.871);
const vec3 FILL = vec3(0.788, 0.113, 0.605);
void main() {
  vec3 normal = normalize(vNormal);
  vec3 light = mix(vec3(0.17, 0.18, 0.26), vec3(0.42, 0.44, 0.50), vUp * 0.5 + 0.5);
  light += vec3(0.74, 0.70, 0.63) * max(dot(normal, KEY), 0.0);
  light += vec3(0.10, 0.13, 0.18) * max(dot(normal, FILL), 0.0);
  vec3 color = vTint * light;
  color += vec3(1.0, 0.97, 0.92) * vFinish.x * pow(max(dot(normal, KEY_HALF), 0.0), vFinish.y);
  float edge = pow(1.0 - max(normal.z, 0.0), 3.0);
  color += vec3(0.55, 0.68, 0.90) * edge * (0.12 + 0.20 * max(normal.y, 0.0));
  color = mix(color, vTint, vFinish.z);
  gl_FragColor = vec4(min(color, 1.0), 1.0);
  #include <colorspace_fragment>
}`;

const SHADOW_VERTEX = `
varying vec2 vAt;
void main() {
  vAt = position.xz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  ${IN_FRONT}
}`;

/** Dark under the model, and soft over the last part of its reach. */
const SHADOW_FRAGMENT = `
varying vec2 vAt;
void main() {
  vec2 outside = max(abs(vAt) - 0.45, 0.0) / 0.55;
  float alpha = 0.5 * (1.0 - smoothstep(0.0, 1.0, length(outside)));
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(0.004, 0.006, 0.014, alpha);
  #include <colorspace_fragment>
}`;

/** All models share it, because the vertices hold the colors. */
export function makeVehicleMaterial(): ShaderMaterial {
  const material = new ShaderMaterial({
    vertexShader: MODEL_VERTEX,
    fragmentShader: MODEL_FRAGMENT,
  });
  // Transparent objects draw last, and the routes are transparent.
  material.transparent = true;
  return material;
}

/** How far the shadow goes beyond the footprint. */
const SHADOW_REACH = 0.16;

/** A soft shadow on the ground. */
export function makeVehicleShadow() {
  const material = new ShaderMaterial({
    vertexShader: SHADOW_VERTEX,
    fragmentShader: SHADOW_FRAGMENT,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const mesh = new Mesh(new PlaneGeometry(2, 2).rotateX(-Math.PI / 2), material);
  mesh.frustumCulled = false;
  const fit = ([halfWidth, halfLength]: [number, number]) =>
    mesh.scale.set(halfWidth + SHADOW_REACH, 1, halfLength + SHADOW_REACH);
  return { mesh, fit };
}
