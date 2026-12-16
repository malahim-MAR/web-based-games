import './style.css';
import { createScene } from './scene.js';
import { bindSceneControls } from './ui.js';

const canvas = document.querySelector('#view');
const context = canvas.getContext('webgl2', { antialias: true, alpha: false });

if (context) {
  const scene = createScene(canvas, context);
  bindSceneControls(scene.setLighting);
  window.addEventListener('resize', scene.resize);
  canvas.addEventListener('webglcontextrestored', scene.render);
  scene.resize();
} else {
  document.querySelector('#error').hidden = false;
  document.querySelector('footer').hidden = true;
}
