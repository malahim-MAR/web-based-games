// Seconds per full turn. Reserve the last part of the arc for a level landing.
const turnTime = 0.76;
const fastestTurn = 0.56;
const landingTime = 0.1;
const reward = 0.30;

// Accelerate and brake over the first and last 15% of a rotation. Keep a
// steady angular velocity through the middle so the inverted pose is visible.
function rotation(t) {
  const ramp = 0.15;
  if (t < ramp) return t * t / (2 * ramp * (1 - ramp));
  if (t > 1 - ramp) return 1 - rotation(1 - t);
  return (t - ramp / 2) / (1 - ramp);
}

export function createStunts(jump, addNitro) {
  let active, queued, held, result;
  let elapsed = 0;
  let duration = 0;
  let angle = 0;
  let direction = 1;
  const completed = [];

  function tick(dt, input, turn) {
    const key = input.stunt;
    const pressed = input.takeStuntPress ? input.takeStuntPress() : (key !== held ? key : undefined);
    held = key;
    if (!jump.airTime) {
      // landing lasts for one draw frame, which can span multiple ticks.
      // Clear the completed turns immediately after paying out once.
      if (jump.landing && completed.length) {
        result = { moves: completed.slice(), gained: addNitro(reward * completed.length) };
      }
      completed.length = 0;
      active = undefined;
      queued = jump.approaching ? pressed ?? queued ?? key : undefined;
      return;
    }

    // Allow one buffered press during a turn. A held key only fires once.
    if (pressed) queued = pressed;
    if (!active && queued) {
      const available = jump.timeLeft - landingTime;
      if (available >= fastestTurn) {
        active = queued;
        duration = Math.min(turnTime, available);
        elapsed = 0;
        direction = Math.sign(turn) || (active === 'roll' ? 1 : -1);
      }
      queued = undefined;
    }
    if (!active) return;
    elapsed += dt;
    if (elapsed >= duration) {
      completed.push(active);
      active = undefined;
    }
  }

  return {
    tick,
    beginFrame() { result = undefined; },
    reset() {
      active = queued = held = result = undefined;
      completed.length = 0;
      elapsed = duration = angle = 0;
    },
    interpolate(blend, dt) {
      const t = active ? Math.max(0, elapsed - dt * (1 - blend)) / duration : 0;
      angle = direction * 2 * Math.PI * rotation(t);
    },
    get roll() { return active === 'roll' ? angle : 0; },
    get spin() { return active === 'spin' ? angle : 0; },
    get active() { return active; },
    get queued() { return queued; },
    get completed() { return completed; },
    get result() { return result; },
    get canStart() { return !active && jump.timeLeft >= fastestTurn + landingTime; },
  };
}
