import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cars } from '../src/car-spec.js';
import { createTrack } from '../src/track.js';
import { createTestDrive } from '../src/vehicle.js';
import { createChaseCamera } from '../src/camera.js';
import { createSkids } from '../src/skids.js';

const track = createTrack();
const tick = 1 / 60;
const throttle = { forward: true, reverse: false, left: false, right: false };

test('Shift requires a forward turn at speed, and a fast turn produces more slip', () => {
  function slide(speed, right) {
    const car = createTestDrive();
    car.body.velocity.z = -speed;
    for (let i = 0; i < 24; i++) {
      car.advance(tick, { ...throttle, forward: false, right, drift: true });
    }
    return Math.abs(car.slipAngle);
  }
  assert.equal(slide(45, false), 0);
  assert.equal(slide(6, true), 0);
  assert.equal(slide(-12, true), 0);
  assert.ok(slide(45, true) > 2 * slide(18, true));
});

for (const spec of Object.values(cars)) {
  test(spec.name + ' slides under steering and recovers grip after releasing Shift', () => {
    const car = createTestDrive(undefined, spec);
    const { body } = car;
    body.velocity.z = -45;
    const grip = car.vehicle.wheelInfos[2].frictionSlip;
    for (let i = 0; i < 45; i++) car.advance(tick, { ...throttle, left: true, drift: true });
    assert.ok(car.drifting);
    assert.ok(car.vehicle.wheelInfos[2].frictionSlip < grip);
    assert.ok(body.vectorToLocalFrame(body.velocity).x > 7);
    assert.ok(body.position.x < -5 && car.speed > 35);
    for (let i = 0; i < 60; i++) car.advance(tick, throttle);
    assert.equal(car.slipAngle, 0);
    assert.equal(car.vehicle.wheelInfos[2].frictionSlip, grip);
    assert.ok(Math.abs(body.vectorToLocalFrame(body.velocity).x) < 0.1);
  });

  test(spec.name + ' stays grounded in a high-speed drift into a rail and resets cleanly', () => {
    const car = createTestDrive(track, spec);
    const chase = createChaseCamera(track);
    const skids = createSkids();
    const { body } = car;
    chase.reset(body, spec.chassis);
    body.velocity.z = -50;
    for (let i = 0; i < 180; i++) {
      car.advance(tick, { ...throttle, right: true, drift: true });
      chase.update(body, tick, car.slipAngle);
      skids.updateMarks(car);
      assert.equal(car.vehicle.numWheelsOnGround, 4);
      assert.ok(Math.abs(track.project(body.position).offset) <= track.halfWidth - spec.chassis.mirrorWidth / 2 + 0.05);
      assert.ok(Math.abs(track.project(chase.camera.position).offset) < track.halfWidth - 0.7);
    }
    assert.ok(skids.geometry.drawRange.count > 0);
    car.reset();
    skids.clearMarks();
    assert.equal(skids.geometry.drawRange.count, 0);
    assert.equal(car.drifting, false);
    assert.equal(car.isMoving, false);
  });
}
