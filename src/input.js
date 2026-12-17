const driveKeys = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyR', 'ShiftLeft', 'ShiftRight', 'Space',
]);

export function bindDrivingKeys(reset, wake) {
  const held = new Set();
  let paused = false;
  window.addEventListener('keydown', event => {
    if (paused || !driveKeys.has(event.code) || event.ctrlKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    if (event.repeat) return;
    if (event.code === 'KeyR') {
      held.delete('Space');
      reset();
    } else {
      held.add(event.code);
      wake();
    }
  });
  window.addEventListener('keyup', event => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());
  document.addEventListener('visibilitychange', () => held.clear());

  return {
    setPaused(value) { paused = value; held.clear(); },
    get drift() { return held.has('ShiftLeft') || held.has('ShiftRight'); },
    get boost() { return held.has('Space'); },
    get forward() { return held.has('KeyW') || held.has('ArrowUp'); },
    get reverse() { return held.has('KeyS') || held.has('ArrowDown'); },
    get left() { return held.has('KeyA') || held.has('ArrowLeft'); },
    get right() { return held.has('KeyD') || held.has('ArrowRight'); },
  };
}
