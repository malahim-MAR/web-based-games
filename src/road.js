import * as THREE from 'three';
import { createAsphalt } from './ground.js';
import { drawingSurface } from './textures.js';

// Sweep a [lateral offset, height] profile around the closed spline. Reuse
// section zero at the UV seam, with a whole number of paint repeats per lap.
export function sweep(track, profile) {
  const { sections, length } = track;
  const repeats = Math.round(length / 32);
  const positions = [];
  const uv = [];
  const indices = [];
  const stride = profile.length;
  for (let i = 0; i <= sections.length; i++) {
    const { x, z, rx, rz } = sections[i % sections.length];
    for (let j = 0; j < stride; j++) {
      const [offset, height] = profile[j];
      positions.push(x + rx * offset, height, z + rz * offset);
      uv.push(j / (stride - 1), repeats * i / sections.length);
      if (i === sections.length || j === stride - 1) continue;
      const a = i * stride + j;
      const b = a + stride;
      indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function createRails(track) {
  const { sections, halfWidth } = track;
  const group = new THREE.Group();
  const steel = new THREE.MeshPhongMaterial({
    color: 0x9da4b4, specular: 0x777780, shininess: 24, flatShading: true,
  });
  const count = Math.ceil(sections.length / 2) * 2;
  const posts = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.18, 1.22, 0.22),
    new THREE.MeshLambertMaterial({ color: 0x414457 }), count,
  );
  const reflectors = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.055, 0.14, 0.48),
    new THREE.MeshBasicMaterial({ color: 0xff7426 }), count,
  );
  const transform = new THREE.Object3D();
  let instance = 0;
  for (const side of [-1, 1]) {
    // Twin folds face into the track. The two ridges sit on the collider.
    const profile = [
      [0.19, 0.22], [0, 0.31], [0, 0.46], [0.15, 0.58],
      [0, 0.70], [0, 0.86], [0.14, 0.99], [0.32, 0.99],
    ].map(([d, y]) => [side * (halfWidth + d), y]);
    if (side < 0) profile.reverse();
    group.add(new THREE.Mesh(sweep(track, profile), steel));
    for (let i = 0; i < sections.length; i += 2) {
      const s = sections[i];
      const edge = side > 0 ? s.right : s.left;
      transform.rotation.y = Math.atan2(-s.rz, s.rx);
      transform.position.set(edge.x + side * 0.24 * s.rx, 0.49, edge.z + side * 0.24 * s.rz);
      transform.updateMatrix();
      posts.setMatrixAt(instance, transform.matrix);
      transform.position.set(edge.x, 0.78, edge.z);
      transform.updateMatrix();
      reflectors.setMatrixAt(instance++, transform.matrix);
    }
  }
  group.add(posts, reflectors);
  return group;
}

function createTurnSigns({ sections, halfWidth }) {
  const ctx = drawingSurface(256, 192);
  ctx.fillStyle = '#181626';
  ctx.fillRect(0, 0, 256, 192);
  ctx.fillStyle = '#ffb22d';
  for (const x of [20, 126]) {
    ctx.beginPath();
    ctx.moveTo(x, 16);
    ctx.lineTo(x + 52, 16);
    ctx.lineTo(x + 112, 96);
    ctx.lineTo(x + 52, 176);
    ctx.lineTo(x, 176);
    ctx.lineTo(x + 60, 96);
    ctx.fill();
  }
  const map = new THREE.CanvasTexture(ctx.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const markers = [];
  const transform = new THREE.Object3D();
  const n = sections.length;
  // Measure the turn over ~32 m and mark its outside edge.
  for (let i = 0; i < n; i += 7) {
    const a = sections[(i + n - 8) % n];
    const b = sections[(i + 8) % n];
    const turn = a.rx * b.rz - a.rz * b.rx;
    if (Math.abs(turn) < 0.29) continue;
    const { x, z, rx, rz } = sections[i];
    const side = -Math.sign(turn);
    const offset = side * (halfWidth + 0.93);
    transform.position.set(x + offset * rx, 1.72, z + offset * rz);
    // View the back of the plane for the mirrored left-turn arrow.
    transform.rotation.y = Math.atan2(-rz, rx) - side * 0.53 + (side > 0 ? Math.PI : 0);
    transform.updateMatrix();
    markers.push(transform.matrix.clone());
  }
  const signs = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(2.4, 1.8),
    new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }), markers.length,
  );
  const posts = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.12, 1.2, 0.12),
    new THREE.MeshLambertMaterial({ color: 0x444455 }), markers.length,
  );
  markers.forEach((matrix, i) => {
    signs.setMatrixAt(i, matrix);
    transform.position.setFromMatrixPosition(matrix);
    transform.position.y = 0.48;
    transform.rotation.y = 0;
    transform.updateMatrix();
    posts.setMatrixAt(i, transform.matrix);
  });
  return [signs, posts];
}

function createGrid(track) {
  const ctx = drawingSurface(1024, 128);
  for (let i = 0; i < 32; i++) {
    for (let j = 0; j < 4; j++) {
      ctx.fillStyle = (i + j) % 2 ? '#f0eadf' : '#1c1d2a';
      ctx.fillRect(i * 32, j * 32, 32, 32);
    }
  }
  const map = new THREE.CanvasTexture(ctx.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const stripe = new THREE.Mesh(
    new THREE.PlaneGeometry(track.halfWidth * 1.72, track.halfWidth * 0.215),
    new THREE.MeshLambertMaterial({ map, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
  );
  const s = track.checkpoints[0];
  stripe.position.set(s.x, 0, s.z);
  stripe.rotation.set(-Math.PI / 2, Math.atan2(-s.rz, s.rx), 0, 'YXZ');
  return stripe;
}

export function createRoad(track, anisotropy) {
  const road = new THREE.Group();
  const width = track.halfWidth;
  const surface = sweep(track, [[-width, 0], [width, 0]]);
  road.add(new THREE.Mesh(surface, createAsphalt(anisotropy)));
  road.add(createRails(track), ...createTurnSigns(track), createGrid(track));
  return road;
}
