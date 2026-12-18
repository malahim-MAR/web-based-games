import * as THREE from 'three';
import { drawingSurface, noiseTexture, randomSequence } from './textures.js';

// The centre 16 m of the tile spans the road. U goes from left to right,
// and V repeats along the circuit once per 32 metres.
function asphalt() {
  const ctx = drawingSurface(2048, 2048);
  const random = randomSequence(613);
  ctx.translate(1024, 1024);
  ctx.scale(64, 64);
  ctx.fillStyle = '#454654';
  ctx.fillRect(-16, -16, 32, 32);
  for (let i = 0; i < 3600; i++) {
    ctx.fillStyle = random() > 0.5 ? '#1b1a2508' : '#8e889307';
    ctx.beginPath();
    ctx.ellipse(random() * 32 - 16, random() * 32 - 16, random() * 0.7, random() * 1.1, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    ctx.fillStyle = '#dedbcd';
    ctx.fillRect(6.34, -16, 0.16, 32);
    ctx.fillStyle = '#ffa02e';
    ctx.fillRect(6.65, -16, 0.09, 32);
    ctx.fillStyle = '#292a35';
    ctx.fillRect(6.88, -16, 1.3, 32);
    for (let z = -16; z < 16; z += 2) {
      ctx.fillStyle = z % 4 ? '#f14c24' : '#e6e1d3';
      ctx.fillRect(6.94, z, 0.94, 1.99);
    }
    ctx.fillStyle = '#10112250';
    ctx.fillRect(7.52, -16, 0.48, 32);
    ctx.restore();
  }

  // Four 3.2 m lanes between the solid edge lines. Paint the two centre
  // stripes together so all four rows of dashes repeat through the UV seam.
  for (let z = -15; z < 16; z += 8) {
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#f2efe2';
      ctx.fillRect(side * 3.2 - 0.09, z, 0.18, 3.8);
      ctx.fillStyle = '#ffca57';
      ctx.fillRect(side * 0.15 - 0.065, z, 0.13, 3.8);
    }
  }
  for (const [x, z, r, start, end] of [
    [-11, 7, 11.5, -1.55, 0.2], [-10, 6, 11, -1.54, 0.4],
    [9, 8, 11.5, 3.4, 4.7],
  ]) {
    for (const offset of [-0.8, 0.8]) {
      for (let i = 0; i < 16; i++) {
        ctx.beginPath();
        ctx.arc(x, z, r + offset + i * 0.016, start, end);
        ctx.lineWidth = 0.021;
        ctx.strokeStyle = `rgba(9, 8, 16, ${0.15 + random() * 0.29})`;
        ctx.stroke();
      }
    }
  }

  const pixels = ctx.getImageData(0, 0, 2048, 2048);
  const data = pixels.data;
  for (let i = 0; i < data.length; i += 4) {
    const grain = (random() + random() - 1) * 46;
    const wear = data[i] > 100 && random() < 0.16 ? 0.4 : 1;
    for (let c = i; c < i + 3; c++) data[c] = data[c] * wear + grain;
  }
  ctx.putImageData(pixels, 0, 0);
  return new THREE.CanvasTexture(ctx.canvas);
}

export function createAsphalt(anisotropy) {
  const map = asphalt();
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.x = 0.5;
  map.offset.x = 0.25;
  map.anisotropy = Math.min(anisotropy, 8);
  const bumpMap = noiseTexture(512);
  bumpMap.repeat.y = 2;
  bumpMap.anisotropy = Math.min(anisotropy, 4);
  return new THREE.MeshPhongMaterial({
    map, bumpMap, bumpScale: 0.018, specularMap: bumpMap, specular: 0x838390, shininess: 36,
  });
}

export function createGround() {
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(3200, 3200),
    new THREE.MeshLambertMaterial({ color: 0x605745 }),
  );
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = -0.09;
  return plane;
}
