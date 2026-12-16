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

test('only forward, in-bounds crossings of the next gate count', () => {
  const race = createRace(track);
  pass(race, 0, 1, -1);
  pass(race, 0, 1, 1, 9);
  assert.equal(race.running, false);
  pass(race, 0);
  assert.equal(race.lapTime, 0.5);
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
  const race = createRace(track);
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
  assert.equal(race.totalTime, 69);
  assert.equal(formatTime(race.totalTime), '01:09.000');
  assert.equal(formatTime(59.9997), '01:00.000');
  assert.equal(formatTime(null), '--:--.---');
});

test('recovery aligns the car at the last gate without advancing it or stopping the clock', () => {
  const race = createRace(track);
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
