import * as THREE from 'three';
import { createChaseCamera } from './camera.js';
import { createGround } from './ground.js';
import { createSkybox } from './skybox.js';
import { createBackdrop } from './backdrop.js';
import { createRoad } from './road.js';
import { createSkids } from './skids.js';

const lighting = {
  day: {
    direction: [0.28, 0.26, -1],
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
    direction: [0.24, 0.225, -1],
    sunlight: 0xa6c7ff, intensity: 1.8, ambient: 0x747ccd,
    sky: [0xf07877, 0x48367a, 0x161d51, 0x050a22],
    cloud: [0x0c1642, 0x593f80], glow: 0x829fff, radius: 0.034,
  },
};

export async function createScene(canvas, context, field, models, track) {
  const renderer = new THREE.WebGLRenderer({ canvas, context });
  const scene = new THREE.Scene();
  const chase = createChaseCamera(track);
  const { camera } = chase;
  chase.reset(field.player.drive.body, field.player.drive.chassis);
  const skids = createSkids();
  const sky = createSkybox();
  const background = createBackdrop(track);
  const road = createRoad(track, renderer.capabilities.getMaxAnisotropy());
  const ground = createGround();
  const ambient = new THREE.HemisphereLight(0xffffff, 0x82748f, 1.65);
  const sun = new THREE.DirectionalLight();
  const cars = new THREE.Group();
  cars.add(...Object.values(models));
  function setRoles() {
    for (const racer of field.racers) models[racer.id].setRival(racer !== field.player);
  }
  setRoles();
  scene.add(sky, background, ground, road, skids, ambient, sun, cars);
  const reflections = new THREE.PMREMGenerator(renderer);
  let environment;
  let currentLighting;

  function syncCars() {
    const origin = field.player.drive.body.interpolatedPosition;
    for (const racer of field.racers) {
      const car = models[racer.id];
      const position = racer.drive.body.interpolatedPosition;
      car.visible = !racer.retired && position.distanceSquared(origin) < 220 ** 2;
      if (car.visible) car.sync(racer.drive);
    }
  }

  function render(seconds = 0) {
    const { id, drive } = field.player;
    syncCars();
    if (seconds > 0) {
      chase.update(drive.body, seconds, drive.slipAngle, drive.boosting);
      skids.updateMarks(drive);
    }
    background.recenter(models[id].position);
    renderer.render(scene, camera);
  }

  function applyLighting(name) {
    currentLighting = name;
    const preset = lighting[name];
    sun.position.fromArray(preset.direction).multiplyScalar(100);
    sun.color.setHex(preset.sunlight);
    sun.intensity = preset.intensity;
    ambient.color.setHex(preset.ambient);
    sky.setLighting(name, preset);
    background.setLighting(name);

    // Capture Palm Bay for the GLB's metallic paint only when lighting changes.
    const car = models[field.player.id];
    cars.visible = false;
    scene.environment = null;
    environment?.dispose();
    environment = reflections.fromScene(scene, 0, 0.1, camera.far, {
      size: 128, position: new THREE.Vector3(car.position.x, 1.2, car.position.z),
    });
    scene.environment = environment.texture;
    cars.visible = true;
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    renderer.setDrawingBufferSize(width, height, Math.min(window.devicePixelRatio, 2));
    chase.resize(width, height);
    render();
  }

  function setLighting(name) {
    applyLighting(name);
    render();
  }

  syncCars();
  applyLighting('sunset');
  // Finish compiling the GLB materials before the first driving input.
  await renderer.compileAsync(scene, camera);
  canvas.addEventListener('webglcontextrestored', () => setLighting(currentLighting));
  return {
    resize, setLighting, render,
    resetCamera(nextField = field) {
      field = nextField;
      setRoles();
      const { drive } = field.player;
      chase.reset(drive.body, drive.chassis);
      skids.clearMarks();
      render();
    },
  };
}
