import * as THREE from 'three';
import { randomSequence } from './textures.js';

// Bucket the roadside props by geometry. Different sizes and colours still
// share one draw call for every tree crown, trunk, rock or cactus segment.
function instances(group) {
  const batches = new Map();
  const transform = new THREE.Object3D();
  const material = new THREE.MeshLambertMaterial({ flatShading: true, vertexColors: true });
  const plain = new THREE.MeshLambertMaterial({ flatShading: true });
  function add(geometry, color, x, y, z, width, height, depth, yaw = 0, tilt = 0) {
    if (!batches.has(geometry)) batches.set(geometry, []);
    transform.position.set(x, y, z);
    transform.rotation.set(0, yaw, tilt, 'YXZ');
    transform.scale.set(width, height, depth);
    transform.updateMatrix();
    batches.get(geometry).push({ matrix: transform.matrix.clone(), color: new THREE.Color(color) });
  }
  function finish() {
    for (const [geometry, items] of batches) {
      const mesh = new THREE.InstancedMesh(geometry, geometry.attributes.color ? material : plain, items.length);
      items.forEach(({ matrix, color }, i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, color);
      });
      group.add(mesh);
    }
  }
  return { add, finish };
}

function faces() {
  const vertices = [];
  const colors = [];
  const tint = new THREE.Color();
  function triangle(a, b, c, color) {
    vertices.push(...a, ...b, ...c);
    tint.set(color);
    for (let i = 0; i < 3; i++) colors.push(tint.r, tint.g, tint.b);
  }
  function build() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    return geometry;
  }
  return { triangle, build };
}

// A continuous ring of ridges, with a craggy summit above each valley.
function peaks(snow) {
  const random = randomSequence(824);
  const { triangle, build } = faces();
  const columns = 420;
  const rows = 9;
  const ring = [];
  for (let i = 0; i < columns; i++) {
    const a = i * 2 * Math.PI / columns;
    const rise = 0.27 + 0.085 * Math.sin(7 * a - 0.8) + 0.054 * Math.sin(16 * a + 3) +
      0.03 * Math.sin(28 * a) + random() * 0.032;
    const ridge = random() * 42 + 25 * Math.sin(a * 32);
    const points = [];
    for (let j = 0; j <= rows; j++) {
      const t = j / rows;
      const angle = a + 0.038 * (1 - t) * Math.sin(9 * a) + random() * 0.003;
      const distance = 254 + 176 * t + ridge * (1 - t * 0.65);
      const height = (snow ? 374 : 200) * rise * t - 5 + (random() - 0.5) * 7;
      points.push([Math.sin(angle) * distance, height, -Math.cos(angle) * distance]);
    }
    ring.push(points);
  }
  for (let i = 0; i < columns; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % columns];
    for (let j = 0; j < rows; j++) {
      const ice = j > 5 + random() * 2 || (j > 2 && b[j][1] > a[j][1] - 1);
      const color = snow ? (ice ? 0xeef8ff : 0x627ba0) : 0xbd5945;
      triangle(a[j], b[j], a[j + 1], color);
      triangle(a[j + 1], b[j], b[j + 1], color);
    }
  }
  return new THREE.Mesh(build(), new THREE.MeshLambertMaterial({ vertexColors: true }));
}

