import { Vec3 } from 'cannon-es';
import { steeringLimit } from './vehicle.js';
import { stuntTypes } from './stunts.js';

// Speeds are in metres per second. Each pilot has a preferred line and
// a slightly different rhythm on top of the speed limit for the bend.
const profiles = [
  { lane: -3.9, pace: 39.8, rhythm: 0.42 },
  { lane:  0,   pace: 41.6, rhythm: 0.36 },
  { lane:  3.9, pace: 38.2, rhythm: 0.51 },
];

const clamp = (x, min, max) => Math.max(min, Math.min(max, x));

export function targetSpeed(slot, elapsed, gap, curvature, paceBonus = 0) {
  const profile = profiles[slot];
  const pace = profile.pace + paceBonus + 2 * Math.sin(elapsed * profile.rhythm + slot * 2);
  const adjustment = clamp(gap * 0.12, -13, 11);
  // A trailing driver also takes a little more speed into bends, still
  // subject to exactly the same steering and available grip.
  const corner = Math.sqrt((25 + clamp(gap * 0.085, 0, 7)) / Math.max(0.001, curvature));
  return clamp(Math.min(pace + adjustment, corner), 22, 49);
}

export function createPilot(track, slot) {
  const { sections, length, spacing } = track;
  const home = profiles[slot].lane;
  let lane = home;
  const waypoint = new Vec3();
  const target = new Vec3();
  const input = { forward: false, reverse: false, left: 0, right: 0 };

  function decide(self, racers) {
    const { drive, race, progress } = self;
    const { body, road, speed } = drive;
    const ahead = metres => sections[(road.index + Math.round(road.fraction + metres / spacing)) % sections.length];
    const look = clamp(9 + speed * 0.32, 9, 24);
    const goal = ahead(look);
    const far = ahead(look + 28);
    const bend = (road.rx * far.rz - road.rz * far.rx) / (look + 28);
    let pace = targetSpeed(slot, race.totalTime, racers[0].progress - progress, Math.abs(bend), track.paceBonus);

    // Leave room for a car alongside or ahead. Use physical distance around
    // the loop here, since a lapped car is still an obstacle.
    let line = home + 0.55 * Math.sin(road.distance / 38 + slot * 2) + clamp(bend * 45, -0.7, 0.7);
    for (const other of racers) {
      if (other === self || other.retired) continue;
      const traffic = other.drive.road;
      const gap = (traffic.distance - road.distance + length * 1.5) % length - length / 2;
      if (gap < -5 || gap > 24) continue;
      const difference = road.offset - traffic.offset;
      if (Math.abs(line - traffic.offset) < 3) {
        let side = Math.abs(difference) > 0.5 ? Math.sign(difference) : Math.sign(home) || 1;
        if (Math.abs(traffic.offset + side * 3.5) > track.halfWidth - 2) side *= -1;
        line = traffic.offset + side * 3.5;
      }
      if (gap > 0 && gap < 13 && Math.abs(difference) < 2.6) {
        pace = Math.min(pace, Math.max(6, other.drive.speed + (gap - 8) * 1.8));
      }
    }
    lane += clamp(line - lane, -0.19, 0.19);
    lane = clamp(lane, 2 - track.halfWidth, track.halfWidth - 2);

    // Pure pursuit on the same dense spline samples that form the gates.
    // Feed a normalized steering request into the player's steering filter.
    waypoint.set(goal.x + goal.rx * lane, body.position.y, goal.z + goal.rz * lane);
    body.pointToLocalFrame(waypoint, target);
    const curvature = 2 * target.x / Math.max(1, target.x ** 2 + target.z ** 2);
    const steer = target.z > 0 ? Math.sign(target.x) || 1 :
      Math.atan(drive.wheelbase * curvature) / steeringLimit(speed);
    input.left = clamp(-steer, 0, 1);
    input.right = clamp(steer, 0, 1);
    input.forward = speed < pace;
    input.reverse = speed > pace + 4;
    // Use the same ramp buffer, time limit and landing reward as the player.
    input.stunt = drive.jump.onRamp ? stuntTypes[(race.lap + slot) % stuntTypes.length] : undefined;
    input.boost = drive.nitro > 0 && racers[0].progress - progress > 15 &&
      speed > 18 && speed < pace - 2 && Math.abs(bend) < 0.006;
  }

  return { input, decide };
}
