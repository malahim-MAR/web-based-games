import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { createChaseCamera, frameCamera } from '../src/camera.js';
import { createTrack } from '../src/track.js';
import { createTestDrive } from '../src/vehicle.js';

const track = createTrack();
const straight = { forward: true, reverse: false, left: false, right: false };

function setup() {
  const drive = createTestDrive(track);
  const chase = createChaseCamera(track);
  chase.reset(drive.body);
  return { drive, body: drive.body, chase, camera: chase.camera };
}

test('position and look-at ease independently and settle even after the car stops', () => {
  const { body, chase, camera } = setup();
  // A lateral step leaves the target's depth unchanged. Intersect the view
  // ray with its plane to measure the actual look-at point after one frame.
  body.interpolatedPosition.x = 2;
  chase.update(body, 1 / 60);
  const view = camera.getWorldDirection(new Vector3());
  const aimX = camera.position.x + view.x * (-1.6 - camera.position.z) / view.z;
  assert.ok(camera.position.x > 0 && camera.position.x < aimX && aimX < 2);
  assert.equal(chase.isSettling, true);
  for (let i = 0; i < 90; i++) chase.update(body, 1 / 60);
  assert.equal(chase.isSettling, false);
  assert.ok(Math.abs(camera.position.x - 2) < 0.001);
  assert.ok(Math.abs(camera.getWorldDirection(view).x) < 0.001);
});

test('car yaw drives the chase at 30, 60 and 144 Hz with a level horizon', () => {
  function turn(fps) {
    const { body, camera, chase } = setup();
    body.interpolatedQuaternion.setFromEuler(0.18, 0.6, -0.24, 'YXZ');
    for (let i = 0; i < fps / 6; i++) chase.update(body, 1 / fps);
    assert.ok(camera.position.x > 2 && camera.position.x < 7.65 * Math.sin(0.6));
    assert.ok(Math.abs(new Vector3(1, 0, 0).applyQuaternion(camera.quaternion).y) < 1e-8);
    return camera;
  }
  const reference = turn(60);
  for (const fps of [30, 144]) {
    const camera = turn(fps);
    assert.ok(camera.position.distanceTo(reference.position) < 1e-8);
    assert.ok(camera.quaternion.angleTo(reference.quaternion) < 1e-6);
  }
});

test('reset immediately restores both camera position and aim after a fast turn', () => {
  const { drive, body, camera, chase } = setup();
  const start = camera.position.clone();
  const facing = camera.quaternion.clone();
  for (let i = 0; i < 180; i++) {
    drive.advance(1 / 60, { ...straight, right: i > 145 });
    chase.update(body, 1 / 60);
  }
  assert.ok(camera.position.distanceTo(start) > 30);
  assert.ok(camera.quaternion.angleTo(facing) > 0.1);
  drive.reset();
  chase.reset(body);
  assert.ok(camera.position.equals(start));
  assert.ok(camera.quaternion.angleTo(facing) < 1e-6);
  assert.equal(chase.isSettling, false);
});

function checkFraming(camera, body) {
  const origin = new Vector3().copy(body.interpolatedPosition);
  const direction = new Vector3(0, 0, -1).applyQuaternion(body.interpolatedQuaternion);
  assert.ok(new Vector3().subVectors(origin, camera.position).dot(direction) > 0);
  assert.ok(Math.abs(track.project(camera.position).offset) < track.halfWidth - 0.7);
  assert.ok(camera.position.y >= 2.5);
  camera.updateMatrixWorld();
  for (const x of [-1.09, 1.09]) {
    for (const z of [-2.35, 2.18]) {
      const bumper = new Vector3(x, -0.36, z).applyQuaternion(body.interpolatedQuaternion);
      bumper.add(origin).project(camera);
      assert.ok(Math.abs(bumper.x) < 1 && Math.abs(bumper.y) < 1 && Math.abs(bumper.z) < 1);
    }
  }
}

test('forward and reverse rail hits keep the car framed in portrait and landscape', () => {
  for (const reverse of [true, false]) {
    const { drive, body, chase, camera } = setup();
    body.quaternion.setFromEuler(0, -Math.PI / 2, 0);
    body.interpolatedQuaternion.copy(body.quaternion);
    body.velocity.set(reverse ? -12 : 50, 0, 0);
    chase.reset(body);
    for (let i = 0; i < 120; i++) {
      drive.advance(1 / 60, { ...straight, forward: !reverse, reverse });
      chase.update(body, 1 / 60);
      for (const [width, height] of [[1280, 720], [360, 800]]) {
        frameCamera(camera, width, height);
        checkFraming(camera, body);
      }
    }
  }
});
