import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
import diabloUrl from '../assets/2000_lamborghini_diablo_gt.glb?url';
import gtoUrl from '../assets/1965_pontiac_gto.glb?url';
import hammerheadUrl from '../assets/2023_hammerhead_-_horizon_motorsport_trans-am.glb?url';
import franknsteinUrl from '../assets/2027_frank_stephenson_design_franknstein.glb?url';
import { cars } from './car-spec.js';
import { drawingSurface } from './textures.js';

const urls = {
  diablo: diabloUrl, gto: gtoUrl, hammerhead: hammerheadUrl, franknstein: franknsteinUrl,
};

function createShadow(chassis) {
  const ctx = drawingSurface(128, 256);
  // Only the blurred shadow falls on the canvas. Keep its caster offscreen.
  ctx.shadowOffsetX = 160;
  ctx.shadowColor = '#05030b';
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.roundRect(-142, 31, 92, 190, 19);
  ctx.fill();
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(chassis.mirrorWidth + 0.76, chassis.length + 1.05),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(ctx.canvas), transparent: true, opacity: 0.94, depthWrite: false,
    }),
  );
  shadow.rotation.order = 'YXZ';
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0, 0.009, (chassis.rear - chassis.front) / 2);
  return shadow;
}

// The GTO combines all four wheels in each material mesh. Split the triangles
// by quadrant once, sharing the transformed vertex buffers across the hubs.
function rigGto(model, hubs) {
  model.updateWorldMatrix(true, true);
  const parts = [];
  model.traverse(part => {
    if (part.isMesh && ['tire', 'disk', 'rims', 'Caliper', 'phong16'].includes(part.material.name)) {
      parts.push(part);
    }
  });
  for (const part of parts) {
    const source = part.geometry.applyMatrix4(part.matrixWorld);
    const p = source.attributes.position;
    const index = source.index.array;
    const groups = hubs.map(() => []);
    for (let i = 0; i < index.length; i += 3) {
      const v = index[i];
      const group = (p.getZ(v) > 0 ? 2 : 0) + (p.getX(v) > 0 ? 1 : 0);
      groups[group].push(v, index[i + 1], index[i + 2]);
    }
    groups.forEach((indices, i) => {
      const geometry = new THREE.BufferGeometry();
      geometry.attributes = source.attributes;
      geometry.setIndex(indices);
      const { hub, axle } = hubs[i];
      const fixed = ['Caliper', 'phong16'].includes(part.material.name);
      (fixed ? hub : axle).attach(new THREE.Mesh(geometry, part.material));
    });
    part.removeFromParent();
  }
}

function rigWheels(model, sprung, id) {
  // The exported pivots are inboard of the tires. Reparent around the actual
  // hub centres, preserving the GLB transforms. Calipers steer but never spin.
  const { wheels, chassis } = cars[id];
  const hubs = wheels.map(({ name, x, z, radius }, index) => {
    const hub = new THREE.Group();
    const axle = new THREE.Group();
    hub.position.set(x, radius - chassis.rideHeight, z);
    sprung.add(hub);
    hub.add(axle);
    if (id === 'franknstein') {
      // This car is skinned. Move its wheel and caliper bones separately
      // while preserving the bind pose of the body and interior.
      axle.attach(model.getObjectByName(`Wheel_${name}_${5 + 2 * index}`));
      hub.attach(model.getObjectByName(`Calliper_${name}_${6 + 2 * index}`));
    } else if (id !== 'gto') {
      axle.attach(model.getObjectByName(`3DWheel_${name}`));
      hub.attach(model.getObjectByName(`Calliper_${name}_0${index + 2}`));
    }
    return { hub, axle };
  });
  if (id === 'gto') rigGto(model, hubs);
  return hubs;
}

