import { cars } from './car-spec.js';
import { resolveContact } from './contacts.js';
import { createPilot } from './opponents.js';
import { createRace } from './race.js';
import { createStepper, createTestDrive } from './vehicle.js';
import { pickupCharge } from './jumps.js';

// Lateral offset and distance behind the stripe, in metres.
const grid = [[0, 17], [-4.25, 10], [0, 3.7], [4.25, 8]];

function slot(gate, side, back = 0) {
  const { x, z, rx, rz } = gate;
  return { x: x + rx * side - rz * back, z: z + rz * side + rx * back, rx, rz };
}

// Keep the distance continuous across the spline seam. Only validated gates
// can advance a driver to the next sector or lap.
function progressOf({ race, drive }, track) {
  const { length, checkpoints } = track;
  if (race.finished) return race.totalLaps * length;
  const start = checkpoints[0].distance;
  const gate = race.recovery?.distance ?? start;
  const delta = (drive.road.distance - gate + 1.5 * length) % length - length / 2;
  const sector = (race.nextGate.distance - gate + length) % length;
  return (race.lap - 1) * length + gate - start + Math.min(delta, sector);
}

function settleContacts(racers) {
  // A contact may push a car into another car or pin it against a rail.
  // Re-test the small set of pairs until clear, with a fixed work limit.
  for (let pass = 0; pass < 6; pass++) {
    let touched = false;
    for (let i = 0; i < racers.length; i++) {
      if (racers[i].retired) continue;
      for (let j = i + 1; j < racers.length; j++) {
        if (!racers[j].retired && resolveContact(racers[i].drive, racers[j].drive)) touched = true;
      }
    }
    if (!touched) break;
  }
}

export function createField(track, carId, best = null) {
  const ids = [carId, ...Object.keys(cars).filter(id => id !== carId)];
  const racers = ids.map((id, index) => {
    const drive = createTestDrive(track, cars[id]);
    const start = slot(track.checkpoints[0], ...grid[index]);
    drive.reset(start);
    const racer = {
      id, drive, start, race: createRace(track, index === 0 ? best : null),
      pilot: index === 0 ? null : createPilot(track, index - 1),
      stalled: 0, retired: false, collected: new Set(), pickup: 0,
    };
    racer.progress = progressOf(racer, track);
    return racer;
  });
  const [player, ...opponents] = racers;
  const clock = createStepper(tick);
  let ticks = 0;

  function recover(racer = player) {
    const gate = racer.race.recovery ?? racer.start;
    // Prefer the centre, then the two sides if a car is passing the gate.
    const safe = [0, -4, 4].map(side => slot(gate, side)).find(point =>
      racers.every(other => {
        if (other === racer || other.retired) return true;
        const { x, z } = other.drive.body.position;
        return Math.hypot(x - point.x, z - point.z) > 6;
      }));
    racer.drive.reset(safe ?? gate, true);
    racer.pickup = 0;
    racer.progress = progressOf(racer, track);
    racer.stalled = 0;
  }

  // Pickups are per driver and refresh on a validated lap. An opponent in
  // front cannot take the player's pickup, and recovery cannot farm one.
  function collect(racer) {
    const { drive, collected } = racer;
    if (!track.pickups || drive.nitro >= 1) return;
    const p = drive.body.position;
    for (const item of track.pickups) {
      if (collected.has(item) || Math.abs(p.y + 0.5 - item.y) > 1.65) continue;
      const dx = p.x - item.x;
      const dz = p.z - item.z;
      if (Math.abs(dx * item.rx + dz * item.rz) > 1.9 ||
          Math.abs(dx * item.rz - dz * item.rx) > 2.7) continue;
      collected.add(item);
      racer.pickup += drive.addNitro(pickupCharge);
    }
  }

  function tick(dt, input) {
    if (ticks++ % 4 === 0) {
      for (const rival of opponents) {
        if (!rival.retired) rival.pilot.decide(rival, racers);
      }
    }
    for (const racer of racers) {
      if (!racer.retired) racer.drive.tick(racer.pilot?.input ?? input);
    }
    settleContacts(racers);
    for (const racer of racers) {
      if (racer.retired) continue;
      const { drive, race } = racer;
      const { previousPosition, position } = drive.body;
      const lap = race.lap;
      race.step(previousPosition, position, dt);
      if (lap !== race.lap) racer.collected.clear();
      if (!race.finished) collect(racer);
      const progress = progressOf(racer, track);
      if (racer.pilot && !race.finished) {
        racer.stalled = progress < racer.progress + dt ? racer.stalled + dt : 0;
        if (racer.stalled > 4) {
          recover(racer);
          continue;
        }
      }
      racer.progress = progress;
      // Finishers drive clear of the line before leaving the course.
      if (race.finished && drive.road.distance > 180) racer.retired = true;
    }
    return !player.race.finished;
  }

  return {
    racers, player, opponents, recover,
    start() { for (const racer of racers) racer.race.start(); },
    advance(seconds, input) {
      const dt = player.race.drivingTime(seconds);
      for (const rival of opponents) rival.race.drivingTime(seconds);
      if (dt <= 0) return 0;
      for (const racer of racers) {
        racer.drive.beginFrame();
        racer.pickup = 0;
      }
      const blend = clock.advance(dt, input);
      for (const racer of racers) racer.drive.interpolate(blend);
      return Math.min(dt, 0.1);
    },
    get position() {
      return 1 + opponents.filter(rival => {
        if (rival.race.finished) return !player.race.finished || rival.race.totalTime < player.race.totalTime;
        return rival.progress > player.progress;
      }).length;
    },
  };
}