// Successive ledges share a weathered outline, giving the rock a horizontal
// grain even where the cliffs taper to narrow spires.
function sandstone(random) {
  const { triangle, build } = faces();
  const layers = [
    [-0.08, 1, 0x9f4931], [0.13, 0.78, 0xe48650], [0.19, 0.67, 0xbc5631],
    [0.22, 0.65, 0xef9258], [0.24, 0.61, 0xa54228], [0.45, 0.58, 0xcf6233],
    [0.51, 0.54, 0xe58147], [0.54, 0.47, 0xf69b5f], [0.56, 0.46, 0x96351d],
    [0.76, 0.44, 0xb94e2d], [0.81, 0.43, 0xd56b37], [0.88, 0.42, 0xc45626],
    [0.91, 0.46, 0x90331e], [0.98, 0.45, 0xe37c41], [1, 0.39, 0xfaa266],
  ];
  const outline = Array.from({ length: 15 }, (_, i) => {
    const a = i * Math.PI * 2 / 15;
    const r = 0.78 + random() * 0.22;
    return [Math.sin(a) * r, random() * 0.045, Math.cos(a) * r];
  });
  let prior;
  for (const [height, size, color] of layers) {
    const ring = outline.map(([x, y, z]) => {
      const r = size + random() * 0.018;
      return [x * r, y + height, z * r];
    });
    if (prior) for (let i = 0; i < ring.length; i++) {
      const next = (i + 1) % ring.length;
      triangle(prior[i], prior[next], ring[i], color);
      triangle(ring[i], prior[next], ring[next], color);
    }
    prior = ring;
  }
  for (let i = 0; i < prior.length; i++) {
    triangle(prior[i], prior[(i + 1) % prior.length], [0, 1, 0], 0xfba368);
  }
  return build();
}

function arch(random) {
  const { triangle, build } = faces();
  const bands = [0xa64125, 0xc8592b, 0xe8793c, 0xa13f22, 0xd46130, 0xf38d50];
  let previous;
  for (let x = -24; x <= 24; x += 2) {
    const bottom = 17 - 12 * (x / 24) ** 4 + random() * 1.4;
    const top = 25 + Math.cos(x / 6) * 1.7 + random() * 0.85;
    const front = [];
    const back = [];
    for (const fraction of [0, 0.24, 0.52, 0.6, 0.67, 0.92, 1]) {
      const y = bottom + fraction * (top - bottom);
      const width = 4 + random() + fraction * 1.2;
      front.push([x, y, width]);
      back.push([x, y, -width]);
    }
    if (previous) {
      for (let i = 0; i < bands.length; i++) {
        triangle(previous.front[i], front[i], front[i + 1], bands[i]);
        triangle(previous.front[i], front[i + 1], previous.front[i + 1], bands[i]);
        triangle(previous.back[i], back[i + 1], back[i], bands[i]);
        triangle(previous.back[i], previous.back[i + 1], back[i + 1], bands[i]);
      }
      triangle(previous.front[0], back[0], front[0], 0x783622);
      triangle(previous.front[0], previous.back[0], back[0], 0x783622);
    }
    previous = { front, back };
  }
  return build();
}

function desert(track, add, random, trunk) {
  const towers = [sandstone(random), sandstone(random), sandstone(random)];
  const { sections, halfWidth } = track;
  for (let i = 0; i < sections.length; i += 8) {
    const s = sections[i];
    const side = random() < 0.5 ? -1 : 1;
    const distance = side * (32 + random() * 96);
    const x = s.x + distance * s.rx;
    const z = s.z + distance * s.rz;
    const clearance = Math.abs(track.project({ x, z }).offset) - halfWidth - 4;
    const radius = Math.min(clearance, 14 + random() * 51);
    if (radius < 9) continue;
    const height = (0.42 + random() * 1.3) * radius;
    add(towers[i % 3], 0xffffff, x, 0, z, radius, height, radius * 0.85, random() * Math.PI);
  }
  // A sandstone arch spans the long starting straight, well above the camera.
  for (const side of [-1, 1]) {
    add(towers[1], 0xffdfbc, side * 25, 0, -81, 15, 30, 15);
    add(towers[2], 0xffffff, side * 32, 0, -87, 18, side > 0 ? 39 : 26, 22);
  }
  add(arch(random), 0xffffff, 0, 0, -81, 1, 1, 1);
  for (let i = 0; i < sections.length; i += 4) {
    const s = sections[i];
    const offset = (random() > 0.5 ? 1 : -1) * (halfWidth + 3 + random() * 11);
    const x = s.x + offset * s.rx;
    const z = s.z + offset * s.rz;
    const h = 2.4 + random() * 3.8;
    const color = random() > 0.5 ? 0x587448 : 0x41624b;
    const yaw = Math.atan2(-s.rz, s.rx) + (random() - 0.5) * 1.4;
    add(trunk, color, x, h * 0.48, z, 0.075 * h, h, 0.075 * h);
    for (const sign of [-1, 1]) {
      const reach = h * (0.1 + random() * 0.08);
      const dx = Math.cos(yaw) * sign * reach;
      const dz = -Math.sin(yaw) * sign * reach;
      const y = h * (0.28 + random() * 0.3);
      add(trunk, color, x + dx / 2, y, z + dz / 2, h * 0.05, reach, h * 0.05, yaw, Math.PI / 2);
      add(trunk, color, x + dx, y + h * 0.11, z + dz, h * 0.05, h * 0.27, h * 0.05);
    }
  }
}

