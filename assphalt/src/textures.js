import * as THREE from 'three';

// Repeatable detail keeps the scene identical when changing light or reloading.
export function randomSequence(seed) {
  return () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function drawingSurface(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d');
}

export function noiseTexture(size) {
  const random = randomSequence(2243);
  const data = new Uint8Array(size * size);
  for (let i = 0; i < data.length; i++) data[i] = random() * 256;
  const texture = new THREE.DataTexture(data, size, size, THREE.RedFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.needsUpdate = true;
  return texture;
}
