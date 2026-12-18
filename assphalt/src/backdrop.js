import * as THREE from 'three';
import { drawingSurface, randomSequence } from './textures.js';

const palettes = {
  day: ['#88b7cc', '#527e9b', '#446078', '#274358', '#173e38'],
  sunset: ['#dd7778', '#965478', '#5b3a63', '#30213f', '#191427'],
  night: ['#45265b', '#2b2050', '#17133b', '#0b0d22', '#070919'],
};

// A distant skyline on one transparent cylinder. The silhouette is generated
// once per lighting change, so even thousands of windows cost one draw call.
function paintSkyline(ctx, name) {
  const random = randomSequence(2512);
  const windowLight = randomSequence(4481);
  const colors = palettes[name];
  const width = ctx.canvas.width;
  ctx.clearRect(0, 0, width, ctx.canvas.height);
  ctx.save();
  ctx.translate(width / 2, 352);
  for (let layer = 0; layer < 3; layer++) {
    ctx.fillStyle = colors[layer];
    ctx.beginPath();
    ctx.moveTo(-2048, 32);
    for (let x = -2048; x <= 2048; x += 4) {
      const scale = Math.min(1, Math.abs(x - 245) / 630);
      const hills = 101 + 31 * Math.sin(x / 83 + layer * 3) +
        15 * Math.sin(x / 32 + layer) + 6 * Math.sin(x / 11) + random() * 5;
      ctx.lineTo(x, -(0.16 + scale) * hills * (1.1 - layer * 0.34));
    }
    ctx.lineTo(2048, 32);
    ctx.fill();
  }

  for (let layer = 0; layer < 3; layer++) {
    for (let x = -900; x < 710;) {
      const w = 6 + Math.floor(random() * 24);
      const cluster = Math.exp(-(((x + 205) / 167) ** 2)) +
        0.42 * Math.exp(-(((x - 574) / 116) ** 2));
      const h = Math.round(7 + 18 * random() + cluster * (52 + random() * 145) * (1 - layer * 0.39));
      const color = colors[layer + 1];
      ctx.fillStyle = color;
      ctx.fillRect(x, -h, w, h);
      ctx.fillRect(x + w * 0.26, -h - 4, w * 0.55, 5);
      if (h > 125) {
        ctx.fillRect(x + 3, -h - 25, 1.5, 27);
        ctx.fillRect(x + 2, -h - 6, w - 4, 7);
        ctx.fillStyle = '#ff6847';
        ctx.fillRect(x + 3, -h - 26, 2, 2);
      }
      ctx.fillStyle = name === 'night' ? '#6b63e52a' : '#ffc1a434';
      ctx.fillRect(x + w * 0.73, -h, w * 0.27, h);
      ctx.fillStyle = name === 'night' ? '#ffca78' : '#ffc18aa6';
      if (name !== 'day') {
        for (let y = -h + 4; y < 0; y += 5) {
          for (let k = 2; k < w - 2; k += 4) {
            if (windowLight() > (name === 'night' ? 0.7 : 0.9)) ctx.fillRect(x + k, y, 2, 1.5);
          }
        }
      } else {
        for (let y = -h + 4; y < 0; y += 5) ctx.fillRect(x, y, w * 0.72, 1);
      }
      x += w + Math.floor(random() * 8);
    }
  }
  const haze = ctx.createLinearGradient(0, -115, 0, 0);
  haze.addColorStop(0, 'transparent');
  haze.addColorStop(1, colors[0] + '77');
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = haze;
  ctx.fillRect(-2048, -115, width, 115);
  ctx.restore();
}