// Keep the original vertices, materials, skinning and wheel rigs. Only the
// index buffers change when the same model goes from rival to player.
async function prepareRivalGeometry(model) {
  const levels = new Map();
  if (MeshoptSimplifier.supported) {
    await MeshoptSimplifier.ready;
    model.traverse(({ geometry }) => {
      if (!geometry || levels.has(geometry) || geometry.groups.length) return;
      const { index, attributes: { position } } = geometry;
      if (!index || index.count < 3000 || index.array.BYTES_PER_ELEMENT < 2 ||
          position.isInterleavedBufferAttribute || !(position.array instanceof Float32Array)) return;
      const [indices] = MeshoptSimplifier.simplify(
        index.array, position.array, 3, Math.floor(index.count * 0.22 / 3) * 3, 0.004,
      );
      levels.set(geometry, { original: index, reduced: new THREE.BufferAttribute(indices, 1) });
    });
  }
  return rival => {
    for (const [geometry, level] of levels) {
      geometry.setIndex(rival ? level.reduced : level.original);
    }
  };
}

export async function loadCar(id) {
  const { scene: model } = await new GLTFLoader().loadAsync(urls[id]);
  const { chassis, offsetY, offsetZ, scale = 100 } = cars[id];
  model.scale.setScalar(scale);
  model.rotation.y = Math.PI;
  model.position.set(0, offsetY - chassis.rideHeight, offsetZ);
  const car = new THREE.Group();
  const sprung = new THREE.Group();
  const shadow = createShadow(chassis);
  car.add(sprung, shadow);
  sprung.add(model);
  const hubs = rigWheels(model, sprung, id);
  car.setRival = await prepareRivalGeometry(sprung);

  let redGlass, clearGlass;
  model.traverse(part => {
    if (!part.isMesh) return;
    const material = part.material;
    if (material.transparent) {
      // Tinted glass avoids a second full render of the scenery for refraction.
      material.transmission = 0;
      material.depthWrite = false;
      material.forceSinglePass = true;
    }
    if (material.name.toLowerCase() === 'red_glass') redGlass = material;
    if (id === 'franknstein' && material.name === 'LightA') {
      redGlass = material;
      redGlass.emissiveMap = material.map;
    }
    if (material.name === 'Light_glass') clearGlass = material;
  });

  const heading = new THREE.Euler(0, 0, 0, 'YXZ');
  const up = new THREE.Vector3(0, 1, 0);
  car.sync = drive => {
    const { x, y, z } = drive.body.interpolatedPosition;
    car.position.set(x, 0, z);
    sprung.position.set(0, y, 0);
    sprung.quaternion.copy(drive.body.interpolatedQuaternion);
    // Rotate the whole rig, including the hubs, about the centre of the car.
    // Keep the chase camera and the four suspension rays on the flight path.
    const { roll, spin, flip } = drive.stunts;
    shadow.rotation.y = heading.setFromQuaternion(sprung.quaternion).y + spin;
    if (roll) {
      sprung.translateY(0.26).rotateZ(roll).translateY(-0.26);
    } else if (spin) {
      sprung.rotateOnWorldAxis(up, spin);
    } else if (flip) {
      const centerZ = (chassis.rear - chassis.front) / 2;
      sprung.translateY(0.26).translateZ(centerZ).rotateX(flip).translateZ(-centerZ).translateY(-0.26);
    }
    const lift = Math.max(0, y - drive.chassis.rideHeight);
    shadow.material.opacity = 0.94 / (1 + lift * 0.42);
    shadow.scale.setScalar(1 + 0.08 * lift);
    if (roll) shadow.scale.x *= 1 - 0.32 * Math.abs(Math.sin(roll));
    if (flip) shadow.scale.y *= 1 - 0.64 * Math.abs(Math.sin(flip));
    for (let i = 0; i < hubs.length; i++) {
      const { hub, axle } = hubs[i];
      const pose = drive.wheelPoses[i];
      hub.position.y = drive.vehicle.wheelInfos[i].chassisConnectionPointLocal.y - pose.length;
      hub.rotation.y = pose.steer;
      axle.rotation.x = -pose.roll;
    }
    if (redGlass) {
      redGlass.emissive.setHex(drive.braking ? 0xff2510 : 0x970000);
      redGlass.emissiveIntensity = drive.braking ? 5 : 1;
    }
    clearGlass?.emissive.setHex(drive.speed < -0.1 ? 0xfff3da : 0x000000);
  };
  return car;
}
