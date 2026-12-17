import { formatTime } from './race.js';
import { cars } from './car-spec.js';
import { drawTrackPreview } from './track-preview.js';

const speed = document.querySelector('#speed');
const controls = document.querySelector('.controls');
const drift = document.querySelector('#drift');
const meter = document.querySelector('#nitro');
const fill = document.querySelector('#nitro-fill');
const percent = document.querySelector('#nitro-percent');
const nitroState = document.querySelector('#nitro-state');

export function createMap({ sections, name, ramps }) {
  const map = document.querySelector('#course');
  document.title = 'Apex Rush · ' + name;
  for (const label of document.querySelectorAll('[data-track-name]')) label.textContent = name;
  map.setAttribute('aria-label', name + ' circuit map');
  document.querySelector('#view').setAttribute('aria-label', name + ' circuit');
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
  markRamps(ramps);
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

function markRamps(ramps) {
  const layer = document.querySelector('#ramp-markers');
  layer.replaceChildren();
  for (const ramp of ramps) {
    const arrow = document.createElementNS(layer.namespaceURI, 'path');
    const angle = Math.atan2(ramp.rz, ramp.rx) * 180 / Math.PI;
    arrow.setAttribute('d', 'M -19 15 L 0 -19 L 19 15');
    arrow.setAttribute('transform', `translate(${ramp.x} ${ramp.z}) rotate(${angle})`);
    layer.append(arrow);
  }
}

const tricks = { roll: 'Barrel roll', spin: 'Flat spin' };

function trickName([first, second]) {
  if (!second) return tricks[first];
  if (first === second) return tricks[first] + ' ×2';
  return first === 'roll' ? 'Roll + spin' : 'Spin + roll';
}

function nitroGain(amount) {
  return '+' + Math.ceil(amount * 100 - 1e-8) + '% Nitro';
}

export function createStuntHud() {
  const air = document.querySelector('#airtime');
  const time = air.querySelector('span');
  const pickup = document.querySelector('#pickup-notice');
  const hint = document.querySelector('#stunt-hint');
  const trick = document.querySelector('#trick');
  const name = document.querySelector('#trick-name');
  const angle = document.querySelector('#trick-angle');
  const reward = document.querySelector('#trick-reward');
  let airUntil = 0;
  let pickupUntil = 0;
  let trickUntil = 0;
  return ({ drive, race, pickup: gained }, recovering) => {
    if (!race.running || recovering) {
      airUntil = pickupUntil = trickUntil = 0;
      air.hidden = pickup.hidden = trick.hidden = hint.hidden = true;
      return;
    }
    const { airTime, landing, approaching } = drive.jump;
    const { active, completed, queued, result, canStart, roll, spin } = drive.stunts;
    hint.hidden = !(approaching || (canStart && !completed.length));
    if (!hint.hidden) hint.dataset.queued = queued ?? '';
    if (result) {
      trickUntil = race.totalTime + 1.6;
      name.textContent = trickName(result.moves);
      angle.hidden = true;
      reward.hidden = false;
      reward.textContent = result.gained > 0 ? nitroGain(result.gained) : 'Tank full';
      trick.classList.add('landed');
    } else if (active || completed.length) {
      trickUntil = 0;
      name.textContent = active ? trickName([...completed, active]) : trickName(completed);
      const degrees = active ? Math.floor(Math.abs(roll || spin) * 180 / Math.PI) : 360;
      angle.textContent = degrees + '°';
      angle.hidden = false;
      reward.hidden = true;
      trick.classList.remove('landed');
    }
    trick.hidden = !active && !completed.length && race.totalTime >= trickUntil;
    if (airTime || landing) {
      time.textContent = (airTime || landing).toFixed(2) + ' s';
      airUntil = race.totalTime + 0.65;
    }
    if (gained > 0) {
      pickup.textContent = nitroGain(gained);
      pickupUntil = race.totalTime + 0.85;
    }
    if ((gained > 0 || result?.gained) && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      meter.animate([{ boxShadow: '0 0 24px 6px #49eaff' }, { boxShadow: 'none' }], 480);
    }
    air.hidden = race.totalTime >= airUntil;
    pickup.hidden = race.totalTime >= pickupUntil;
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
  const tracks = document.querySelector('#track-select');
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
  document.querySelector('#choose-track-next').addEventListener('click', () => {
    resetGrid();
    tracks.click();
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
      tracks.hidden = start.hidden = false;
      showSignal('');
    },
    signal(text) {
      tracks.hidden = start.hidden = true;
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

function bindPicker(dialog, triggers, pause, resume) {
  for (const trigger of triggers) {
    trigger.addEventListener('click', () => {
      pause();
      dialog.showModal();
    });
  }
  dialog.querySelector('.picker-title button').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    resume();
    const start = document.querySelector('#start-race');
    if (!start.hidden) start.focus();
  });
}

export function bindTracks(tracks, select, pause, resume) {
  const dialog = document.querySelector('#track-picker');
  const list = document.querySelector('#tracks');
  let active = tracks[0];
  for (const track of tracks) {
    const button = document.createElement('button');
    const name = document.createElement('strong');
    const info = document.createElement('small');
    name.textContent = track.name;
    info.textContent = (track.length / 1000).toFixed(2) + ' km';
    button.append(drawTrackPreview(track), name, info);
    button.setAttribute('aria-pressed', String(track === active));
    button.addEventListener('click', () => {
      if (track !== active) {
        select(track);
        active = track;
        for (const item of list.children) item.setAttribute('aria-pressed', String(item === button));
      }
      dialog.close();
    });
    list.append(button);
  }
  bindPicker(dialog, document.querySelectorAll('#track-select, #track-location'), pause, resume);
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
  bindPicker(dialog, [document.querySelector('#garage')], pause, resume);
}

export function bindSceneControls(setLighting) {
  const choices = document.querySelectorAll('[data-light]');
  function markLighting(name) {
    for (const button of choices) {
      button.setAttribute('aria-pressed', String(button.dataset.light === name));
    }
  }
  for (const choice of choices) {
    choice.addEventListener('click', () => {
      if (choice.getAttribute('aria-pressed') === 'true') return;
      setLighting(choice.dataset.light);
      markLighting(choice.dataset.light);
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
  return markLighting;
}
