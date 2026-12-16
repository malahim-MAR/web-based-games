import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import diabloUrl from '../assets/2000_lamborghini_diablo_gt.glb?url';
import { chassis, wheels } from './car-spec.js';
import { drawingSurface } from './textures.js';

function createShadow() {
  const ctx = drawingSurface(128, 256);
  // Only the blurred shadow falls on the canvas. Keep its caster offscreen.
  ctx.shadowOffsetX = 160;
  ctx.shadowColor = '#05030b';
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.roundRect(-142, 31, 92, 190, 19);
  ctx.fill();
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.94, 5.4),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(ctx.canvas), transparent: true, opacity: 0.94, depthWrite: false,
    }),
  );
  shadow.rotation.order = 'YXZ';
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.009;
  return shadow;
}

function rigWheels(model, sprung) {
  // The exported pivots are inboard of the tires. Reparent around the actual
  // hub centres, preserving the GLB transforms. Calipers steer but never spin.
  return wheels.map(({ name, x, z, radius }, index) => {
    const tire = model.getObjectByName(`3DWheel_${name}`);
    const caliper = model.getObjectByName(`Calliper_${name}_0${index + 2}`);
    const hub = new THREE.Group();
    const axle = new THREE.Group();
    hub.position.set(x, radius - chassis.rideHeight, z);
    sprung.add(hub);
    hub.add(axle);
    axle.attach(tire);
    hub.attach(caliper);
    return { hub, axle };
  });
}

export async function loadCar() {
  const { scene: model } = await new GLTFLoader().loadAsync(diabloUrl);
  // This asset faces +Z and measures 0.04476 scene units nose to tail.
  model.scale.setScalar(100);
  model.rotation.y = Math.PI;
  model.position.set(0, 0.002 - chassis.rideHeight, -0.027);
  const car = new THREE.Group();
  const sprung = new THREE.Group();
  const shadow = createShadow();
  car.add(sprung, shadow);
  sprung.add(model);
  const hubs = rigWheels(model, sprung);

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
    if (material.name === 'Red_glass') redGlass = material;
    if (material.name === 'Light_glass') clearGlass = material;
  });

  const heading = new THREE.Euler(0, 0, 0, 'YXZ');
  car.sync = drive => {
    const { x, y, z } = drive.body.interpolatedPosition;
    car.position.set(x, 0, z);
    sprung.position.y = y;
    sprung.quaternion.copy(drive.body.interpolatedQuaternion);
    shadow.rotation.y = heading.setFromQuaternion(sprung.quaternion).y;
    for (let i = 0; i < hubs.length; i++) {
      const { hub, axle } = hubs[i];
      const pose = drive.wheelPoses[i];
      hub.position.y = drive.vehicle.wheelInfos[i].chassisConnectionPointLocal.y - pose.length;
      hub.rotation.y = pose.steer;
      axle.rotation.x = -pose.roll;
    }
    redGlass.emissive.setHex(drive.braking ? 0xff2510 : 0x970000);
    redGlass.emissiveIntensity = drive.braking ? 5 : 1;
    clearGlass.emissive.setHex(drive.speed < -0.1 ? 0xfff3da : 0x000000);
  };
  return car;
}
