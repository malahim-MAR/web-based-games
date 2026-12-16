import { Body, Box, Plane, Quaternion, RaycastVehicle, Vec3, World } from 'cannon-es';
import { chassis, wheels } from './car-spec.js';

const step = 1 / 120;
const topSpeed = 50; // m/s
const reverseSpeed = 12;
const gravity = 9.81;
const stiffness = 62;
const restLength = 0.24;
// Cannon scales each spring force by the chassis mass. At rest the four
// springs each carry a quarter of the weight.
const loadedLength = restLength - gravity / (wheels.length * stiffness);
const up = new Vec3(0, 1, 0);
const nose = new Vec3(0, 0, -1);
const normalGrip = 8.5;

// Planar segment colliders keep rail impacts out of the suspension rays.
// At 120 Hz the car travels at most 42 cm per tick at its current top speed.
function separateFromRail(track, body, centre) {
  const { position, quaternion } = body;
  const side = Math.sign(centre.offset);
  const edge = side > 0 ? 'right' : 'left';
  const forward = quaternion.vmult(nose);
  const scale = 1 / (Math.hypot(forward.x, forward.z) || 1);
  const fx = forward.x * scale;
  const fz = forward.z * scale;
  let depth = 0;
  let hit;
  // Allow for the Diablo's mirrors and nose beyond the rigid body's box.
  for (const length of [chassis.front, -chassis.rear]) {
    for (const width of [-chassis.mirrorWidth / 2, chassis.mirrorWidth / 2]) {
      const corner = {
        x: position.x + fx * length - fz * width,
        z: position.z + fz * length + fx * width,
      };
      const contact = track.project(corner, edge, centre.index);
      if (side * contact.offset > depth) {
        depth = side * contact.offset;
        hit = contact;
      }
    }
  }
  if (!hit) return;

  const nx = side * hit.rx;
  const nz = side * hit.rz;
  position.x -= nx * (depth + 0.002);
  position.z -= nz * (depth + 0.002);
  body.aabbNeedsUpdate = true;
  return { nx, nz, fx, fz, hit };
}

function deflect(velocity, { nx, nz, fx, fz, hit }) {
  const impact = nx * velocity.x + nz * velocity.z;
  if (impact <= 0) return 0;

  // Scraping costs speed, but preserve a slide even on square hits.
  // Cap the rebound to avoid ping-ponging across lanes.
  const gear = Math.sign(fx * velocity.x + fz * velocity.z) || 1;
  const along = velocity.x * hit.rz - velocity.z * hit.rx;
  const slide = (Math.sign(along) || gear) * Math.max(Math.abs(along) - impact * 0.35, impact * 0.25);
  const bounce = Math.min(impact * 0.12, Math.abs(slide) * 0.15);
  velocity.x = slide * hit.rz - bounce * nx;
  velocity.z = -slide * hit.rx - bounce * nz;
  const cross = fz * velocity.x - fx * velocity.z;
  const dot = fx * velocity.x + fz * velocity.z;
  return Math.atan2(gear * cross, gear * dot);
}

