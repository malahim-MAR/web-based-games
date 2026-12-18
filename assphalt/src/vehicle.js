import { Body, Box, Plane, Quaternion, RaycastVehicle, Vec3, World } from 'cannon-es';
import { cars } from './car-spec.js';
import { createJumpController } from './jumps.js';
import { createStunts } from './stunts.js';

const step = 1 / 120;
const topSpeed = 50; // m/s
const boostSpeed = 68;
const tankDuration = 2.5; // seconds of boost at full charge
const driftThreshold = 0.04; // radians of tire slip
const reverseSpeed = 12;
const gravity = 9.81;
const stiffness = 62;
const restLength = 0.24;
// Cannon scales each spring force by the chassis mass. At rest the four
// springs each carry a quarter of the weight.
const loadedLength = restLength - gravity / (4 * stiffness);
const up = new Vec3(0, 1, 0);
const nose = new Vec3(0, 0, -1);
const normalGrip = 8.5;

export function steeringLimit(speed) {
  return 0.48 / (1 + 0.012 * Math.abs(speed) + 0.0048 * speed * speed);
}

// All drivers share one clock in a race. Run contact tests after each tick,
// even if one render frame spans several suspension updates.
export function createStepper(tick) {
  let accumulator = 0;
  return {
    reset() { accumulator = 0; },
    advance(seconds, ...args) {
      accumulator += Math.min(seconds, 0.1);
      while (accumulator >= step - 1e-10) {
        accumulator = Math.max(0, accumulator - step);
        if (tick(step, ...args) === false) {
          accumulator = 0;
          return 1;
        }
      }
      return accumulator / step;
    },
  };
}

