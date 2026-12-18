import * as THREE from 'three';

// Recycle a fixed number of tire-print segments in a single draw call.
export function createSkids() {
  const count = 512;
  const vertices = new THREE.BufferAttribute(new Float32Array(count * 12), 3);
  vertices.setUsage(THREE.DynamicDrawUsage);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', vertices);
  const indices = [];
  for (let i = 0; i < count; i++) {
    const n = i * 4;
    indices.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
  }
  geometry.setIndex(indices);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    color: 0x100d19, transparent: true, opacity: 0.54, depthWrite: false,
    side: THREE.DoubleSide, forceSinglePass: true,
  }));
  mesh.frustumCulled = false;
  const previous = Array.from({ length: 4 }, () => new THREE.Vector3());
  const point = new THREE.Vector3();
  let cursor = 0;
  let connected = false;
  mesh.clearMarks = () => {
    connected = false;
    cursor = 0;
    geometry.setDrawRange(0, 0);
  };
  mesh.clearMarks();
  mesh.updateMarks = drive => {
    if (!drive.drifting || drive.jump.airTime || drive.jump.onRamp) {
      connected = false;
      return;
    }
    const { interpolatedPosition, interpolatedQuaternion } = drive.body;
    for (let side = 0; side < 2; side++) {
      const wheel = drive.wheels[side + 2];
      for (let j = 0; j < 2; j++) {
        point.set(wheel.x + (j ? 0.115 : -0.115), 0, wheel.z);
        point.applyQuaternion(interpolatedQuaternion).add(interpolatedPosition);
        const last = previous[2 * side + j];
        if (connected) {
          vertices.setXYZ(cursor * 4 + j, last.x, 0.006, last.z);
          vertices.setXYZ(cursor * 4 + j + 2, point.x, 0.006, point.z);
        }
        last.copy(point);
      }
      if (connected) {
        geometry.setDrawRange(0, Math.max(geometry.drawRange.count, (cursor + 1) * 6));
        cursor = (cursor + 1) % count;
      }
    }
    vertices.needsUpdate = true;
    connected = true;
  };
  return mesh;
}