function alpine(track, add, random, rock, trunk) {
  const cone = new THREE.ConeGeometry(1, 1, 7);
  for (const side of [-1, 1]) {
    for (let i = 0; i < track.sections.length; i += 2) {
      const s = track.sections[i];
      const offset = side * (track.halfWidth + 6 + random() * 33);
      const x = s.x + offset * s.rx;
      const z = s.z + offset * s.rz;
      const h = 5 + random() * 11;
      const green = random() > 0.5 ? 0x103944 : 0x195050;
      add(trunk, 0x443b3b, x, h * 0.2, z, h * 0.032, h * 0.44, h * 0.032);
      for (let j = 0; j < 3; j++) {
        const r = h * (0.22 - j * 0.05);
        const y = h * (0.36 + j * 0.2);
        add(cone, green, x, y, z, r, h * 0.49, r, j);
        add(cone, 0xe2f3ff, x, y + h * 0.061, z, r * 0.91, h * 0.4, r * 0.91, j, 0.017);
      }
      if (i % 8 === 0) {
        add(rock, 0xa2b8d1, x, 0, z, 4, random() * 5, 4, random());
      }
    }
  }
  // A pair of lift lines and red gondolas cross above the opening bends.
  const box = new THREE.BoxGeometry();
  for (const z of [-52, -60]) {
    add(box, 0x23374f, 0, 17, z, 128, 0.12, 0.12, 0, 0.1);
    for (let x = z === -52 ? -46 : -56; x < 60; x += 26) {
      const y = 17 + x * 0.1;
      add(trunk, 0x202842, x, y - 0.9, z, 0.14, 1.9, 0.14);
      add(box, 0xe52629, x, y - 2.65, z, 3.2, 2.4, 2.1);
      add(box, 0x12233e, x, y - 2.22, z, 3.25, 1.1, 2.14);
      add(box, 0xf74229, x, y - 2.22, z, 0.12, 1.12, 2.16);
      add(box, 0xf9ffff, x, y - 1.51, z, 3.34, 0.16, 2.26);
    }
  }
  for (const x of [-33, 37]) {
    const h = 17 + 0.1 * x;
    add(trunk, 0x546475, x, h / 2, -56, 1, h, 1);
    add(box, 0x273546, x, h, -56, 1.1, 0.8, 11);
  }
}

export function createLandscape(track) {
  const snow = track.id === 'frost-ridge';
  const group = new THREE.Group();
  const random = randomSequence(snow ? 179 : 361);
  const { add, finish } = instances(group);
  const rock = new THREE.IcosahedronGeometry(1);
  const trunk = new THREE.CylinderGeometry(0.45, 0.5, 1, 7);
  if (snow) alpine(track, add, random, rock, trunk);
  else desert(track, add, random, trunk);
  for (const { x, z, rx, rz } of track.sections) {
    for (const side of [-1, 1]) {
      const d = side * (track.halfWidth + 3 + 4 * random());
      const size = random() * (snow ? 2.6 : 1.9);
      const color = snow ? 0xe2efff : random() > 0.25 ? 0xbf6339 : 0x928245;
      add(rock, color, x + rx * d, -0.12, z + rz * d, 2.3, size, 2.5, random());
    }
  }
  finish();
  const horizon = peaks(snow);
  group.add(horizon);
  group.recenter = ({ x, z }) => horizon.position.set(x, 0, z);
  group.setLighting = name => {
    horizon.material.color.setHex(name === 'night' ? 0x7582ad : 0xffffff);
  };
  return group;
}