// Draw a bent trunk and arching, feathered fronds as a reusable tree cutout.
export function palmTexture(seed) {
  const ctx = drawingSurface(768, 1024);
  const random = randomSequence(seed);
  ctx.fillStyle = ctx.strokeStyle = 'white';
  ctx.beginPath();
  ctx.moveTo(302, 1024);
  ctx.quadraticCurveTo(370, 670, 377, 266);
  ctx.lineTo(391, 266);
  ctx.quadraticCurveTo(393, 667, 343, 1024);
  ctx.fill();
  ctx.translate(384, 272);
  ctx.scale(0.97, 0.95);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    for (let i = 0; i < 12; i++) {
      const angle = i * 0.21 - 1.28 + random() * 0.34;
      const length = (210 + random() * 175) * (1 - 0.28 * Math.abs(angle));
      const dx = Math.cos(angle) * length;
      const dy = Math.sin(angle) * length;
      const bend = 65 + random() * 102;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(dx / 2, dy / 2 - bend, dx, dy);
      ctx.stroke();
      for (let j = 1; j < 56; j++) {
        const t = j / 56;
        const x = dx * t;
        const y = dy * t - 2 * bend * t * (1 - t);
        const size = (0.3 + Math.sin(t * Math.PI)) * (36 + 58 * random());
        ctx.beginPath();
        ctx.moveTo(x - 5, y);
        ctx.quadraticCurveTo(x + 13, y + size * 0.28, x + size * t * 0.45, y + size);
        ctx.lineTo(x + 4, y);
        ctx.fill();
      }
    }
    ctx.restore();
  }
  return new THREE.CanvasTexture(ctx.canvas);
}

// Repeat each clump as an instance along the sides of the actual circuit.
function createFoliage({ sections, halfWidth }) {
  const random = randomSequence(618);
  const shrubs = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1),
    new THREE.MeshLambertMaterial({ flatShading: true }),
    sections.length * 4,
  );
  const transform = new THREE.Object3D();
  const tint = new THREE.Color();
  for (let i = 0; i < shrubs.count; i++) {
    const { x, z, rx, rz } = sections[Math.floor(i / 4)];
    const size = 0.5 + random() * 1.65;
    const offset = (i % 2 ? 1 : -1) * (halfWidth + 5 + random() * 7);
    transform.position.set(x + offset * rx, 0, z + offset * rz);
    transform.rotation.y = random() * Math.PI;
    transform.scale.set(2.6, size * 0.76, 3.2);
    transform.updateMatrix();
    shrubs.setMatrixAt(i, transform.matrix);
    shrubs.setColorAt(i, tint.setScalar(0.45 + random() * 0.55));
  }
  return shrubs;
}

function createPalms({ sections, halfWidth }) {
  const random = randomSequence(971);
  const transform = new THREE.Object3D();
  const geometry = new THREE.PlaneGeometry(0.75, 1);
  const trees = [[], [], []];
  for (const side of [-1, 1]) {
    for (let i = 7; i < sections.length; i += 3 + Math.floor(random() * 10)) {
      const { x, z, rx, rz } = sections[i];
      const offset = side * (halfWidth + 7.5 + random() * 5);
      const height = 6.5 + random() * 6;
      transform.position.set(x + rx * offset, height / 2 - 0.1, z + rz * offset);
      transform.rotation.y = Math.atan2(-rz, rx) - side * 0.55;
      transform.scale.set(height, height, 1);
      transform.updateMatrix();
      trees[Math.floor(random() * trees.length)].push(transform.matrix.clone());
    }
  }
  return [6123, 42, 958].map((seed, i) => {
    const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshBasicMaterial({
      map: palmTexture(seed), side: THREE.DoubleSide, alphaTest: 0.28, alphaToCoverage: true,
    }), trees[i].length);
    trees[i].forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
    return mesh;
  });
}

export function createSkyline() {
  const ctx = drawingSurface(4096, 384);
  const map = new THREE.CanvasTexture(ctx.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.repeat.x = -2;
  map.offset.x = 0.5;
  const city = new THREE.Mesh(
    new THREE.CylinderGeometry(760, 760, 218, 128, 1, true),
    new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, transparent: true, depthWrite: false }),
  );
  city.position.y = 91;
  city.setLighting = name => {
    paintSkyline(ctx, name);
    map.needsUpdate = true;
    return palettes[name][4];
  };
  return city;
}

export function createBackdrop(track) {
  const group = new THREE.Group();
  const city = createSkyline();
  const foliage = createFoliage(track);
  const palms = createPalms(track);
  group.add(city, foliage, ...palms);

  group.recenter = ({ x, z }) => city.position.set(x, 91, z);
  group.recenter(track.sections[0]);
  group.setLighting = name => {
    const tint = city.setLighting(name);
    foliage.material.color.set(tint);
    for (const tree of palms) tree.material.color.set(tint);
  };
  return group;
}
