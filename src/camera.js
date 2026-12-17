import { MathUtils, PerspectiveCamera, Vector3 } from 'three';

const followRate = 9;
const aimRate = 14;
const boostKick = 9; // degrees of vertical FOV
const up = new Vector3(0, 1, 0);

export function createChaseCamera(track) {
  const camera = new PerspectiveCamera(53, 1, 0.1, 1600);
  const forward = new Vector3();
  const velocity = new Vector3();
  const desiredPosition = new Vector3();
  const desiredTarget = new Vector3();
  const position = new Vector3();
  const target = new Vector3();
  const focus = new Vector3();
  let distance = 7.65;
  let height = 2.6;
  let lift = 0;
  let kick = 0;

  function setKick(degrees) {
    if (kick === degrees) return;
    kick = degrees;
    camera.fov = baseFov(camera.aspect) + kick;
    camera.updateProjectionMatrix();
  }

  function frameCar(body, slip) {
    // Match the interpolated GLB pose. Ignore roll and suspension pitch.
    forward.set(0, 0, -1).applyQuaternion(body.interpolatedQuaternion);
    // During a drift, bias the view toward the path of travel.
    forward.setY(0).normalize().applyAxisAngle(up, -0.82 * slip);
    const origin = body.interpolatedPosition;
    lift = Math.max(0, origin.y - 0.36);
    velocity.copy(body.velocity).setY(lift > 0.08 ? body.velocity.y * 0.65 : 0);
    // Rise with the car and pull back to show the landing. Keep the horizon
    // level while the car pitches up over the lip, then noses down.
    desiredPosition.copy(origin).addScaledVector(forward, -distance - 0.32 * lift);
    desiredPosition.y = height + Math.min(0.25, velocity.length() * 0.005) + lift * 1.14;
    desiredTarget.copy(origin).addScaledVector(forward, 1.6);
    desiredTarget.y = 1.58 + lift * 0.91;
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
    camera.position.y += Math.max(0, distance - 0.65 - gap);
    const clearance = MathUtils.smoothstep(gap, distance - 2.65, distance);
    focus.copy(origin).setY(0.55 + lift).lerp(target, clearance);
    camera.lookAt(focus);
  }

  function reset(body, chassis) {
    setKick(0);
    const extra = (chassis?.rear ?? 2.18) - 2.18;
    distance = 7.65 + extra;
    height = 2.6 + extra * 0.34;
    frameCar(body, 0);
    position.copy(desiredPosition);
    target.copy(desiredTarget);
    aim(body.interpolatedPosition);
  }

  function update(body, seconds, slip = 0, boosting = false) {
    frameCar(body, slip);
    // Exponential lerps have the same response time at different frame rates.
    // Carry the moving car's translation through each filter. A little lag
    // in the rear position lets the view pull back gently under acceleration.
    const follow = 1 - Math.exp(-followRate * seconds);
    const look = 1 - Math.exp(-aimRate * seconds);
    position.lerp(desiredPosition, follow).addScaledVector(velocity, seconds * (1 - follow) * 0.87);
    target.lerp(desiredTarget, look).addScaledVector(velocity, seconds * (1 - look));
    aim(body.interpolatedPosition);
    // A quick push into a wider view and a gentler return to normal.
    const goal = boosting ? boostKick : 0;
    const next = MathUtils.damp(kick, goal, boosting ? 17 : 7, seconds);
    setKick(Math.abs(goal - next) < 0.01 ? goal : next);
  }

  return {
    camera, reset, update,
    resize(width, height) { frameCamera(camera, width, height, kick); },
    get isSettling() {
      return kick > 0 || position.distanceToSquared(desiredPosition) > 1e-6 ||
        target.distanceToSquared(desiredTarget) > 1e-6;
    },
  };
}

function baseFov(aspect) {
  // Keep the rear corners on screen in portrait, including during impacts.
  const portraitFov = 2 * Math.atan(0.46 / aspect) * 180 / Math.PI;
  return Math.min(98, Math.max(53, portraitFov));
}

export function frameCamera(camera, width, height, kick = 0) {
  camera.aspect = width / height;
  camera.fov = baseFov(camera.aspect) + kick;
  camera.updateProjectionMatrix();
}
