import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTestDrive } from '../src/vehicle.js';
import { chassis } from '../src/car-spec.js';

function run(car, seconds, keys = {}, fps = 60) {
  const input = { forward: false, reverse: false, left: false, right: false, ...keys };
  for (let i = 0; i < Math.round(seconds * fps); i++) car.advance(1 / fps, input);
}

test('leaves the line straight, coasts, and stays level on the plane', () => {
  const car = createTestDrive();
  run(car, 1, { left: true });
  assert.ok(Math.abs(car.body.quaternion.y) < 1e-6);
  run(car, 1);
  run(car, 3, { forward: true });
  const speed = car.speed;
  assert.ok(speed > 25 && speed < 50);
  assert.ok(car.body.position.z < -35);
  assert.ok(Math.abs(car.body.position.x) < 0.001);
  run(car, 1);
  assert.ok(car.speed > 0 && car.speed < speed);
  run(car, 12);
  assert.ok(Math.abs(car.speed) < 0.001);
  assert.ok(Math.abs(car.body.position.y - chassis.rideHeight) < 0.001);
});

test('brakes to a stop before backing up and steers in reverse', () => {
  const car = createTestDrive();
  run(car, 1, { forward: true });
  run(car, 0.25, { reverse: true });
  assert.ok(car.braking && car.speed > 0);
  run(car, 0.3, { reverse: true });
  assert.ok(Math.abs(car.speed) < 0.001);
  run(car, 1, { reverse: true, right: true });
  assert.ok(car.speed < -5 && car.speed >= -12);
  assert.ok(car.body.quaternion.y > 0 && car.body.position.x > 0);
});

test('reset clears momentum, steering and the interpolated pose', () => {
  const car = createTestDrive();
  run(car, 2, { forward: true, right: true });
  assert.ok(car.body.position.x > 0);
  car.reset();
  assert.equal(car.body.velocity.length(), 0);
  assert.equal(car.body.angularVelocity.length(), 0);
  assert.deepEqual(car.body.interpolatedPosition, car.body.initPosition);
  assert.deepEqual(car.body.interpolatedQuaternion, car.body.initQuaternion);
  assert.equal(car.vehicle.numWheelsOnGround, 4);
  assert.ok(car.wheelPoses.every(pose => pose.steer === 0 && pose.roll === 0));
  run(car, 1, { forward: true });
  assert.ok(Math.abs(car.body.position.x) < 0.001);
});

test('all four rays carry the chassis at spawn and on either side of the origin', () => {
  const car = createTestDrive();
  const { vehicle } = car;
  assert.equal(vehicle.wheelInfos.length, 4);
  for (const z of [0, 80, -80]) {
    car.body.position.z = z;
    run(car, 0.05);
    assert.equal(vehicle.numWheelsOnGround, 4);
    for (const wheel of vehicle.wheelInfos) {
      assert.ok(wheel.isInContact);
      assert.ok(Math.abs(wheel.raycastResult.hitPointWorld.y) < 1e-6);
      assert.ok(Math.abs(wheel.suspensionForce - chassis.mass * 9.81 / 4) < 0.01);
    }
    assert.equal(vehicle.world.contacts.length, 0);
  }
});

test('unloaded wheels provide no thrust and the springs absorb a landing', () => {
  const car = createTestDrive();
  car.body.position.y += 0.32;
  run(car, 0.1, { forward: true });
  assert.equal(car.vehicle.numWheelsOnGround, 0);
  assert.ok(Math.abs(car.body.velocity.z) < 1e-6);
  assert.ok(car.vehicle.wheelInfos.every(wheel => wheel.suspensionForce === 0));
  run(car, 0.2);
  assert.equal(car.vehicle.numWheelsOnGround, 4);
  assert.ok(car.body.position.y < chassis.rideHeight - 0.02);
  run(car, 1);
  assert.ok(Math.abs(car.body.position.y - chassis.rideHeight) < 0.001);
  assert.ok(!car.isMoving);
});

test('load transfers under acceleration, cornering and braking', () => {
  const car = createTestDrive();
  const [fl, fr, rl, rr] = car.vehicle.wheelInfos;
  run(car, 3, { forward: true });
  assert.ok(rl.suspensionLength < fl.suspensionLength);
  assert.ok(car.wheelPoses.every(pose => pose.roll > 0));
  run(car, 0.4, { forward: true, left: true });
  assert.ok(fr.suspensionLength < fl.suspensionLength);
  assert.ok(rr.suspensionLength < rl.suspensionLength);
  assert.ok(fl.steering > 0 && fr.steering > 0 && rl.steering === 0 && rr.steering === 0);
  run(car, 0.25, { reverse: true });
  assert.ok(fl.suspensionLength < rl.suspensionLength);
  assert.equal(car.vehicle.numWheelsOnGround, 4);
});

test('high-speed steering is gentler and hard braking keeps the car under control', () => {
  const car = createTestDrive();
  run(car, 1, { forward: true, left: true });
  const lowSpeedAngle = car.vehicle.wheelInfos[0].steering;
  car.reset();
  run(car, 8, { forward: true });
  run(car, 1, { forward: true, left: true });
  assert.ok(car.speed > 45);
  assert.ok(car.vehicle.wheelInfos[0].steering < lowSpeedAngle / 3);
  for (let i = 0; i < 100; i++) {
    run(car, 1 / 60, { reverse: true, left: true });
    assert.ok(Math.abs(car.body.angularVelocity.y) < 1.5);
    assert.equal(car.vehicle.numWheelsOnGround, 4);
  }
});

test('the same inputs at 30, 60, and 144 Hz give the same trajectory', () => {
  function turn(fps) {
    const car = createTestDrive();
    run(car, 2, { forward: true }, fps);
    run(car, 1, { forward: true, left: true }, fps);
    run(car, 1, { forward: true }, fps);
    assert.ok(car.body.position.x < 0);
    return car.body.position;
  }
  const reference = turn(60);
  for (const fps of [30, 144]) assert.ok(reference.distanceTo(turn(fps)) < 1e-6);
});
