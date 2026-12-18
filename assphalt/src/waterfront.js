import * as THREE from 'three';
import { createSkyline, palmTexture } from './backdrop.js';
import { drawingSurface, noiseTexture } from './textures.js';

// A small, stationary foreground for the scene preview. The promenade
// surface uses the game's conventions of metres and Y = 0.
function createPromenade() {
  const ctx = drawingSurface(256, 256);
  ctx.fillStyle = '#282536';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#777180';
  ctx.fillRect(1, 1, 254, 254);
  const map = new THREE.CanvasTexture(ctx.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(40, 12);
  const deck = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 18),
    new THREE.MeshPhongMaterial({ map, specular: 0x434052, shininess: 28 }),
  );
  deck.rotation.x = -Math.PI / 2;
  return deck;
}

export function createWaterfront(scene, renderer) {
  const skyline = createSkyline();
  const geometry = new THREE.PlaneGeometry(0.75, 1);
  const palms = [
    [-6.2, -8.5, 7.8, 6123], [-7, -7, 6, 42],
    [5.6, -8.6, 6.4, 958], [6.9, -7.4, 8.8, 42],
  ].map(([x, z, height, seed]) => {
    const palm = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      map: palmTexture(seed), side: THREE.DoubleSide, alphaTest: 0.28, alphaToCoverage: true,
    }));
    palm.position.set(x, height / 2, z);
    palm.scale.setScalar(height);
    palm.rotation.y = Math.atan2(-x, -z);
    return palm;
  });

  const reflections = new THREE.WebGLCubeRenderTarget(512);
  const probe = new THREE.CubeCamera(0.1, 1600, reflections);
  probe.position.set(0, 0, -10);
  const ripples = noiseTexture(256);
  ripples.repeat.set(40, 110);
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(1800, 1800),
    new THREE.MeshPhongMaterial({
      color: 0x192344, envMap: reflections.texture, combine: THREE.MixOperation,
      reflectivity: 0.64, bumpMap: ripples, bumpScale: 0.15, specular: 0x665e6a, shininess: 120,
    }),
  );
  water.position.y = -0.6;
  water.rotation.x = -Math.PI / 2;
  scene.add(skyline, water, createPromenade(), ...palms);

  return {
    setLighting(name) {
      const tint = skyline.setLighting(name);
      for (const palm of palms) palm.material.color.set(tint);
      // The distant skyline and sky change only with the lighting preset.
      water.visible = false;
      probe.update(renderer, scene);
      water.visible = true;
    },
  };
}
