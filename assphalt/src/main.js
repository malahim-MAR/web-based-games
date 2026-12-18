import './style.css';
import { createScene } from './scene.js';
import { getWebGLContext } from './environment.js';
import { bindSceneControls } from './scene-controls.js';
import {
  bindGarage, bindRaceControls, bindSoundControls, bindTracks,
  createMap, createStuntHud, createTiming, updateDrivingHud,
} from './ui.js';
import { createRaceAudio } from './audio.js';
import { createField } from './field.js';
import { bindDrivingKeys } from './input.js';
import { loadCar } from './car-model.js';
import { createCircuits } from './track.js';
import { cars } from './car-spec.js';

const canvas = document.querySelector('#view');
const context = getWebGLContext(canvas);

// Some browsers disallow local storage for standalone HTML. Keep session
// records in memory too, so switching cars always preserves a valid lap.
const records = new Map();
function bestTime(key) {
  if (!records.has(key)) {
    try {
      const time = Number(localStorage.getItem(key));
      if (Number.isFinite(time) && time > 0) records.set(key, time);
    } catch { /* Storage unavailable. */ }
  }
  return records.get(key) ?? null;
}

async function start() {
  let id = 'diablo';
  const models = Object.fromEntries(await Promise.all(
    Object.keys(cars).map(async key => [key, await loadCar(key)]),
  ));
  const tracks = createCircuits();
  let track = tracks[0];
  const recordKey = () => 'apex-rush:' + track.id + ':best:' + id;
  let field = createField(track, id, bestTime(recordKey()));
  const scene = await createScene(canvas, context, field, models, track);
  let updateMap = createMap(track);
  const updateStunts = createStuntHud();
  let updateTiming = createTiming(track);
  const sound = createRaceAudio();
  let paused = false;
  let previousTime;
  let frameId;
  let timeoutId;
  function updateHud(recovering = false) {
    updateMap(field);
    updateDrivingHud(field.player.drive);
    updateStunts(field.player, recovering);
    updateTiming(field.player.race, field.position);
  }
  updateHud();

  const input = bindDrivingKeys(() => {
    if (field.player.race.running) {
      field.recover();
      updateHud(true);
      scene.resetCamera();
    }
  }, () => {
    if (input.forward && field.player.race.phase === 'grid') begin();
  });
  const overlay = bindRaceControls(begin, restart, resetGrid);
  bindSoundControls(sound);
  overlay.grid();

  function begin() {
    if (paused || field.player.race.phase !== 'grid') return;
    field.start();
    sound.start(id);
    showSignal();
    wake();
  }

  function showSignal() {
    const { race } = field.player;
    overlay.signal(race.signal);
    sound.signal(race.signal);
  }

  function resetGrid() {
    stop();
    sound.stop();
    input.setPaused(paused);
    field = createField(track, id, bestTime(recordKey()));
    updateHud();
    scene.resetCamera(field, track);
    overlay.grid();
  }

  function restart() {
    resetGrid();
    begin();
  }

  function pause() {
    paused = true;
    input.setPaused(true);
    sound.pause(true);
    stop();
  }
  function resume() {
    paused = false;
    input.setPaused(false);
    sound.pause(document.hidden);
    wake();
  }
  bindGarage(id, next => {
    id = next;
    resetGrid();
  }, pause, resume, restart);
  const markLighting = bindSceneControls(name => {
    track.light = name;
    scene.setLighting(name);
  });
  bindTracks(tracks, next => {
    track = next;
    updateMap = createMap(track);
    updateTiming = createTiming(track);
    markLighting(track.light);
    resetGrid();
  }, pause, resume);
  window.addEventListener('resize', scene.resize);
  scene.resize();
  document.querySelector('#loading').hidden = true;

  function stop() {
    cancelAnimationFrame(frameId);
    clearTimeout(timeoutId);
    previousTime = undefined;
  }

  function wake() {
    const { race } = field.player;
    if (paused || previousTime !== undefined || document.hidden || race.phase === 'grid' || race.finished) return;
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
    const delta = (now - previousTime) / 1000;
    stop();
    if (paused || document.hidden) return;
    const { race, drive } = field.player;
    const signal = race.signal;
    const previousBest = race.bestLap;
    const lap = race.lap;
    const seconds = field.advance(delta, input);
    if (race.signal !== signal) showSignal();
    if (seconds > 0) {
      sound.update(drive, input, field.player.pickup);
      if (race.lap !== lap) sound.lap();
      if (race.bestLap !== previousBest) {
        records.set(recordKey(), race.bestLap);
        try { localStorage.setItem(recordKey(), String(race.bestLap)); } catch { /* Session only. */ }
      }
      updateHud();
      scene.render(seconds);
    }
    if (race.finished) {
      input.setPaused(true);
      sound.finish();
      overlay.finish(race, id, field.position);
      return;
    }
    previousTime = now;
    schedule();
  }

  document.addEventListener('visibilitychange', () => {
    sound.pause(document.hidden || paused);
    if (document.hidden) stop();
    else wake();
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
    showError('Could not load Palm Bay. Reload the page to try again.');
  });
} else {
  showError('This scene needs WebGL 2. Try a browser with hardware acceleration enabled.');
}
