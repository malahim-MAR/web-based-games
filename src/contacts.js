// Keep the cars on their suspension. In the road plane each footprint has
// two separating axes, with the same bumpers and mirrors as the rail test.
function footprint({ body, chassis }) {
  const q = body.quaternion;
  const x = -2 * (q.x * q.z + q.w * q.y);
  const z = 2 * (q.x * q.x + q.y * q.y) - 1;
  const length = Math.hypot(x, z);
  const fx = x / length;
  const fz = z / length;
  const centre = (chassis.front - chassis.rear) / 2;
  return {
    x: body.position.x + centre * fx, z: body.position.z + centre * fz,
    fx, fz, halfLength: (chassis.front + chassis.rear) / 2, halfWidth: chassis.mirrorWidth / 2,
  };
}

function radius(box, x, z) {
  return box.halfLength * Math.abs(box.fx * x + box.fz * z) +
    box.halfWidth * Math.abs(box.fx * z - box.fz * x);
}

function move(drive, nx, nz, shift, impulse, closing) {
  const { position, velocity } = drive.body;
  position.x += nx * shift;
  position.z += nz * shift;
  velocity.x += nx * impulse;
  velocity.z += nz * impulse;
  drive.afterContact(closing);
}

export function resolveContact(a, b) {
  const pa = a.body.position;
  const pb = b.body.position;
  if (Math.abs(pa.y - pb.y) > 1.55) return false;
  if ((pa.x - pb.x) ** 2 + (pa.z - pb.z) ** 2 > 49) return false;
  const first = footprint(a);
  const second = footprint(b);
  let depth = Infinity;
  let nx, nz;
  for (const { fx, fz } of [first, second]) {
    for (const [x, z] of [[fx, fz], [-fz, fx]]) {
      const separation = (second.x - first.x) * x + (second.z - first.z) * z;
      const overlap = radius(first, x, z) + radius(second, x, z) - Math.abs(separation);
      if (overlap <= 0) return false;
      if (overlap < depth) {
        depth = overlap;
        const sign = separation < 0 ? -1 : 1;
        nx = x * sign;
        nz = z * sign;
      }
    }
  }

  // Equal and opposite normal impulses preserve the motion along the contact.
  // Only bounce on approach, so rubbing doors doesn't keep adding energy.
  const va = a.body.velocity;
  const vb = b.body.velocity;
  const closing = Math.max(0, (va.x - vb.x) * nx + (va.z - vb.z) * nz);
  const impulse = closing + Math.min(3, closing * 0.16);
  const share = b.body.mass / (a.body.mass + b.body.mass);
  const shift = depth + 0.003;
  move(a, -nx, -nz, shift * share, impulse * share, closing);
  move(b, nx, nz, shift * (1 - share), impulse * (1 - share), closing);
  return true;
}
