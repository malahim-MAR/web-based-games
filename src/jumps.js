import { Body, Box, Vec3 } from 'cannon-es';

// Distances are measured along the centre line, offsets to the driver's right.
// Leave the checkpoint recovery slots clear of every incline.
const placements = {
  'palm-bay': {
    ramps: [[34, 0], [504, -3.4], [900, 3.4], [1446, -3.4]],
    pickups: [[172, 3.5], [318, -3], [643, 0], [767, 3.5], [1076, -3.5], [1235, 3], [1595, 0]],
  },
  'red-mesa': {
    ramps: [[54, 0], [544, -3.4], [820, 3.4], [1422, -3.4], [1650, 3.4]],
    pickups: [[215, -3.5], [365, 0], [670, 3.5], [973, -3], [1149, 3.5], [1270, 0], [1556, -3], [1860, 0], [2040, -3], [2170, 3.5]],
  },
  'frost-ridge': {
    ramps: [[26, 0], [432, -3.4], [732, 3.4], [1152, 3.4]],
    pickups: [[141, 3], [307, 0], [552, 3.5], [653, -3], [902, -3.5], [1010, 0], [1320, 3], [1466, -3]],
  },
};

export const pickupCharge = 0.35;

export function addJumps(track) {
  const layout = placements[track.id];
  const at = (distance, offset) => {
    const { x, z, rx, rz } = track.sections[Math.round(distance / track.spacing)];
    return { x: x + rx * offset, z: z + rz * offset, rx, rz };
  };
  const length = 16;
  const height = 2.1;
  track.pickups = layout.pickups.map(([d, side]) => ({ ...at(d, side), y: 1.1 }));
  track.ramps = layout.ramps.map(([d, side]) => {
    const middle = at(d + length / 2, side);
    const { x, z, rx, rz } = middle;
    const ramp = { x: x - rz * length / 2, z: z + rx * length / 2, rx, rz, length, height, width: 5.6 };
    // A ground pickup guides the approach and a second one rewards the jump.
    track.pickups.push({ ...at(d - 10, side), y: 1.1 });
    track.pickups.push({ x: x + rz * 24, z: z - rx * 24, rx, rz, y: 4.3 });
    return ramp;
  });
  return track;
}

// Each car already has a dedicated raycast world. Enable the incline only on
// approach, so passing beside the ramp can't snag a single wheel on its lip.
export function createJumpController(world, body, ramps, rideHeight) {
  // Only the wheel rays should meet the ramp. A low bumper contacting its
  // leading edge directly would bring the car to an abrupt stop.
  const surface = new Body({ mass: 0, collisionFilterGroup: 2 });
  body.collisionFilterMask &= ~2;
  let current;
  let approaching = false;
  let flying = false;
  let airTime = 0;
  let landing = 0;
  const forward = new Vec3(0, 0, -1);
  const facing = new Vec3();

  function removeRamp() {
    if (current) world.removeBody(surface);
    current = undefined;
  }

  function beforeStep() {
    approaching = false;
    if (flying || current) return;
    const { position: p, velocity: v } = body;
    for (const ramp of ramps) {
      const { x, z, rx, rz, length, height } = ramp;
      const along = (p.x - x) * rz - (p.z - z) * rx;
      if (along < -36 || along > 0 || v.x * rz - v.z * rx <= 0) continue;
      const across = Math.abs((p.x - x) * rx + (p.z - z) * rz);
      if (across <= ramp.width / 2 + 1.5) approaching = true;
      if (along < -3 || across > ramp.width / 2) continue;
      current = ramp;
      if (!surface.shapes.length) {
        // Extra width supports both axles while straddling a painted edge.
        surface.addShape(new Box(new Vec3(ramp.width / 2 + 2, 0.12, Math.hypot(length, height) / 2)),
          new Vec3(0, -0.12, 0));
      }
      surface.position.set(x + rz * length / 2, height / 2, z - rx * length / 2);
      surface.quaternion.setFromEuler(Math.atan2(height, length), Math.atan2(-rz, rx), 0, 'YXZ');
      surface.updateAABB();
      world.addBody(surface);
      return;
    }
  }

  function afterStep(dt, turn) {
    const { position: p, velocity: v } = body;
    if (current) {
      const { x, z, rx, rz, width, length, height } = current;
      const along = (p.x - x) * rz - (p.z - z) * rx;
      const across = Math.abs((p.x - x) * rx + (p.z - z) * rz);
      // At boost speed the nose can travel past a suspension ray's entire
      // range before its spring reacts. Enforce the deck as a compression stop.
      const support = rideHeight + Math.min(1, along / length) * height - 0.045;
      if (along > 0 && p.y < support) {
        p.y = support;
        v.y = Math.max(v.y, (v.x * rz - v.z * rx) * height / length);
        body.aabbNeedsUpdate = true;
      }
      if (along < -3 || across > width / 2 + 0.3) {
        removeRamp();
        if (p.y < rideHeight + 0.1) return;
        v.y = Math.min(v.y, 1);
      } else if (along >= length) {
        removeRamp();
        // A limited upward impulse at the lip keeps the landing within the
        // next straight, including at full boost. Cannon handles gravity.
        v.y = Math.min(6.4, (v.x * rz - v.z * rx) * 0.16);
      } else return;
      flying = true;
      airTime = 0;
    }
    if (!flying) return;
    airTime += dt;
    const clearance = p.y - rideHeight;
    // Level the chassis before the four springs take the landing load.
    body.quaternion.vmult(forward, facing);
    // A small amount of air steering lets the driver correct a landing
    // without adding thrust or changing the length of the ballistic arc.
    const correction = turn * dt * 0.24;
    const vx = v.x;
    v.x = vx * Math.cos(correction) + v.z * Math.sin(correction);
    v.z = v.z * Math.cos(correction) - vx * Math.sin(correction);
    const yaw = Math.atan2(-facing.x, -facing.z) + correction;
    const pitch = Math.max(-0.13, Math.min(0.16, v.y / 34)) * Math.min(1, Math.max(0, clearance));
    body.quaternion.setFromEuler(pitch, yaw, 0, 'YXZ');
    body.angularVelocity.setZero();
    body.updateInertiaWorld(true);
    body.aabbNeedsUpdate = true;
    if (v.y <= 0 && clearance < 0.085) {
      v.y = Math.max(-1.4, v.y);
      if (clearance < 0.035) {
        flying = false;
        landing = airTime;
        airTime = 0;
      }
    }
  }

  return {
    beforeStep, afterStep,
    beginFrame() { landing = 0; },
    reset() {
      removeRamp();
      approaching = false;
      flying = false;
      airTime = landing = 0;
    },
    get onRamp() { return Boolean(current); },
    get approaching() { return approaching || Boolean(current); },
    clearanceAt(seconds) {
      return body.position.y - rideHeight + body.velocity.y * seconds +
        0.5 * world.gravity.y * seconds * seconds;
    },
    get timeLeft() {
      if (!flying) return 0;
      // Positive root of the vertical trajectory to wheel contact.
      const g = -world.gravity.y;
      const vy = body.velocity.y;
      const height = Math.max(0, body.position.y - rideHeight - 0.085);
      return (vy + Math.sqrt(vy * vy + 2 * g * height)) / g;
    },
    get airTime() { return airTime; },
    get landing() { return landing; },
  };
}
