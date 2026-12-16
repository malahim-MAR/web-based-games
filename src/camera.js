import { PerspectiveCamera } from 'three';

// World coordinates are in metres. Y is up, and the initial view faces -Z.
export function createCamera() {
  const camera = new PerspectiveCamera(53, 1, 0.1, 1600);
  camera.rotation.set(-0.11, 0, 0, 'YXZ');
  return camera;
}

// Use the course heading for the circuit test, independent of chassis yaw.
export function positionTestCamera(camera, position, { rx, rz }) {
  camera.position.set(position.x - rz * 7.65, 2.6, position.z + rx * 7.65);
  camera.rotation.y = Math.atan2(-rz, rx);
}

export function frameCamera(camera, width, height) {
  camera.aspect = width / height;
  // Widen the vertical view on phones to preserve the skyline and sun.
  const portraitFov = 2 * Math.atan(0.41 / camera.aspect) * 180 / Math.PI;
  camera.fov = Math.min(85, Math.max(53, portraitFov));
  camera.updateProjectionMatrix();
}
