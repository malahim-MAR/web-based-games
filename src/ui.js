const speed = document.querySelector('#speed');
const controls = document.querySelector('.controls');

export function createMap({ sections }) {
  const map = document.querySelector('#course');
  const marker = document.querySelector('#driver');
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
  return ({ x, z }) => {
    marker.setAttribute('cx', x);
    marker.setAttribute('cy', z);
  };
}

export function updateSpeed(metresPerSecond) {
  const kmh = Math.round(metresPerSecond * 3.6);
  const label = kmh < 0 ? `R ${-kmh}` : String(kmh);
  if (label !== speed.textContent) {
    speed.textContent = label;
    controls.classList.toggle('moving', kmh !== 0);
  }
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
