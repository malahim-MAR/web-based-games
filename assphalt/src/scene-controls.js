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