export function createTestDrive(track) {
  const world = new World({ gravity: new Vec3(0, -gravity, 0) });
  const floor = new Body({ mass: 0, shape: new Plane() });
  floor.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  floor.updateAABB(); // Recompute the static plane's ray bounds after rotating it.
  world.addBody(floor);

  const { mass, rideHeight, width, height, length } = chassis;
  const body = new Body({
    mass,
    position: new Vec3(0, rideHeight, 0),
    angularDamping: 0.35,
    linearDamping: 0,
  });
  // Only the suspension normally touches the ground. The raised hull is a
  // collision proxy, with the centre of mass kept low for cornering.
  body.addShape(new Box(new Vec3(width / 2, height / 2, length / 2)), new Vec3(0, 0.065, -0.09));
  const vehicle = new RaycastVehicle({
    chassisBody: body, indexRightAxis: 0, indexUpAxis: 1, indexForwardAxis: 2,
  });
  for (const { x, z, radius } of wheels) {
    vehicle.addWheel({
      chassisConnectionPointLocal: new Vec3(x, radius + loadedLength - rideHeight, z),
      directionLocal: new Vec3(0, -1, 0),
      axleLocal: new Vec3(-1, 0, 0),
      isFrontWheel: z < 0,
      radius,
      suspensionRestLength: restLength,
      suspensionStiffness: stiffness,
      maxSuspensionTravel: 0.14,
      maxSuspensionForce: 18000,
      dampingCompression: 5.5,
      dampingRelaxation: 7,
      rollInfluence: 0.26,
      frictionSlip: normalGrip,
    });
  }
  vehicle.addToWorld(world);

  const local = new Vec3();
  const wheelPoses = wheels.map(() => ({}));
  let steering = 0;
  let shiftDelay = 0;
  let braking = false;
  let accumulator = 0;
  let deflection = 0;
  const correction = new Quaternion();

  function forwardSpeed() {
    body.vectorToLocalFrame(body.velocity, local);
    return -local.z;
  }

  function resolveGuardrails() {
    const centre = track.project(body.position);
    const nearRail = Math.abs(centre.offset) >= track.halfWidth - 3;
    if (nearRail) {
      const contact = separateFromRail(track, body, centre);
      if (contact) deflection = deflect(body.velocity, contact) || deflection;
    }
    if (!deflection) return;
    const turn = Math.max(-7 * step, Math.min(7 * step, deflection));
    correction.setFromAxisAngle(up, turn);
    correction.mult(body.quaternion, body.quaternion);
    body.angularVelocity.y *= 0.5;
    body.updateInertiaWorld(true);
    body.aabbNeedsUpdate = true;
    deflection -= turn;
    // Pivoting the nose clear can swing the opposite corner into a rail.
    if (nearRail) separateFromRail(track, body, centre);
  }

  function drive(input) {
    const speed = forwardSpeed();
    const magnitude = Math.abs(speed);
    const pedal = Number(input.forward) - Number(input.reverse);
    const turn = Number(input.left) - Number(input.right);

    // Holding the opposite pedal brakes first, then engages the other gear.
    braking = (input.forward && input.reverse) || pedal * speed < -0.03;
    let throttle = 0;
    let deceleration = 0;
    if (braking) {
      deceleration = 24;
      shiftDelay = 0.15;
    } else if (!pedal || shiftDelay > 0) {
      deceleration = 3 + 0.002 * speed * speed;
      shiftDelay = pedal ? Math.max(0, shiftDelay - step) : 0;
    } else {
      const limit = pedal > 0 ? topSpeed : reverseSpeed;
      const power = pedal > 0 ? 12 : 8;
      throttle = pedal * power * (1 - (speed / limit) ** 2);
    }

    // Steer only the front tires. Lateral tire impulses turn the body,
    // including when backing up.
    steering += (turn - steering) * (1 - Math.exp(-(turn ? 10 : 16) * step));
    const angle = steering * 0.48 / (1 + 0.012 * magnitude + 0.0048 * speed * speed);
    // Cannon expects engine force in newtons but brake as impulse per step.
    const force = mass * throttle / wheels.length;
    const brake = mass * Math.min(magnitude, deceleration * step) / wheels.length;
    for (let i = 0; i < wheels.length; i++) {
      const wheel = vehicle.wheelInfos[i];
      // Briefly ease side grip while the nose swings free of a rail.
      wheel.frictionSlip = deflection ? 0.55 : normalGrip;
      const pose = wheelPoses[i];
      pose.previousLength = wheel.suspensionLength;
      pose.previousSteer = wheel.steering;
      pose.previousRoll = wheel.rotation;
      vehicle.setSteeringValue(wheel.isFrontWheel ? angle : 0, i);
      vehicle.applyEngineForce(force, i);
      vehicle.setBrake(brake, i);
    }
    world.step(step);
    if (track) resolveGuardrails();
    // Cannon locks visual rotation under any brake impulse, even coasting.
    // Let the tires keep rolling with the contact patch until stopped.
    for (const wheel of vehicle.wheelInfos) {
      if (wheel.brake && wheel.isInContact) {
        wheel.deltaRotation = speed * step / wheel.radius;
        wheel.rotation += wheel.deltaRotation;
      }
    }
  }

  function advance(seconds, input, onStep) {
    // Limit catch-up work after a dropped frame or a tab switch.
    accumulator += Math.min(seconds, 0.1);
    // Round off tiny remainders so a 144 Hz display doesn't lose a tick
    // when the accumulated time lands just below the step boundary.
    while (accumulator >= step - 1e-10) {
      drive(input);
      onStep?.(body.previousPosition, body.position, step);
      accumulator = Math.max(0, accumulator - step);
    }
    const blend = accumulator / step;
    body.previousPosition.lerp(body.position, blend, body.interpolatedPosition);
    body.previousQuaternion.slerp(body.quaternion, blend, body.interpolatedQuaternion);
    for (let i = 0; i < wheels.length; i++) {
      const wheel = vehicle.wheelInfos[i];
      const pose = wheelPoses[i];
      pose.length = pose.previousLength + (wheel.suspensionLength - pose.previousLength) * blend;
      pose.steer = pose.previousSteer + (wheel.steering - pose.previousSteer) * blend;
      pose.roll = pose.previousRoll + (wheel.rotation - pose.previousRoll) * blend;
    }
  }

  function reset(gate) {
    accumulator = steering = shiftDelay = deflection = 0;
    braking = false;
    body.position.copy(body.initPosition);
    body.quaternion.copy(body.initQuaternion);
    if (gate) {
      body.position.set(gate.x, rideHeight, gate.z);
      body.quaternion.setFromEuler(0, Math.atan2(-gate.rz, gate.rx), 0);
    }
    body.previousPosition.copy(body.position);
    body.previousQuaternion.copy(body.quaternion);
    body.interpolatedPosition.copy(body.position);
    body.interpolatedQuaternion.copy(body.quaternion);
    body.velocity.setZero();
    body.angularVelocity.setZero();
    body.force.setZero();
    body.torque.setZero();
    body.aabbNeedsUpdate = true;
    body.updateInertiaWorld(true);
    vehicle.numWheelsOnGround = 0;
    vehicle.currentVehicleSpeedKmHour = 0;
    vehicle.sliding = false;
    for (let i = 0; i < wheels.length; i++) {
      const wheel = vehicle.wheelInfos[i];
      wheel.frictionSlip = normalGrip;
      wheel.steering = wheel.rotation = wheel.deltaRotation = 0;
      wheel.engineForce = wheel.brake = 0;
      wheel.forwardImpulse = wheel.sideImpulse = 0;
      wheel.sliding = false;
      vehicle.castRay(wheel);
      if (wheel.isInContact) vehicle.numWheelsOnGround++;
      Object.assign(wheelPoses[i], {
        previousLength: wheel.suspensionLength, length: wheel.suspensionLength,
        previousSteer: 0, steer: 0, previousRoll: 0, roll: 0,
      });
    }
    vehicle.updateSuspension(step);
  }

  reset();
  return {
    body, vehicle, wheelPoses, advance, reset,
    get isMoving() {
      return body.velocity.lengthSquared() > 1e-6 || body.angularVelocity.lengthSquared() > 1e-6 ||
        Math.abs(steering) > 0.001 || vehicle.numWheelsOnGround < 4 ||
        shiftDelay > 0 || deflection !== 0 || braking;
    },
    get speed() { return forwardSpeed(); },
    get braking() { return braking; },
  };
}
