import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cars } from '../src/car-spec.js';
import { createChaseCamera } from '../src/camera.js';
import { createTrack } from '../src/track.js';
import { createTestDrive } from '../src/vehicle.js';

const track = createTrack();
const forward = { forward: true, reverse: false, left: false, right: false };
const drift = { ...forward, drift: true, left: true };
const boost = { ...forward, boost: true };

function run(car, seconds, keys, fps = 60) {
  for (let i = 0; i < Math.round(seconds * fps); i++) car.advance(1 / fps, keys);
}

function fillTank(car) {
  car.body.velocity.z = -40;
  run(car, 4, drift);
  assert.equal(car.nitro, 1);
}

test('only a grounded forward drift earns nitro, with more charge for faster slides', () => {
  function earned(speed, input, airborne = false) {
    const car = createTestDrive();
    car.body.velocity.z = -speed;
    if (airborne) car.body.position.y += 5;
    run(car, 0.5, input);
    return car.nitro;
  }
  assert.equal(earned(40, { ...drift, left: false }), 0);
  assert.equal(earned(40, { ...drift, drift: false }), 0);
  assert.equal(earned(40, drift, true), 0);
  assert.equal(earned(0, drift), 0);
  assert.equal(earned(-12, { ...drift, forward: false, reverse: true }), 0);
  const slow = earned(15, drift);
  assert.ok(slow > 0 && earned(40, drift) > slow);
});

test('burst duration and charge are independent of display refresh rate', () => {
  function measure(fps) {
    const car = createTestDrive();
    car.body.velocity.z = -40;
    run(car, 2, drift, fps);
    const initial = car.nitro;
    run(car, 0.5, { ...drift, boost: true }, fps);
    assert.ok(car.boosting);
    assert.ok(Math.abs(initial - car.nitro - 0.2) < 1e-8);
    const remaining = car.nitro;
    run(car, 0.5, forward, fps);
    assert.ok(!car.boosting);
    assert.equal(car.nitro, remaining);
    return [car.nitro, car.speed];
  }
  assert.deepEqual(measure(30), measure(60));
  assert.deepEqual(measure(144), measure(60));
});

test('empty boost does not pulse on freshly earned charge while Space stays down', () => {
  const car = createTestDrive();
  car.body.velocity.z = -40;
  run(car, 1, { ...drift, boost: true });
  assert.ok(car.nitro > 0 && !car.boosting);
  run(car, 0.1, forward);
  run(car, 0.1, boost);
  assert.ok(car.boosting);
  run(car, 1, boost);
  assert.equal(car.nitro, 0);
  assert.equal(car.boosting, false);
});

test('brake, reverse and recovery stop boost without refilling the tank', () => {
  const car = createTestDrive();
  fillTank(car);
  run(car, 0.5, boost);
  const remaining = car.nitro;
  assert.ok(remaining > 0 && remaining < 1);
  run(car, 4, { ...boost, forward: false, reverse: true });
  assert.ok(car.speed < 0 && !car.boosting);
  assert.equal(car.nitro, remaining);
  car.reset(track.checkpoints[2], true);
  assert.equal(car.nitro, remaining);
  run(car, 0.3, { ...boost, forward: false });
  assert.ok(car.speed > 7 && car.boosting);
  car.reset();
  assert.ok(!car.boosting && !car.isMoving);
  assert.equal(car.nitro, 0);
});

for (const spec of Object.values(cars)) {
  test(spec.name + ' boosts past normal top speed, stays grounded and returns to cruising speed', () => {
    const car = createTestDrive(undefined, spec);
    fillTank(car);
    car.reset(undefined, true);
    car.body.velocity.z = -50;
    run(car, 2.5, boost);
    assert.equal(car.nitro, 0);
    assert.ok(!car.boosting && car.speed > 65 && car.speed <= 68);
    assert.equal(car.vehicle.numWheelsOnGround, 4);
    run(car, 8, boost);
    assert.ok(Math.abs(car.speed - 50) < 0.5);
  });
}

test('a boosted run into the first bend keeps the camera and each car inside the rails', () => {
  for (const spec of Object.values(cars)) {
    const car = createTestDrive(track, spec);
    const chase = createChaseCamera(track);
    car.body.velocity.z = -40;
    for (let i = 0; i < 360 && car.nitro < 1; i++) {
      const left = i % 104 < 52;
      car.advance(1 / 60, { ...drift, left, right: !left });
    }
    assert.equal(car.nitro, 1);
    car.reset(undefined, true);
    car.body.velocity.z = -50;
    chase.reset(car.body, spec.chassis);
    let peak = 0;
    let reachedRail = false;
    for (let i = 0; i < 240; i++) {
      car.advance(1 / 60, boost);
      chase.update(car.body, 1 / 60, car.slipAngle, car.boosting);
      peak = Math.max(peak, car.speed);
      const lateral = Math.abs(track.project(car.body.position).offset);
      if (lateral > 6) reachedRail = true;
      assert.ok(lateral < track.halfWidth - spec.chassis.mirrorWidth / 2 + 0.05);
      assert.ok(Math.abs(track.project(chase.camera.position).offset) < track.halfWidth - 0.7);
      assert.equal(car.vehicle.numWheelsOnGround, 4);
    }
    assert.ok(peak > 65 && reachedRail);
  }
});

test('FOV kicks in smoothly, survives resize, eases back and clears on reset', () => {
  const car = createTestDrive(track);
  const chase = createChaseCamera(track);
  const { camera } = chase;
  chase.resize(1280, 720);
  chase.reset(car.body);
  const base = camera.fov;
  const projection = camera.projectionMatrix.clone();
  chase.update(car.body, 1 / 60, 0, true);
  assert.ok(camera.fov > base && camera.fov < base + 9);
  assert.ok(!camera.projectionMatrix.equals(projection));
  for (let i = 0; i < 60; i++) chase.update(car.body, 1 / 60, 0, true);
  assert.equal(camera.fov, base + 9);
  chase.resize(360, 800);
  const wide = camera.fov;
  chase.update(car.body, 1 / 60);
  assert.ok(camera.fov < wide && camera.fov > wide - 9 && chase.isSettling);
  for (let i = 0; i < 90; i++) chase.update(car.body, 1 / 60);
  assert.equal(camera.fov, wide - 9);
  assert.equal(chase.isSettling, false);
  chase.resize(1280, 720);
  chase.update(car.body, 0.1, 0, true);
  chase.reset(car.body);
  assert.equal(camera.fov, base);
  assert.ok(camera.projectionMatrix.equals(projection));
});
