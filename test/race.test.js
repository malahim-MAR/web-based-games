import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRace, formatTime } from '../src/race.js';
import { createTrack } from '../src/track.js';
import { createTestDrive } from '../src/vehicle.js';

const track = createTrack();
const gates = track.checkpoints;

function pass(race, i, seconds = 1, direction = 1, offset = 0) {
  const { x, z, rx, rz } = gates[i];
  const point = d => ({ x: x + rx * offset + rz * d, z: z + rz * offset - rx * d });
  race.step(point(-direction), point(direction), seconds);
}

function startedRace(best) {
  const race = createRace(track, best);
  race.start();
  race.drivingTime(3);
  return race;
}

test('3-2-1 locks physics, even with held throttle, then GO releases only the remaining frame', () => {
  const race = createRace(track);
  const car = createTestDrive(track);
  const keys = { forward: true, reverse: false, left: false, right: false };
  const advance = seconds => car.advance(race.drivingTime(seconds), keys, race.step);
  advance(4);
  assert.equal(race.phase, 'grid');
  race.start();
  for (const signal of ['3', '2', '1']) {
    assert.equal(race.signal, signal);
    advance(0.95);
    race.start();
    pass(race, 0);
    assert.equal(race.totalTime, 0);
    assert.equal(race.recovery, undefined);
    assert.equal(car.body.velocity.length(), 0);
    if (signal !== '1') advance(0.05);
  }
  advance(0.1);
  assert.equal(race.signal, 'GO!');
  assert.ok(car.speed > 0 && car.speed < 1);
  assert.ok(Math.abs(race.totalTime - 0.05) < 1e-8);
  for (let i = 0; i < 10; i++) advance(0.1);
  assert.equal(race.signal, '');
});

test('only forward, in-bounds crossings of the next gate count', () => {
  const race = startedRace();
  pass(race, 0, 1, -1);
  pass(race, 0, 1, 1, 9);
  assert.equal(race.recovery, undefined);
  pass(race, 0);
  assert.equal(race.recovery, gates[0]);
  assert.equal(race.lapTime, 3);
  pass(race, 2);
  pass(race, 1, 1, -1);
  pass(race, 0);
  assert.equal(race.checkpoint, 0);
  assert.equal(race.bestLap, null);
  pass(race, 1);
  pass(race, 1);
  pass(race, 0);
  assert.equal(race.recovery, gates[1]);
  assert.equal(race.lap, 1);
});

test('three valid laps split the clock at the stripe and freeze the best and final times', () => {
  const race = startedRace();
  pass(race, 0);
  for (const seconds of [2, 1, 3]) {
    for (let i = 1; i < gates.length; i++) pass(race, i, seconds);
    pass(race, 0);
    if (!race.finished) assert.equal(race.lapTime, 0.5);
  }
  assert.ok(race.finished && !race.running);
  pass(race, 1);
  assert.equal(race.lap, 3);
  assert.equal(race.bestLap, 12);
  assert.equal(race.lapTime, 34);
  assert.equal(race.totalTime, 69.5);
  assert.equal(formatTime(race.totalTime), '01:09.500');
  assert.deepEqual(race.lapTimes, [23.5, 12, 34]);
  assert.equal(race.drivingTime(1), 0);
  assert.equal(formatTime(59.9997), '01:00.000');
  assert.equal(formatTime(null), '--:--.---');
});

test('results show this run’s best lap independently of a faster stored record', () => {
  const race = startedRace(9);
  pass(race, 0);
  for (let lap = 0; lap < 3; lap++) {
    for (let i = 1; i <= gates.length; i++) pass(race, i % gates.length);
  }
  assert.equal(race.raceBest, 12);
  assert.equal(race.bestLap, 9);
  assert.equal(race.lapTimes.reduce((a, b) => a + b), race.totalTime);
  race.start();
  assert.ok(race.finished);
});

test('displayed lap splits add up to the total across sub-millisecond crossings', () => {
  const race = startedRace();
  pass(race, 0);
  for (let lap = 0; lap < 3; lap++) {
    pass(race, 1, 1.0004);
    for (let i = 2; i <= gates.length; i++) pass(race, i % gates.length);
  }
  assert.deepEqual(race.lapTimes.map(formatTime), ['00:12.500', '00:12.001', '00:12.000']);
  assert.equal(formatTime(race.totalTime), '00:36.501');
  assert.equal(race.lapTime, race.lapTimes[2]);
  assert.equal(race.raceBest, 12);
});

test('recovery aligns the car at the last gate without advancing it or stopping the clock', () => {
  const race = startedRace();
  const car = createTestDrive(track);
  const input = { forward: true, reverse: false, left: false, right: false };
  for (let i = 0; i < 420; i++) car.advance(1 / 60, input, race.step);
  assert.equal(race.checkpoint, 1);
  const time = race.lapTime;
  car.reset(race.recovery);
  assert.equal(car.body.position.x, gates[1].x);
  assert.equal(car.body.position.z, gates[1].z);
  const facing = car.body.quaternion.vmult({ x: 0, y: 0, z: -1 });
  assert.ok(Math.abs(facing.x - gates[1].rz) < 1e-6);
  car.advance(0.1, { ...input, forward: false }, race.step);
  assert.equal(race.checkpoint, 1);
  assert.ok(Math.abs(race.lapTime - time - 0.1) < 1e-8);
});

test('a held launch and three real circuits end at the third finish crossing', () => {
  const car = createTestDrive(track);
  const race = createRace(track);
  const keys = { forward: true, reverse: false, left: false, right: false };
  race.start();
  for (let i = 0; i < 1800 && !race.finished; i++) {
    car.advance(race.drivingTime(0.1), keys, race.step);
  }
  assert.equal(race.phase, 'finished');
  assert.equal(race.lapTimes.length, 3);
  assert.ok(race.lapTimes.every(lap => lap > 30));
  assert.equal(Math.min(...race.lapTimes), race.raceBest);
  const finish = car.body.position.clone();
  car.advance(race.drivingTime(0.1), keys, race.step);
  assert.deepEqual(car.body.position, finish);
});
