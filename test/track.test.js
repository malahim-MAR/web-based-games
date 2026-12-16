import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vec3 } from 'cannon-es';
import { createTrack } from '../src/track.js';
import { sweep } from '../src/road.js';
import { createTestDrive } from '../src/vehicle.js';

const track = createTrack();
const { sections, halfWidth } = track;
const throttle = { forward: true, reverse: false, left: false, right: false };
const tick = 1 / 120;

test('road and both collision edges share vertices all the way across the seam', () => {
  const road = sweep(track, [[-halfWidth, 0], [halfWidth, 0]]);
  const { position, uv } = road.attributes;
  assert.equal(road.index.count, 6 * sections.length);
  assert.equal(position.count, 2 * (sections.length + 1));
  assert.ok(Number.isInteger(uv.getY(position.count - 1)));
  for (let i = 0; i <= sections.length; i++) {
    const section = sections[i % sections.length];
    for (const [side, edge] of ['left', 'right'].entries()) {
      const v = i * 2 + side;
      assert.equal(position.getX(v), Math.fround(section[edge].x));
      assert.equal(position.getZ(v), Math.fround(section[edge].z));
      if (i === sections.length) continue;
      const next = sections[(i + 1) % sections.length][edge];
      const midpoint = { x: (next.x + section[edge].x) / 2, z: (next.z + section[edge].z) / 2 };
      assert.ok(Math.abs(track.project(midpoint, edge, i).offset) < 1e-8);
      assert.ok(Math.abs(position.getX(v + 2) - position.getX(v)) < 3);
      assert.ok(Math.abs(position.getZ(v + 2) - position.getZ(v)) < 3);
    }
  }
});

function checkClearance(car) {
  const centre = track.project(car.body.position);
  assert.ok(Math.abs(centre.offset) < halfWidth - 1);
  assert.equal(car.vehicle.numWheelsOnGround, 4);
  const side = Math.sign(centre.offset);
  for (const x of [-1.07, 1.07]) {
    for (const z of [-2.33, 2.15]) {
      const corner = car.body.pointToWorldFrame(new Vec3(x, 0, z));
      const contact = track.project(corner, side < 0 ? 'left' : 'right', centre.index);
      assert.ok(side * contact.offset <= 0, 'body crossed a rail');
    }
  }
}

for (const side of [-1, 1]) {
  const edge = side < 0 ? 'left' : 'right';
  test('180 km/h glancing and head-on impacts slide along the ' + edge + ' rail', () => {
    for (const angle of [Math.PI / 12, Math.PI / 2]) {
      const car = createTestDrive(track);
      const { body } = car;
      body.quaternion.setFromEuler(0, -side * angle, 0);
      body.quaternion.vmult(new Vec3(0, 0, -50), body.velocity);
      let bounced = false;
      for (let i = 0; i < 120; i++) {
        car.advance(tick, throttle);
        checkClearance(car);
        if (!bounced && side * body.velocity.x < 0) {
          assert.ok(side * body.position.x > 5);
          assert.ok(Math.abs(body.velocity.z) > (angle < 1 ? 40 : 10));
          bounced = true;
        }
      }
      assert.ok(bounced);
      assert.ok(car.speed > 10);
    }
  });

  test('sustained steering into the ' + edge + ' rail keeps the mirrors clear', () => {
    const car = createTestDrive(track);
    const input = { ...throttle, [edge]: true };
    for (let i = 0; i < 600; i++) {
      car.advance(tick, input);
      checkClearance(car);
    }
    assert.ok(side * car.body.position.x > 6);
    assert.ok(car.speed > 1);
    car.reset();
    assert.equal(car.body.position.x, 0);
    assert.equal(car.body.position.z, 0);
    assert.equal(car.isMoving, false);
  });
}

test('the Diablo can drive through every bend and back across the seam without rail assistance', () => {
  const car = createTestDrive(track);
  const target = new Vec3();
  let last = 0;
  for (let i = 0; i < 60 / tick; i++) {
    const { index, offset } = track.project(car.body.position);
    assert.ok(Math.abs(offset) < 4);
    assert.equal(car.vehicle.numWheelsOnGround, 4);
    if (last === sections.length - 1 && index === 0) return;
    assert.ok(index === last || index === last + 1);
    last = index;
    // Tap the same digital controls as the player, aiming ~20 m ahead.
    const section = sections[(index + 10) % sections.length];
    target.set(section.x, 0, section.z);
    const { x } = car.body.pointToLocalFrame(target);
    car.advance(tick, { ...throttle, forward: car.speed < 34, left: x < -0.5, right: x > 0.5 });
  }
  assert.fail('did not return to the grid');
});
