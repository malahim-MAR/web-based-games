import * as THREE from 'three';
import { createChaseCamera } from './camera.js';
import { createAsphalt, createGround } from './ground.js';
import { createSkybox } from './skybox.js';
import { createBackdrop } from './backdrop.js';
import { createLandscape } from './landscape.js';
import { createRoad } from './road.js';
import { createSkids } from './skids.js';
import { createStuntModels } from './stunt-models.js';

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

const daylight = {
  'red-mesa': {
    ...lighting.day, direction: [-0.77, 0.66, 0.39],
    ambient: 0xffd4c6, sunlight: 0xffedcf, intensity: 3.35,
    sky: [0xffdcad, 0x92cae0, 0x469bca, 0x175889],
  },
  'frost-ridge': {
    ...lighting.day, direction: [0.79, 0.56, 0.16],
    sunlight: 0xfffaff, ambient: 0xc8e4ff,
    sky: [0xe5f9ff, 0x9fd6ff, 0x3887d5, 0x12306a],
  },
};

// Only course-specific resources are replaced. Keep the renderer, car rigs,
// sky, and the large asphalt textures alive across switches.
function removeCourse(group, asphalt) {
  group.removeFromParent();
  const disposable = new Set();
  group.traverse(object => {
    if (object.isInstancedMesh) disposable.add(object);
    if (object.geometry) disposable.add(object.geometry);
    if (object.material && object.material !== asphalt) {
      disposable.add(object.material);
      if (object.material.map) disposable.add(object.material.map);
    }
  });
  for (const item of disposable) item.dispose();
}

export async function createScene(canvas, context, field, models, track) {
  const renderer = new THREE.WebGLRenderer({ canvas, context });
  const scene = new THREE.Scene();
  let chase, camera, course, background, stunts;
  const skids = createSkids();
  const sky = createSkybox();
  const asphalt = createAsphalt(renderer.capabilities.getMaxAnisotropy());
  const ground = createGround();
  const ambient = new THREE.HemisphereLight(0xffffff, 0x82748f, 1.65);
  const sun = new THREE.DirectionalLight();
  const cars = new THREE.Group();
  cars.add(...Object.values(models));
  function setRoles() {
    for (const racer of field.racers) models[racer.id].setRival(racer !== field.player);
  }
  setRoles();
  scene.add(sky, ground, skids, ambient, sun, cars);
  const reflections = new THREE.PMREMGenerator(renderer);
  let environment;
  let currentLighting;

  function buildCourse(nextTrack) {
    if (course) removeCourse(course, asphalt);
    track = nextTrack;
    const alpine = track.id === 'frost-ridge';
    const desert = track.id === 'red-mesa';
    ground.material.color.setHex(alpine ? 0xe0efff : desert ? 0xdd985e : 0x605745);
    asphalt.color.setHex(alpine ? 0xdcefff : desert ? 0xffe6d7 : 0xffffff);
    course = new THREE.Group();
    background = desert || alpine ? createLandscape(track) : createBackdrop(track);
    stunts = createStuntModels(track);
    course.add(background, createRoad(track, asphalt), stunts);
    scene.add(course);
    chase = createChaseCamera(track);
    camera = chase.camera;
    chase.reset(field.player.drive.body, field.player.drive.chassis);
    if (canvas.clientHeight) chase.resize(canvas.clientWidth, canvas.clientHeight);
    syncCars();
    stunts.sync(field.player);
    applyLighting(track.light);
  }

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
    stunts.sync(field.player);
    if (seconds > 0) {
      chase.update(drive.body, seconds, drive.slipAngle, drive.boosting);
      skids.updateMarks(drive);
    }
    background.recenter(models[id].position);
    renderer.render(scene, camera);
  }

  function applyLighting(name) {
    currentLighting = name;
    const preset = name === 'day' ? daylight[track.id] ?? lighting.day : lighting[name];
    sun.position.fromArray(preset.direction).multiplyScalar(100);
    sun.color.setHex(preset.sunlight);
    sun.intensity = preset.intensity;
    ambient.color.setHex(preset.ambient);
    ambient.groundColor.setHex(track.id === 'frost-ridge' ? 0x839dd0 : 0x82748f);
    // Keep the same shader variant on every circuit. Palm Bay's haze is
    // painted into the skyline, so its fog begins beyond the far plane.
    const clear = track.id === 'palm-bay';
    scene.fog = new THREE.Fog(preset.sky[0], clear ? 1800 : 40, clear ? 2200 : 680);
    sky.setLighting(name, preset);
    background.setLighting(name);

    // Capture the surroundings for the GLB's metallic paint.
    const car = models[field.player.id];
    cars.visible = stunts.visible = false;
    scene.environment = null;
    environment?.dispose();
    environment = reflections.fromScene(scene, 0, 0.1, camera.far, {
      size: 128, position: new THREE.Vector3(car.position.x, 1.2, car.position.z),
    });
    scene.environment = environment.texture;
    cars.visible = stunts.visible = true;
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

  buildCourse(track);
  // Finish compiling the GLB materials before the first driving input.
  await renderer.compileAsync(scene, camera);
  canvas.addEventListener('webglcontextrestored', () => setLighting(currentLighting));
  return {
    resize, setLighting, render,
    resetCamera(nextField = field, nextTrack = track) {
      field = nextField;
      setRoles();
      skids.clearMarks();
      if (nextTrack !== track) buildCourse(nextTrack);
      else chase.reset(field.player.drive.body, field.player.drive.chassis);
      render();
    },
  };
}
