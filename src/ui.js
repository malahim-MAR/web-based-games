import { formatTime } from './race.js';
import { cars } from './car-spec.js';

const speed = document.querySelector('#speed');
const controls = document.querySelector('.controls');
const drift = document.querySelector('#drift');
const meter = document.querySelector('#nitro');
const fill = document.querySelector('#nitro-fill');
const percent = document.querySelector('#nitro-percent');
const nitroState = document.querySelector('#nitro-state');

export function createMap({ sections }) {
  const map = document.querySelector('#course');
  const marker = document.querySelector('#driver');
  const rivals = document.querySelectorAll('#rivals circle');
  const xs = sections.map(s => s.x);
  const zs = sections.map(s => s.z);
  const left = Math.min(...xs) - 36;
  const top = Math.min(...zs) - 36;
  const width = Math.max(...xs) + 36 - left;
  const height = Math.max(...zs) + 36 - top;
  map.setAttribute('viewBox', [left, top, width, height].join(' '));
  const path = sections.map(s => Math.round(s.x) + ',' + Math.round(s.z)).join(' ');
  map.querySelector('path').setAttribute('d', 'M' + path + 'Z');
  map.removeAttribute('hidden');
  function move(dot, racer) {
    const { x, z } = racer.drive.body.interpolatedPosition;
    dot.setAttribute('cx', x);
    dot.setAttribute('cy', z);
  }
  return ({ player, opponents }) => {
    move(marker, player);
    opponents.forEach((racer, i) => {
      const dot = rivals[i];
      dot.style.display = racer.race.finished ? 'none' : '';
      move(dot, racer);
    });
  };
}

export function updateDrivingHud(drive) {
  drift.hidden = !drive.drifting;
  const kmh = Math.round(drive.speed * 3.6);
  const label = kmh < 0 ? `R ${-kmh}` : String(kmh);
  if (label !== speed.textContent) {
    speed.textContent = label;
    controls.classList.toggle('moving', kmh !== 0);
  }
  const charge = Math.ceil(drive.nitro * 100 - 1e-8);
  if (percent.textContent !== charge + '%') {
    percent.textContent = charge + '%';
    meter.setAttribute('aria-valuenow', String(charge));
    fill.style.transform = 'scaleX(' + charge / 100 + ')';
  }
  const state = drive.boosting ? 'Boost' : 'Nitro';
  if (nitroState.textContent !== state) {
    nitroState.textContent = state;
    document.body.classList.toggle('boosting', drive.boosting);
  }
}

export function createTiming(track) {
  const gate = document.querySelector('#next-gate');
  const checkpoint = document.querySelector('#checkpoint');
  const lap = document.querySelector('#lap');
  const place = document.querySelector('#place');
  const lapLabel = document.querySelector('#lap-label');
  const current = document.querySelector('#current-time');
  const best = document.querySelector('#best-time');
  const total = document.querySelector('#total-laps');
  const panel = document.querySelector('.timing');
  let previousGate, previousRace;
  function write(element, value) {
    if (element.textContent !== value) element.textContent = value;
  }
  return (race, position) => {
    write(place, String(position));
    const next = race.finished ? null : race.nextGate;
    if (next !== previousGate || race !== previousRace) {
      previousGate = next;
      previousRace = race;
      gate.style.display = next ? '' : 'none';
      if (next) {
        gate.setAttribute('cx', next.x);
        gate.setAttribute('cy', next.z);
      }
      panel.classList.toggle('finished', race.finished);
      write(lapLabel, race.finished ? 'Done' : 'Lap');
      write(total, String(race.totalLaps));
      write(lap, String(race.lap));
      write(checkpoint, (race.finished ? track.checkpoints.length - 1 : race.checkpoint) +
        ' / ' + (track.checkpoints.length - 1));
    }
    write(current, formatTime(race.lapTime));
    write(best, formatTime(race.bestLap));
  };
}

