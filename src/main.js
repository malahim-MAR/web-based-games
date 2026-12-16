import './style.css';
import { createScene } from './scene.js';
import { bindSceneControls, createMap, updateSpeed } from './ui.js';
import { createTestDrive } from './vehicle.js';
import { bindDrivingKeys } from './input.js';
import { loadCar } from './car-model.js';
import { createTrack } from './track.js';

const canvas = document.querySelector('#view');
const context = canvas.getContext('webgl2', { antialias: true, alpha: false });

async function start() {
  const car = await loadCar();
  const track = createTrack();
  const drive = createTestDrive(track);
  const scene = await createScene(canvas, context, drive, car, track);
  const updateMap = createMap(track);
  updateMap(drive.body.position);
  const input = bindDrivingKeys(() => {
    drive.reset();
    updateMap(drive.body.position);
    updateSpeed(0);
    scene.resetCamera();
  }, wake);
  bindSceneControls(scene.setLighting);
  window.addEventListener('resize', scene.resize);
  scene.resize();
  document.querySelector('#loading').hidden = true;

  let previousTime;
  let frameId;
  let timeoutId;

  function stop() {
    cancelAnimationFrame(frameId);
    clearTimeout(timeoutId);
    previousTime = undefined;
  }

  function wake() {
    if (previousTime !== undefined || document.hidden) return;
    previousTime = performance.now();
    schedule();
  }

  function schedule() {
    frameId = requestAnimationFrame(frame);
    // Some embedded browsers throttle even a focused game to one frame per
    // second. Race the next repaint with a timeout only while driving.
    timeoutId = setTimeout(frame, 40);
  }

  function frame() {
    const now = performance.now();
    const seconds = Math.min((now - previousTime) / 1000, 0.1);
    stop();
    if (document.hidden) return;
    drive.advance(seconds, input);
    updateMap(drive.body.interpolatedPosition);
    scene.render(seconds);
    updateSpeed(drive.speed);
    if (input.forward || input.reverse || input.left || input.right || drive.isMoving || scene.isSettling) {
      previousTime = now;
      schedule();
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else if (drive.isMoving || scene.isSettling) wake();
  });
}

function showError(message) {
  document.querySelector('#loading').hidden = true;
  const error = document.querySelector('#error');
  error.textContent = message;
  error.hidden = false;
  document.querySelector('footer').hidden = true;
}

if (context) {
  start().catch(error => {
    console.error(error);
    showError('Could not load the Diablo GT driving test. Reload the page to try again.');
  });
} else {
  showError('This scene needs WebGL 2. Try a browser with hardware acceleration enabled.');
}
