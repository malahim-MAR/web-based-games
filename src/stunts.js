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

export const stuntTypes = ['roll', 'spin', 'front', 'back'];

export function createStunts(jump, addNitro, chassis) {
  let active, queued, held, result;
  let elapsed = 0;
  let duration = 0;
  let angle = 0;
  let direction = 1;
  const completed = [];
  // The bumpers sweep a much larger circle than the roof in a barrel roll.
  // Check both ends of the steep part of a flip against the ballistic arc.
  const flipClearance = (chassis.front + chassis.rear) / 2 + 0.18 - chassis.rideHeight - 0.26;

  function flipDuration() {
    const seconds = Math.min(turnTime, jump.timeLeft - 0.21);
    if (seconds < fastestTurn || jump.clearanceAt(seconds * 0.2) < flipClearance ||
        jump.clearanceAt(seconds * 0.8) < flipClearance) return 0;
    return seconds;
  }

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
      const flip = queued === 'front' || queued === 'back';
      const available = flip ? flipDuration() : jump.timeLeft - landingTime;
      if (available >= fastestTurn) {
        active = queued;
        duration = Math.min(turnTime, available);
        elapsed = 0;
        direction = flip ? (active === 'front' ? -1 : 1) : Math.sign(turn) || (active === 'roll' ? 1 : -1);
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
    get flip() { return active === 'front' || active === 'back' ? angle : 0; },
    get angle() { return angle; },
    get active() { return active; },
    get queued() { return queued; },
    get completed() { return completed; },
    get result() { return result; },
    get canStart() { return !active && jump.timeLeft >= fastestTurn + landingTime; },
    get canFlip() { return jump.approaching || (!active && jump.airTime > 0 && flipDuration() > 0); },
  };
}
