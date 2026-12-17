import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { createChaseCamera } from '../src/camera.js';
import { cars } from '../src/car-spec.js';
import { resolveContact } from '../src/contacts.js';
import { createField } from '../src/field.js';
import { createCircuits } from '../src/track.js';
import { createTestDrive } from '../src/vehicle.js';

const circuits = createCircuits();
const dt = 1 / 120;
const throttle = { forward: true, reverse: false, left: false, right: false };

function approach(drive, ramp, speed, side = 0) {
  const { x, z, rx, rz } = ramp;
  drive.reset({ x: x - rz * 5 + rx * side, z: z + rx * 5 + rz * side, rx, rz });
  drive.body.velocity.set(speed * rz, 0, -speed * rx);
}

for (const track of circuits) {
  test(track.name + ' launches all four cars from each ramp at race and boost speeds', () => {
    assert.ok(track.ramps.length >= 4);
    for (const ramp of track.ramps) {
      for (const spec of Object.values(cars)) {
        const drive = createTestDrive(track, spec);
        for (const speed of [30, 68]) {
          approach(drive, ramp, speed);
          const input = { ...throttle, boost: speed > 50 };
          drive.addNitro(1);
          let peak = 0;
          let landed = false;
          let freeFall = false;
          for (let i = 0; i < 360; i++) {
            const vy = drive.body.velocity.y;
            drive.advance(dt, input);
            const { position, velocity } = drive.body;
            peak = Math.max(peak, position.y);
            if (drive.jump.airTime === dt) assert.ok(position.y >= ramp.height + 0.29);
            if (drive.jump.airTime > 0.1 && position.y > 1) {
              assert.equal(drive.vehicle.numWheelsOnGround, 0);
              assert.ok(Math.abs((velocity.y - vy) / dt + 9.81) < 1e-6);
              freeFall = true;
            }
            if (drive.jump.landing) {
              assert.ok(drive.jump.landing > 1 && drive.jump.landing < 2);
              assert.ok(drive.speed > 20);
              landed = true;
              break;
            }
          }
          assert.ok(freeFall && landed && peak > 3.5 && peak < 5);
          for (let i = 0; i < 30; i++) drive.advance(dt, throttle);
          assert.equal(drive.vehicle.numWheelsOnGround, 4);
          assert.ok(Math.abs(drive.body.position.y - spec.chassis.rideHeight) < 0.04);
        }
      }
    }
  });

  test(track.name + ' gives the player and opponents independent road and air pickups', () => {
    const field = createField(track, 'diablo');
    const { drive, collected } = field.player;
    const chase = createChaseCamera(track);
    chase.reset(drive.body, drive.chassis);
    field.start();
    field.advance(3, throttle);
    assert.equal(drive.nitro, 0);
    let landed = false;
    for (let i = 0; i < 900; i++) {
      field.advance(dt, throttle);
      chase.update(drive.body, dt);
      if (drive.jump.airTime > 0) {
        const { camera } = chase;
        camera.updateMatrixWorld();
        const car = new Vector3().copy(drive.body.interpolatedPosition).project(camera);
        assert.ok(Math.abs(car.x) < 1 && Math.abs(car.y) < 1);
        assert.ok(camera.position.y > drive.body.position.y + 1);
      }
      if (drive.jump.landing) {
        landed = true;
        break;
      }
    }
    assert.ok(landed);
    assert.equal(collected.size, 2);
    assert.equal(drive.nitro, 0.7);
    assert.ok(field.opponents.some(r => r.collected.size >= 1));
    field.advance(0.1, { ...throttle, boost: true });
    assert.ok(drive.nitro < 0.7 && drive.boosting);
  });
}

test('a parallel lane bypasses the jump, and an airborne car can clear another car', () => {
  const track = circuits[0];
  const car = createTestDrive(track);
  approach(car, track.ramps[0], 40, 5);
  for (let i = 0; i < 150; i++) {
    car.advance(dt, throttle);
    assert.equal(car.jump.airTime, 0);
    assert.equal(car.vehicle.numWheelsOnGround, 4);
  }
  const other = createTestDrive(track);
  other.body.position.copy(car.body.position);
  other.body.position.y += 2;
  assert.equal(resolveContact(car, other), false);
});

test('recovery cancels a jump, keeps the tank and cannot duplicate pickups', () => {
  const field = createField(circuits[0], 'diablo');
  const { drive, collected } = field.player;
  field.start();
  field.advance(3, throttle);
  for (let i = 0; i < 600 && !drive.jump.airTime; i++) field.advance(dt, throttle);
  assert.ok(drive.jump.airTime > 0);
  assert.equal(drive.nitro, 0.35);
  field.recover();
  assert.equal(drive.jump.airTime, 0);
  assert.equal(drive.vehicle.numWheelsOnGround, 4);
  assert.equal(drive.nitro, 0.35);
  for (let i = 0; i < 620; i++) field.advance(dt, throttle);
  assert.equal(collected.size, 2);
  assert.equal(drive.nitro, 0.7);
  drive.addNitro(0.35);
  assert.equal(drive.nitro, 1);
  for (let i = 0; i < 700 && field.player.race.lap === 1; i++) field.advance(0.1, throttle);
  assert.equal(field.player.race.lap, 2);
  assert.equal(collected.size, 0);
});
