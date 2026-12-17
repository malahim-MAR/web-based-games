import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cars } from '../src/car-spec.js';
import { createField } from '../src/field.js';
import { createCircuits } from '../src/track.js';
import { createTestDrive } from '../src/vehicle.js';

const tracks = createCircuits();
const dt = 1 / 120;
const throttle = { forward: true, reverse: false, left: false, right: false };

function approach(track = tracks[0], ramp = track.ramps[0], spec = cars.diablo, speed = 49) {
  const drive = createTestDrive(track, spec);
  const { x, z, rx, rz } = ramp;
  drive.reset({ x: x - rz * 5, z: z + rx * 5, rx, rz });
  drive.body.velocity.set(speed * rz, 0, -speed * rx);
  return drive;
}

function until(drive, condition, input = throttle, frame = dt) {
  for (let i = 0; i < 4 / frame; i++) {
    drive.advance(frame, input);
    if (condition()) return;
  }
  assert.fail('Did not reach ' + condition);
}

for (const track of tracks) {
  test(track.name + ' supports full rolls and spins with every car on every ramp', () => {
    for (const ramp of track.ramps) {
      for (const spec of Object.values(cars)) {
        for (const stunt of ['roll', 'spin']) {
          const drive = approach(track, ramp, spec, 30);
          const { jump, stunts } = drive;
          let peak = 0;
          until(drive, () => {
            if (jump.landing) return true;
            assert.equal(drive.nitro, 0);
            const angle = Math.abs(stunts[stunt]);
            if (angle) {
              assert.ok(jump.airTime > 0);
              assert.ok(angle >= peak && angle - peak < 0.1);
              peak = angle;
            }
            assert.equal(stunt === 'roll' ? stunts.spin : stunts.roll, 0);
          }, { ...throttle, stunt });
          assert.ok(peak > 2 * Math.PI - 0.02);
          assert.equal(stunts.roll, 0);
          assert.equal(stunts.spin, 0);
          assert.deepEqual(stunts.result, { moves: [stunt], gained: 0.3 });
          drive.advance(0.1, throttle);
          assert.equal(stunts.result, undefined);
          assert.equal(drive.nitro, 0.3);
          assert.equal(drive.vehicle.numWheelsOnGround, 4);
        }
      }
    }
  });

  test(track.name + ' opening jump combines both pickups and a stunt for a full boost', () => {
    const field = createField(track, 'diablo');
    const { drive } = field.player;
    field.start();
    field.advance(3, throttle);
    for (let i = 0; i < 100 && !drive.jump.landing; i++) {
      field.advance(0.1, { ...throttle, stunt: 'spin' });
    }
    assert.equal(field.player.collected.size, 2);
    assert.deepEqual(drive.stunts.result, { moves: ['spin'], gained: 0.3 });
    assert.equal(drive.nitro, 1);
    field.advance(0.1, { ...throttle, boost: true });
    assert.ok(drive.boosting && drive.nitro < 1);
  });
}

test('stunts preserve steering, forward speed and flight trajectory', () => {
  const reference = approach();
  const drive = approach();
  const steer = { ...throttle, right: true };
  until(reference, () => reference.jump.airTime);
  until(drive, () => drive.jump.airTime);
  for (let i = 0; i < 200; i++) {
    reference.advance(dt, steer);
    drive.advance(dt, { ...steer, stunt: 'roll' });
    if (drive.stunts.roll) assert.ok(drive.stunts.roll < 0);
    assert.deepEqual(drive.body.position, reference.body.position);
    assert.equal(drive.speed, reference.speed);
    assert.deepEqual(drive.body.quaternion, reference.body.quaternion);
  }
  assert.equal(drive.nitro, 0.3);
  assert.equal(reference.nitro, 0);
});

test('a quick ramp tap and a second airborne press chain exactly two turns at different frame rates', () => {
  for (const fps of [30, 60, 144]) {
    const drive = approach();
    const { jump, stunts } = drive;
    const frame = 1 / fps;
    until(drive, () => jump.onRamp, throttle, frame);
    let tap = 'roll';
    const input = { ...throttle, takeStuntPress() { const value = tap; tap = undefined; return value; } };
    until(drive, () => jump.airTime > 0.16, input, frame);
    assert.equal(stunts.active, 'roll');
    until(drive, () => stunts.active === 'spin', { ...throttle, stunt: 'spin' }, frame);
    assert.equal(drive.nitro, 0);
    until(drive, () => jump.landing, throttle, frame);
    assert.deepEqual(stunts.result, { moves: ['roll', 'spin'], gained: 0.6 });
    drive.advance(0.1, throttle);
    assert.equal(drive.nitro, 0.6);
  }
});

test('a second tap repeats the move, with the landing reward capped at tank capacity', () => {
  for (const charge of [0.88, 1]) {
    const drive = approach();
    drive.addNitro(charge);
    const input = { ...throttle, stunt: 'spin' };
    until(drive, () => drive.jump.airTime > 0.18, input);
    drive.advance(dt, throttle);
    until(drive, () => drive.jump.landing, input);
    assert.deepEqual(drive.stunts.result, { moves: ['spin', 'spin'], gained: 1 - charge });
    assert.equal(drive.nitro, 1);
  }
});

test('a tap when the approach prompt appears arms the stunt until takeoff', () => {
  const drive = approach();
  drive.advance(dt, { ...throttle, stunt: 'roll' });
  assert.ok(drive.jump.approaching && !drive.jump.onRamp);
  assert.equal(drive.stunts.queued, 'roll');
  until(drive, () => drive.jump.landing);
  assert.equal(drive.nitro, 0.3);
});

test('presses away from a ramp and late requests cannot start a partial turn or earn nitro', () => {
  const drive = approach();
  const ramp = tracks[0].ramps[0];
  drive.body.position.x -= 40 * ramp.rz;
  drive.body.position.z += 40 * ramp.rx;
  const input = { ...throttle, stunt: 'spin' };
  drive.advance(dt, input);
  assert.ok(!drive.jump.approaching && !drive.stunts.active);
  until(drive, () => drive.jump.airTime > 0 && drive.jump.timeLeft < 0.45);
  until(drive, () => {
    assert.equal(drive.stunts.active, undefined);
    return drive.jump.landing;
  }, input);
  assert.equal(drive.nitro, 0);
  assert.equal(drive.stunts.result, undefined);
});

test('recovery clears an active rotation or an unbanked turn and keeps existing charge', () => {
  for (const time of [0.3, 0.9]) {
    const drive = approach();
    drive.addNitro(0.2);
    until(drive, () => drive.jump.airTime > time, { ...throttle, stunt: 'roll' });
    assert.ok(drive.stunts.roll || drive.stunts.completed.length);
    drive.reset(tracks[0].checkpoints[0], true);
    assert.equal(drive.stunts.roll, 0);
    assert.equal(drive.stunts.active, undefined);
    assert.equal(drive.stunts.queued, undefined);
    assert.deepEqual(drive.stunts.completed, []);
    assert.equal(drive.stunts.result, undefined);
    assert.equal(drive.nitro, 0.2);
  }
});
