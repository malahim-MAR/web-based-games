import { MathUtils, PerspectiveCamera, Vector3 } from 'three';

const followRate = 9;
const aimRate = 14;
const distance = 7.65;
const height = 2.6;

export function createChaseCamera(track) {
  const camera = new PerspectiveCamera(53, 1, 0.1, 1600);
  const forward = new Vector3();
  const velocity = new Vector3();
  const desiredPosition = new Vector3();
  const desiredTarget = new Vector3();
  const position = new Vector3();
  const target = new Vector3();
  const focus = new Vector3();

  function frameCar(body) {
    // Match the interpolated GLB pose. Ignore roll and suspension pitch.
    forward.set(0, 0, -1).applyQuaternion(body.interpolatedQuaternion);
    forward.setY(0).normalize();
    velocity.copy(body.velocity).setY(0);
    const origin = body.interpolatedPosition;
    desiredPosition.copy(origin).addScaledVector(forward, -distance);
    desiredPosition.y = height + Math.min(0.25, velocity.length() * 0.005);
    desiredTarget.copy(origin).addScaledVector(forward, 1.6);
    desiredTarget.y = 1.58;
  }

  function aim(origin) {
    // Keep the lens inside the rails, clear of the roadside signs. Constrain
    // only the rendered pose so contact doesn't reset either smoothing filter.
    camera.position.copy(position);
    const road = track.project(position);
    const overhang = Math.abs(road.offset) - (track.halfWidth - 0.75);
    if (overhang > 0) {
      const shift = overhang * Math.sign(road.offset);
      camera.position.x -= road.rx * shift;
      camera.position.z -= road.rz * shift;
    }
    // If a rail shortens the view, rise and bring the focus back toward
    // the roof so the rear bumper stays visible even when backing into it.
    const gap = Math.hypot(camera.position.x - origin.x, camera.position.z - origin.z);
    camera.position.y += Math.max(0, 7 - gap);
    const clearance = MathUtils.smoothstep(gap, 5, distance);
    focus.copy(origin).setY(0.55).lerp(target, clearance);
    camera.lookAt(focus);
  }

  function reset(body) {
    frameCar(body);
    position.copy(desiredPosition);
    target.copy(desiredTarget);
    aim(body.interpolatedPosition);
  }

  function update(body, seconds) {
    frameCar(body);
    // Exponential lerps have the same response time at different frame rates.
    // Carry the moving car's translation through each filter. A little lag
    // in the rear position lets the view pull back gently under acceleration.
    const follow = 1 - Math.exp(-followRate * seconds);
    const look = 1 - Math.exp(-aimRate * seconds);
    position.lerp(desiredPosition, follow).addScaledVector(velocity, seconds * (1 - follow) * 0.87);
    target.lerp(desiredTarget, look).addScaledVector(velocity, seconds * (1 - look));
    aim(body.interpolatedPosition);
  }

  return {
    camera, reset, update,
    get isSettling() {
      return position.distanceToSquared(desiredPosition) > 1e-6 ||
        target.distanceToSquared(desiredTarget) > 1e-6;
    },
  };
}

export function frameCamera(camera, width, height) {
  camera.aspect = width / height;
  // Keep the rear corners on screen in portrait, including during impacts.
  const portraitFov = 2 * Math.atan(0.46 / camera.aspect) * 180 / Math.PI;
  camera.fov = Math.min(98, Math.max(53, portraitFov));
  camera.updateProjectionMatrix();
}