// Planar segment colliders keep rail impacts out of the suspension rays.
// Even under nitro the car travels less than 60 cm per physics tick.
function separateFromRail(track, body, centre, chassis) {
  const { position, quaternion } = body;
  const side = Math.sign(centre.offset);
  const edge = side > 0 ? 'right' : 'left';
  const forward = quaternion.vmult(nose);
  const scale = 1 / (Math.hypot(forward.x, forward.z) || 1);
  const fx = forward.x * scale;
  const fz = forward.z * scale;
  let depth = 0;
  let hit;
  // Allow for the mirrors and bumpers beyond the rigid body's box.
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

export function createTestDrive(track, { chassis, wheels } = cars.diablo) {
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
  body.addShape(new Box(new Vec3(width / 2, height / 2, length / 2)),
    new Vec3(0, 0.065, (chassis.rear - chassis.front) / 2));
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
  const jump = createJumpController(world, body, track?.ramps ?? [], rideHeight);

  const local = new Vec3();
  const wheelPoses = wheels.map(() => ({}));
  let steering = 0;
  let shiftDelay = 0;
  let braking = false;
  let road;
  let deflection = 0;
  let impactSpeed = 0;
  let contactSlip = 0;
  let slip = 0;
  let nitro = 0;
  const stunts = createStunts(jump, addNitro, chassis);
  let boosting = false;
  let needsRelease = false;
  const wheelbase = wheels[2].z - wheels[0].z;
  const correction = new Quaternion();

  function forwardSpeed() {
    body.vectorToLocalFrame(body.velocity, local);
    return -local.z;
  }

  function resolveGuardrails(pushed = false) {
    const centre = track.project(body.position, undefined, road?.index);
    road = centre;
    const nearRail = Math.abs(centre.offset) >= track.halfWidth - 3.3;
    if (nearRail) {
      const contact = separateFromRail(track, body, centre, chassis);
      if (contact) {
        road = track.project(body.position, undefined, centre.index);
        const { nx, nz } = contact;
        impactSpeed = Math.max(impactSpeed, nx * body.velocity.x + nz * body.velocity.z);
        deflection = deflect(body.velocity, contact) || deflection;
      }
    }
    if (!deflection || pushed) return;
    const turn = Math.max(-7 * step, Math.min(7 * step, deflection));
    correction.setFromAxisAngle(up, turn);
    correction.mult(body.quaternion, body.quaternion);
    body.angularVelocity.y *= 0.5;
    body.updateInertiaWorld(true);
    body.aabbNeedsUpdate = true;
    deflection -= turn;
    // Pivoting the nose clear can swing the opposite corner into a rail.
    if (nearRail && separateFromRail(track, body, centre, chassis)) {
      road = track.project(body.position, undefined, centre.index);
    }
  }

  function addNitro(amount) {
    const added = Math.min(1 - nitro, amount);
    nitro += added;
    return added;
  }

  function spendNitro(input, speed, grounded) {
    // Latch an empty tank until key-up, so drifting can't alternate charge
    // and boost every other tick while Shift is held.
    if (!input.boost) needsRelease = false;
    else if (nitro === 0) needsRelease = true;
    const canBoost = input.boost && !needsRelease && grounded && !input.reverse && !input.brake &&
      speed >= -0.03 && shiftDelay === 0;
    const burn = canBoost ? Math.min(nitro, step / tankDuration) : 0;
    nitro -= burn;
    if (nitro < 1e-10) nitro = 0;
    boosting = burn > 0 && nitro > 0;
    return burn;
  }

  function drive(input) {
    const speed = forwardSpeed();
    const magnitude = Math.abs(speed);
    const pedal = Number(input.forward) - Number(input.reverse);
    const turn = Number(input.left) - Number(input.right);
    const grounded = vehicle.numWheelsOnGround >= 3 && !jump.airTime;
    const burn = spendNitro(input, speed, grounded);
    const turning = turn && grounded && speed > 0 && !input.reverse && !deflection;
    const hardTurn = input.brake && turning;

    // Holding the opposite pedal brakes first, then engages the other gear.
    braking = Boolean(input.brake || (input.forward && input.reverse) || pedal * speed < -0.03);
    let throttle = 0;
    let deceleration = 0;
    if (input.brake) {
      // Space never selects reverse. Keep some momentum when sliding under
      // throttle, then apply full braking as soon as the driver straightens.
      deceleration = hardTurn && speed > 9 ? (input.forward ? 8 : 16) : 30;
      shiftDelay = 0;
    } else if (braking) {
      deceleration = 24;
      shiftDelay = 0.15;
    } else if (burn > 0) {
      // Drive all four wheels through Cannon. Scale the last partial tick
      // so even a short drift earns exactly its share of the burst.
      const fraction = burn * tankDuration / step;
      throttle = 37 * (1 - (speed / boostSpeed) ** 2) * fraction;
    } else if (!pedal || shiftDelay > 0) {
      deceleration = 3 + 0.002 * speed * speed;
      shiftDelay = pedal ? Math.max(0, shiftDelay - step) : 0;
    } else {
      const limit = pedal > 0 ? topSpeed : reverseSpeed;
      const power = pedal > 0 ? 12 : 8;
      throttle = pedal * power * (1 - (speed / limit) ** 2);
    }

    // Apply a controlled tire slip angle to the contact patches. The steering
    // difference turns the chassis, while the common angle lets its tail
    // rotate outward. Increase available slip with speed and unwind on release.
    steering += (turn - steering) * (1 - Math.exp(-(hardTurn ? 18 : turn ? 10 : 16) * step));
    const sliding = turning && (input.brake || input.drift) && speed > 9;
    const goal = sliding ? steering * Math.min(0.285, (speed - 9) * 0.012) : 0;
    const change = (goal - slip) * (1 - Math.exp(-(sliding ? 6 : 8) * step));
    slip += change;
    if (!sliding && Math.abs(slip) < 0.001) slip = 0;
    const amount = Math.min(1, Math.abs(slip) / 0.25);
    if (sliding && Math.abs(slip) > driftThreshold && !burn) {
      nitro = Math.min(1, nitro + step * (0.2 + 0.14 * amount));
    }
    // Fade extra steering lock near boost speed to avoid saturating the
    // outside tires. The faster steering response still applies immediately.
    const extraLock = hardTurn ? 0.27 * Math.max(0, Math.min(1, (60 - speed) / 18)) : 0;
    const angle = steering * steeringLimit(speed) * (1 + extraLock);
    const countersteer = change / step * wheelbase / Math.max(12, speed);
    const frontAngle = angle * (1 + 0.21 * amount) + countersteer - slip;
    // Under heavy trail braking the turned tires need lateral grip. Apply
    // excess drag through the centre of mass to keep the tail under control.
    if (input.brake && grounded && (turn || slip) && deceleration > 6) {
      const horizontal = Math.hypot(body.velocity.x, body.velocity.z);
      const factor = Math.max(0, 1 - (deceleration - 6) * step / Math.max(horizontal, 0.01));
      body.velocity.x *= factor;
      body.velocity.z *= factor;
      deceleration = 6;
    }
    // Cannon expects engine force in newtons but brake as impulse per step.
    const force = mass * throttle / wheels.length;
    const brake = mass * Math.min(magnitude, deceleration * step) / wheels.length;
    for (let i = 0; i < wheels.length; i++) {
      const wheel = vehicle.wheelInfos[i];
      // Briefly ease side grip while the nose swings free of a rail.
      wheel.rollInfluence = 0.26 - 0.17 * Math.min(1, Math.abs(slip) / 0.03);
      wheel.frictionSlip = deflection || contactSlip > 0 ? 0.55 : normalGrip - amount * 1.4;
      const pose = wheelPoses[i];
      pose.previousLength = wheel.suspensionLength;
      pose.previousSteer = wheel.isFrontWheel ? wheel.steering : 0;
      pose.previousRoll = wheel.rotation;
      vehicle.setSteeringValue(wheel.isFrontWheel ? frontAngle : -slip, i);
      vehicle.applyEngineForce(force, i);
      vehicle.setBrake(brake, i);
    }
    jump.beforeStep();
    world.step(step);
    jump.afterStep(step, turn);
    stunts.tick(step, input, turn);
    contactSlip = Math.max(0, contactSlip - step);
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

  const solo = createStepper((dt, input, onStep) => {
    drive(input);
    onStep?.(body.previousPosition, body.position, dt);
  });

  function beginFrame() {
    impactSpeed = 0;
    jump.beginFrame();
    stunts.beginFrame();
  }

  function advance(seconds, input, onStep) {
    beginFrame();
    interpolate(solo.advance(seconds, input, onStep));
  }

  function interpolate(blend) {
    stunts.interpolate(blend, step);
    body.previousPosition.lerp(body.position, blend, body.interpolatedPosition);
    body.previousQuaternion.slerp(body.quaternion, blend, body.interpolatedQuaternion);
    for (let i = 0; i < wheels.length; i++) {
      const wheel = vehicle.wheelInfos[i];
      const pose = wheelPoses[i];
      pose.length = pose.previousLength + (wheel.suspensionLength - pose.previousLength) * blend;
      pose.steer = wheel.isFrontWheel ? pose.previousSteer + (wheel.steering - pose.previousSteer) * blend : 0;
      pose.roll = pose.previousRoll + (wheel.rotation - pose.previousRoll) * blend;
    }
  }

  function reset(gate, keepNitro = false) {
    solo.reset();
    jump.reset();
    stunts.reset();
    steering = shiftDelay = deflection = slip = impactSpeed = contactSlip = 0;
    if (!keepNitro) nitro = 0;
    boosting = needsRelease = false;
    braking = false;
    body.position.copy(body.initPosition);
    body.quaternion.copy(body.initQuaternion);
    if (gate) {
      body.position.set(gate.x, rideHeight, gate.z);
      body.quaternion.setFromEuler(0, Math.atan2(-gate.rz, gate.rx), 0);
    }
    road = track?.project(body.position);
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
      wheel.rollInfluence = 0.26;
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
    body, vehicle, wheelPoses, advance, reset, chassis, wheels,
    tick: drive, interpolate, wheelbase,
    jump, stunts, beginFrame, addNitro,
    afterContact(speed) {
      impactSpeed = Math.max(impactSpeed, speed);
      // Let tires slide briefly instead of tripping the suspension as two
      // cars press together. Both drivers keep full throttle and steering.
      if (speed > 0.1) contactSlip = Math.max(contactSlip, Math.min(0.4, 0.08 + speed * 0.015));
      body.aabbNeedsUpdate = true;
      if (track) resolveGuardrails(true);
    },
    get road() { return road; },
    get slipAngle() { return slip; },
    get impactSpeed() { return impactSpeed; },
    get drifting() { return Math.abs(slip) > driftThreshold; },
    get nitro() { return nitro; },
    get boosting() { return boosting; },
    get isMoving() {
      return body.velocity.lengthSquared() > 1e-6 || body.angularVelocity.lengthSquared() > 1e-6 ||
        Math.abs(steering) > 0.001 || vehicle.numWheelsOnGround < 4 ||
        shiftDelay > 0 || deflection !== 0 || slip !== 0 || braking;
    },
    get speed() { return forwardSpeed(); },
    get braking() { return braking; },
  };
}