export function bindRaceControls(begin, restart, resetGrid) {
  const start = document.querySelector('#start-race');
  const signal = document.querySelector('#countdown');
  const results = document.querySelector('#results');
  const splits = document.querySelector('#splits');
  start.addEventListener('click', begin);
  document.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.repeat && !start.hidden &&
        !document.querySelector('dialog[open]') && event.target === document.body) begin();
  });
  document.querySelector('#again').addEventListener('click', restart);
  document.querySelector('#choose-next').addEventListener('click', () => {
    resetGrid();
    document.querySelector('#garage').click();
  });
  results.addEventListener('cancel', event => {
    event.preventDefault();
    resetGrid();
  });

  function showSignal(text) {
    signal.textContent = text;
    signal.classList.toggle('go', text === 'GO!');
    if (text && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      signal.animate([
        { opacity: 0, transform: 'skew(-10deg) scale(1.35)' },
        { opacity: 1, transform: 'skew(-10deg) scale(1)' },
      ], { duration: 190, easing: 'ease-out' });
    }
  }

  return {
    grid() {
      results.close();
      start.hidden = false;
      showSignal('');
    },
    signal(text) {
      start.hidden = true;
      showSignal(text);
    },
    finish(race, id, position) {
      document.body.classList.remove('boosting');
      document.querySelector('#result-car').textContent = cars[id].name;
      document.querySelector('#result-place').textContent = ['1st', '2nd', '3rd', '4th'][position - 1] + ' place';
      document.querySelector('#total-time').textContent = formatTime(race.totalTime);
      document.querySelector('#race-best').textContent = formatTime(race.raceBest);
      splits.replaceChildren();
      race.lapTimes.forEach((time, i) => {
        const row = document.createElement('li');
        row.classList.toggle('fastest', time === race.raceBest);
        const value = document.createElement('span');
        value.textContent = formatTime(time);
        row.append('Lap ' + (i + 1), value);
        splits.append(row);
      });
      results.showModal();
    },
  };
}

export function bindSoundControls(sound) {
  const button = document.querySelector('#sound');
  function refresh() {
    const label = sound.muted ? 'Unmute sound' : 'Mute sound';
    button.classList.toggle('muted', sound.muted);
    button.setAttribute('aria-label', label);
    button.title = label + ' (M)';
  }
  function toggle() {
    sound.toggle();
    refresh();
  }
  button.addEventListener('click', toggle);
  document.addEventListener('keydown', event => {
    if (event.code === 'KeyM' && !event.repeat && !event.metaKey && !event.ctrlKey && !event.altKey) toggle();
  });
  refresh();
}

export function bindGarage(initial, select, pause, resume, restart) {
  const dialog = document.querySelector('#picker');
  const list = document.querySelector('#cars');
  const name = document.querySelector('#car-name');
  let active = initial;
  for (const [id, spec] of Object.entries(cars)) {
    const button = document.createElement('button');
    const make = document.createElement('small');
    make.textContent = spec.make;
    button.append(make, spec.name);
    button.setAttribute('aria-pressed', String(id === active));
    button.addEventListener('click', () => {
      if (id !== active) {
        select(id);
        active = id;
        name.textContent = spec.name;
        for (const item of list.children) item.setAttribute('aria-pressed', String(item === button));
      }
      dialog.close();
    });
    list.append(button);
  }
  document.querySelector('#restart').addEventListener('click', restart);
  document.querySelector('#garage').addEventListener('click', () => {
    pause();
    dialog.showModal();
  });
  document.querySelector('#close-picker').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    resume();
    // Enter should start the new grid after a car swap.
    const start = document.querySelector('#start-race');
    if (!start.hidden) start.focus();
  });
}

export function bindSceneControls(setLighting) {
  const choices = document.querySelectorAll('[data-light]');
  for (const choice of choices) {
    choice.addEventListener('click', () => {
      if (choice.getAttribute('aria-pressed') === 'true') return;
      setLighting(choice.dataset.light);
      for (const button of choices) {
        button.setAttribute('aria-pressed', String(button === choice));
      }
    });
  }

  const fullscreen = document.querySelector('#fullscreen');
  const root = document.documentElement;
  function expand(on) {
    root.classList.toggle('expanded', on);
    fullscreen.title = on ? 'Restore view' : 'Expand view';
    fullscreen.setAttribute('aria-label', fullscreen.title);
  }

  fullscreen.hidden = false;
  fullscreen.addEventListener('click', async () => {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else if (root.classList.contains('expanded')) {
      expand(false);
    } else {
      // Keep a clean view even on browsers that reject native fullscreen.
      expand(true);
      if (document.fullscreenEnabled) await root.requestFullscreen().catch(() => {});
    }
  });
  document.addEventListener('fullscreenchange', () => expand(Boolean(document.fullscreenElement)));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !document.fullscreenElement) expand(false);
  });
}
