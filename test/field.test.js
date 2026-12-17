import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cars } from '../src/car-spec.js';
import { resolveContact } from '../src/contacts.js';
import { createField } from '../src/field.js';
import { targetSpeed } from '../src/opponents.js';
import { createTrack } from '../src/track.js';

const track = createTrack();
const throttle = { forward: true, reverse: false, left: false, right: false };
const idle = { ...throttle, forward: false };
const tick = 1 / 120;
const straight = (x, z) => ({ x, z, rx: 1, rz: 0 });

test('every car choice gives three distinct rivals, all locked until the same GO', () => {
  for (const id of Object.keys(cars)) {
    const field = createField(track, id, 35);
    assert.equal(field.player.id, id);
    assert.equal(field.position, 4);
    assert.equal(field.opponents.length, 3);
    assert.equal(new Set(field.racers.map(r => r.id)).size, 4);
    assert.equal(field.player.race.bestLap, 35);
    assert.ok(field.opponents.every(r => r.pilot && r.race.bestLap === null));
    field.start();
    field.advance(2.95, throttle);
    for (const { drive, race } of field.racers) {
      assert.equal(race.signal, '1');
      assert.equal(drive.body.velocity.length(), 0);
      assert.equal(drive.vehicle.numWheelsOnGround, 4);
      assert.ok(drive.body.position.z - drive.chassis.front > track.checkpoints[0].z);
    }
    field.advance(0.1, throttle);
    for (const { drive, race } of field.racers) {
      assert.equal(race.signal, 'GO!');
      assert.ok(drive.speed > 0);
      assert.equal(race.totalTime, field.player.race.totalTime);
    }
  }
});

test('drivers vary pace, ease off ahead and catch up within the normal speed limit', () => {
  const speeds = new Set();
  for (let i = 0; i < 3; i++) {
    const base = targetSpeed(i, 0, 0, 0);
    speeds.add(base);
    assert.notEqual(targetSpeed(i, 5, 0, 0), base);
    assert.ok(targetSpeed(i, 0, -80, 0) < base);
    assert.ok(targetSpeed(i, 0, 80, 0) > base);
    assert.ok(targetSpeed(i, 0, 2000, 0) <= 50);
    assert.ok(targetSpeed(i, 0, 0, 0.025) < base);
  }
  assert.equal(speeds.size, 3);
});

test('side contact shares the impact and preserves speed for player and AI pairs', () => {
  const { racers } = createField(track, 'diablo');
  for (const [first, second] of [[0, 1], [2, 3]]) {
    const a = racers[first].drive;
    const b = racers[second].drive;
    a.reset(straight(-1, -30));
    b.reset(straight(1, -30));
    a.body.velocity.set(5, 0, -35);
    b.body.velocity.set(-2, 0, -29);
    assert.ok(resolveContact(a, b));
    assert.ok(a.body.velocity.x < b.body.velocity.x);
    assert.equal(a.body.velocity.z, -35);
    assert.equal(b.body.velocity.z, -29);
    assert.equal(a.impactSpeed, 7);
    assert.equal(b.impactSpeed, 7);
    assert.equal(resolveContact(a, b), false);
  }
});

test('a rear-end hit transfers momentum instead of stopping the faster car', () => {
  const { racers } = createField(track, 'gto');
  const [a, b] = racers.map(r => r.drive);
  a.reset(straight(0, -20));
  b.reset(straight(0, -24.5));
  a.body.velocity.z = -50;
  b.body.velocity.z = -20;
  assert.ok(resolveContact(a, b));
  assert.ok(a.speed > 20 && a.speed < b.speed);
  assert.ok(Math.abs(a.speed + b.speed - 70) < 1e-8);
  assert.equal(resolveContact(a, b), false);
});

test('a rival squeezed into a rail stays inside it and on its suspension', () => {
  const field = createField(track, 'diablo');
  field.start();
  field.advance(3, idle);
  const [a, b] = field.opponents.map(r => r.drive);
  a.reset(straight(4.6, -25));
  b.reset(straight(6.7, -25));
  a.body.velocity.set(8, 0, -34);
  b.body.velocity.set(0, 0, -34);
  field.advance(tick, idle);
  assert.ok(a.impactSpeed > 4 && b.impactSpeed > 4);
  for (let i = 0; i < 120; i++) {
    for (const driver of [a, b]) {
      assert.ok(Math.abs(driver.road.offset) <= track.halfWidth - driver.chassis.mirrorWidth / 2 + 0.01);
      assert.ok(driver.body.position.y < 0.46);
      assert.ok(driver.speed > 20);
    }
    field.advance(tick, idle);
  }
});

test('the same inputs give identical traffic at 30 and 144 Hz, recovery only moves the player', () => {
  function drive(fps) {
    const field = createField(track, 'diablo');
    field.start();
    for (let i = 0; i < 16 * fps; i++) field.advance(1 / fps, throttle);
    return field;
  }
  const field = drive(30);
  const other = drive(144);
  const positions = field => field.racers.map(r => r.drive.body.position.clone());
  const before = positions(field);
  assert.deepEqual(positions(other), before);
  assert.ok(field.player.race.checkpoint > 0);
  field.recover();
  assert.notDeepEqual(positions(field)[0], before[0]);
  assert.deepEqual(positions(field).slice(1), before.slice(1));
  assert.equal(field.player.drive.body.velocity.length(), 0);
});

test('a four-car race includes overtakes and validated finishes, then freezes the final order', () => {
  const field = createField(track, 'diablo');
  const places = new Set();
  field.start();
  for (let i = 0; i < 1650 && !field.player.race.finished; i++) {
    field.advance(0.1, throttle);
    places.add(field.position);
    for (const rival of field.opponents) {
      assert.ok(Math.abs(rival.drive.road.offset) <= track.halfWidth);
      assert.ok(rival.drive.body.position.y < 0.55);
      assert.ok(Math.abs(rival.progress - field.player.progress) < 100);
    }
  }
  assert.ok(places.size > 1);
  for (const { race } of field.racers) {
    assert.ok(race.finished);
    assert.equal(race.lapTimes.length, 3);
    assert.ok(race.lapTimes.every(time => time > 30));
  }
  const times = field.racers.map(r => r.race.totalTime);
  assert.equal(field.position, 1 + times.filter(time => time < times[0]).length);
  const finish = field.racers.map(r => r.drive.body.position.clone());
  field.advance(1, throttle);
  assert.deepEqual(field.racers.map(r => r.drive.body.position), finish);
});
