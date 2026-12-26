import { type Camera, Color, type Scene, type WebGLRenderer, type WebGLRenderTarget } from 'three';

const clearColor = new Color();

/** Draws `scene` on an empty `target` and leaves the renderer as it was. */
export function renderOffscreen(
  gl: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  target: WebGLRenderTarget,
) {
  gl.getClearColor(clearColor);
  const clearAlpha = gl.getClearAlpha();
  gl.setClearColor(0x000000, 0);
  gl.setRenderTarget(target);
  gl.render(scene, camera);
  gl.setRenderTarget(null);
  gl.setClearColor(clearColor, clearAlpha);
}
