import * as THREE from 'three';
import { drawingSurface, noiseTexture, randomSequence } from './textures.js';

// Paint and rubber scuffs are baked into the asphalt. The entire test area
// remains a single level plane at y = 0, with no road or collision geometry.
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
    ctx.fillStyle = '#cdc7b8';
    ctx.fillRect(3.52, -16, 0.16, 32);
    ctx.fillStyle = '#ffa02e';
    ctx.fillRect(3.84, -16, 0.32, 32);
    ctx.fillRect(4.29, -16, 0.075, 32);
    for (let z = -16; z < 16; z += 2) {
      ctx.fillStyle = '#aba8a1';
      ctx.beginPath();
      ctx.moveTo(4.7, z);
      ctx.lineTo(5.95, z + 0.88);
      ctx.lineTo(5.95, z + 1.26);
      ctx.lineTo(4.7, z + 0.38);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.fillStyle = '#adaaa3';
  for (let z = -15; z < 16; z += 8) ctx.fillRect(-0.085, z, 0.17, 2.5);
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

export function createGround(anisotropy) {
  const size = 640;
  const map = asphalt();
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.setScalar(size / 32);
  map.offset.setScalar(0.5);
  map.anisotropy = Math.min(anisotropy, 8);
  const bumpMap = noiseTexture(512);
  bumpMap.repeat.setScalar(size / 14);
  bumpMap.anisotropy = Math.min(anisotropy, 4);
  const material = new THREE.MeshPhongMaterial({
    map, bumpMap, bumpScale: 0.018, specularMap: bumpMap, specular: 0x838390, shininess: 36,
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(size, size), material);
  plane.rotation.x = -Math.PI / 2;
  return plane;
}
