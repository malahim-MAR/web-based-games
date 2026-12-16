const driveKeys = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyR',
]);

export function bindDrivingKeys(reset, wake) {
  const held = new Set();
  window.addEventListener('keydown', event => {
    if (!driveKeys.has(event.code) || event.ctrlKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    if (event.code === 'KeyR') {
      if (!event.repeat) reset();
    } else {
      held.add(event.code);
      if (!event.repeat) wake();
    }
  });
  window.addEventListener('keyup', event => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());
  document.addEventListener('visibilitychange', () => held.clear());

  return {
    get forward() { return held.has('KeyW') || held.has('ArrowUp'); },
    get reverse() { return held.has('KeyS') || held.has('ArrowDown'); },
    get left() { return held.has('KeyA') || held.has('ArrowLeft'); },
    get right() { return held.has('KeyD') || held.has('ArrowRight'); },
  };
}
