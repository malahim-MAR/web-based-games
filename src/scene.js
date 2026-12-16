import * as THREE from 'three';
import { createCamera, frameCamera } from './camera.js';
import { createGround } from './ground.js';
import { createSkybox } from './skybox.js';
import { createBackdrop } from './backdrop.js';

const lighting = {
  day: {
    direction: [0.28, 0.37, -1],
    sunlight: 0xfff3d9, intensity: 3.6, ambient: 0xd6edff,
    sky: [0xfff9de, 0x98e2ff, 0x3da6ee, 0x0b478b],
    cloud: [0xaccde7, 0xffffff], glow: 0xb3afa0, radius: 0.037,
  },
  sunset: {
    direction: [0.25, 0.115, -1],
    sunlight: 0xffa45e, intensity: 5.6, ambient: 0xe1c6fa,
    sky: [0xffae49, 0xff7762, 0x8c4997, 0x242764],
    cloud: [0x653c81, 0xffac79], glow: 0xffab36, radius: 0.061,
  },
  night: {
    direction: [0.24, 0.31, -1],
    sunlight: 0xa6c7ff, intensity: 1.8, ambient: 0x747ccd,
    sky: [0xf07877, 0x48367a, 0x161d51, 0x050a22],
    cloud: [0x0c1642, 0x593f80], glow: 0x829fff, radius: 0.034,
  },
};

export function createScene(canvas, context) {
  const renderer = new THREE.WebGLRenderer({ canvas, context });
  const scene = new THREE.Scene();
  const camera = createCamera();
  const sky = createSkybox();
  const background = createBackdrop();
  const ground = createGround(renderer.capabilities.getMaxAnisotropy());
  const ambient = new THREE.HemisphereLight(0xffffff, 0x82748f, 1.65);
  const sun = new THREE.DirectionalLight();
  scene.add(sky, background, ground, ambient, sun);

  // Static preview. Only redraw when something actually changes.
  function render() {
    renderer.render(scene, camera);
  }

  function applyLighting(name) {
    const preset = lighting[name];
    sun.position.fromArray(preset.direction).multiplyScalar(100);
    sun.color.setHex(preset.sunlight);
    sun.intensity = preset.intensity;
    ambient.color.setHex(preset.ambient);
    sky.setLighting(name, preset);
    background.setLighting(name);
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    renderer.setDrawingBufferSize(width, height, Math.min(window.devicePixelRatio, 2));
    frameCamera(camera, width, height);
    render();
  }

  function setLighting(name) {
    applyLighting(name);
    render();
  }

  applyLighting('sunset');
  return { resize, setLighting, render };
}
