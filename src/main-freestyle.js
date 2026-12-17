import { PerspectiveCamera } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createEnvironment, getWebGLContext } from './environment.js';
import { bindSceneControls } from './scene-controls.js';
import { createWaterfront } from './waterfront.js';

const canvas = document.querySelector('#view');
const loading = document.querySelector('#loading');

function start(context) {
  const environment = createEnvironment(canvas, context);
  const { renderer, scene } = environment;
  const waterfront = createWaterfront(scene, renderer);
  const camera = new PerspectiveCamera(54, 1, 0.1, 1600);
  camera.position.set(0, 2.5, 0);

  // Keep the preview camera over the promenade while inspecting the sky.
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 2.62, -3);
  controls.enablePan = controls.enableZoom = false;
  controls.rotateSpeed = 0.32;
  controls.minPolarAngle = 1.26;
  controls.maxPolarAngle = 1.95;
  controls.minAzimuthAngle = -0.95;
  controls.maxAzimuthAngle = 0.95;
  controls.update();
  controls.saveState();

  // This scene is static between inputs. Redraw only when the view changes.
  function render() {
    renderer.render(scene, camera);
  }

  function updateCamera(width, height) {
    camera.aspect = width / height;
    camera.fov = camera.aspect < 1 ? 71 : 54;
    camera.updateProjectionMatrix();
  }

  let lighting = 'sunset';
  function setLighting(name) {
    lighting = name;
    environment.setLighting(name);
    waterfront.setLighting(name);
    render();
  }

  environment.resize(updateCamera);
  setLighting(lighting);
  bindSceneControls(setLighting);
  controls.addEventListener('change', render);
  canvas.addEventListener('dblclick', () => controls.reset());
  canvas.addEventListener('webglcontextrestored', () => setLighting(lighting));
  window.addEventListener('resize', () => {
    environment.resize(updateCamera);
    render();
  });
  document.querySelector('footer').hidden = false;
  loading.hidden = true;
}

function showError(message) {
  loading.hidden = true;
  const error = document.querySelector('#error');
  error.textContent = message;
  error.hidden = false;
}

const context = getWebGLContext(canvas);
if (context) {
  try {
    start(context);
  } catch (error) {
    console.error(error);
    showError('Could not load Freestyle. Reload the page to try again.');
  }
} else {
  showError('This scene needs WebGL 2. Try a browser with hardware acceleration enabled.');
}
