import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCircuits } from '../src/track.js';
import { createField } from '../src/field.js';
import { createLandscape } from '../src/landscape.js';
import { sweep } from '../src/road.js';
import { Matrix4, Vector3 } from 'three';

const tracks = createCircuits();
const throttle = { forward: true, reverse: false, left: false, right: false };

test('three distinct circuits have separate record IDs, start grids and closed road meshes', () => {
  assert.deepEqual(tracks.map(t => t.id), ['palm-bay', 'red-mesa', 'frost-ridge']);
  assert.equal(new Set(tracks.map(t => t.length)).size, 3);
  for (const track of tracks) {
    const { checkpoints, sections, halfWidth } = track;
    assert.equal(new Set(checkpoints).size, 12);
    assert.ok(checkpoints.every((g, i) => !i || g.distance > checkpoints[i - 1].distance));
    const mesh = sweep(track, [[-halfWidth, 0], [halfWidth, 0]]);
    const positions = mesh.attributes.position;
    for (const side of [0, 1]) {
      assert.equal(positions.getX(side), positions.getX(sections.length * 2 + side));
      assert.equal(positions.getZ(side), positions.getZ(sections.length * 2 + side));
    }
    for (const { drive, progress } of createField(track, 'hammerhead').racers) {
      assert.ok(progress < -drive.chassis.front);
      assert.ok(Math.abs(drive.road.offset) + drive.chassis.mirrorWidth / 2 < halfWidth);
    }
  }
});

for (const track of tracks.slice(1)) {
  test(track.name + ' scenery leaves the road and chase camera clear', () => {
    const landscape = createLandscape(track);
    const matrix = new Matrix4();
    const point = new Vector3();
    landscape.traverse(mesh => {
      if (!mesh.isInstancedMesh) return;
      const positions = mesh.geometry.attributes.position;
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        const nearest = track.project(point.setFromMatrixPosition(matrix));
        // Check low vertices against the nearest part of the racing surface.
        for (let j = 0; j < positions.count; j++) {
          point.fromBufferAttribute(positions, j).applyMatrix4(matrix);
          if (point.y < 0 || point.y > 6) continue;
          const near = track.project(point, undefined, nearest.index);
          assert.ok(Math.abs(near.offset) >= track.halfWidth, 'prop inside rails at ' + point.toArray());
        }
      }
    });
  });

  test(track.name + ' supports a complete four-car race through all ordered gates', () => {
    const field = createField(track, 'diablo');
    const { race } = field.player;
    const gates = new Set();
    field.start();
    for (let i = 0; i < 2200 && !race.finished; i++) {
      field.advance(0.1, throttle);
      if (race.checkpoint > 0) gates.add(race.lap + '/' + race.checkpoint);
      for (const { drive } of field.racers) {
        assert.ok(Math.abs(drive.road.offset) < track.halfWidth);
      }
    }
    assert.equal(gates.size, 33);
    assert.equal(race.lapTimes.length, 3);
    assert.ok(race.finished);
    for (const rival of field.opponents) {
      assert.equal(rival.race.lap, 3);
      assert.ok(rival.progress > track.length * 3 - 100);
    }
  });
}
