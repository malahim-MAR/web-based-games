import { PerspectiveCamera } from 'three';

// World coordinates are in metres. Y is up, and the initial view faces -Z.
export function createCamera() {
  const camera = new PerspectiveCamera(53, 1, 0.1, 1600);
  camera.position.set(0, 2.3, 6);
  camera.lookAt(0, 3.45, -20);
  return camera;
}

export function frameCamera(camera, width, height) {
  camera.aspect = width / height;
  // Widen the vertical view on phones to preserve the skyline and sun.
  const portraitFov = 2 * Math.atan(0.41 / camera.aspect) * 180 / Math.PI;
  camera.fov = Math.min(85, Math.max(53, portraitFov));
  camera.updateProjectionMatrix();
}
