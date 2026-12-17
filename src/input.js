const driveKeys = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyR', 'KeyQ', 'KeyE', 'ShiftLeft', 'ShiftRight', 'Space',
]);

export function bindDrivingKeys(reset, wake) {
  const held = new Set();
  let stuntPress;
  let paused = false;
  function clear() {
    held.clear();
    stuntPress = undefined;
  }
  window.addEventListener('keydown', event => {
    if (paused || !driveKeys.has(event.code) || event.ctrlKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    if (event.repeat) return;
    if (event.code === 'KeyR') {
      held.delete('Space');
      stuntPress = undefined;
      reset();
    } else {
      held.add(event.code);
      if (event.code === 'KeyQ') stuntPress = 'roll';
      if (event.code === 'KeyE') stuntPress = 'spin';
      wake();
    }
  });
  window.addEventListener('keyup', event => held.delete(event.code));
  window.addEventListener('blur', clear);
  document.addEventListener('visibilitychange', clear);

  return {
    setPaused(value) { paused = value; clear(); },
    // Preserve a quick tap even when key-up happens before the next physics tick.
    takeStuntPress() {
      const pressed = stuntPress;
      stuntPress = undefined;
      return pressed;
    },
    get stunt() { return held.has('KeyQ') ? 'roll' : held.has('KeyE') ? 'spin' : undefined; },
    get drift() { return held.has('ShiftLeft') || held.has('ShiftRight'); },
    get boost() { return held.has('Space'); },
    get forward() { return held.has('KeyW') || held.has('ArrowUp'); },
    get reverse() { return held.has('KeyS') || held.has('ArrowDown'); },
    get left() { return held.has('KeyA') || held.has('ArrowLeft'); },
    get right() { return held.has('KeyD') || held.has('ArrowRight'); },
  };
}
