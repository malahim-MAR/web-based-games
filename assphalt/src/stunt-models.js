import * as THREE from 'three';
import { drawingSurface } from './textures.js';

function deckPaint() {
  const ctx = drawingSurface(512, 1536);
  const base = ctx.createLinearGradient(0, 0, 512, 0);
  for (const [position, shade] of [[0, '#851933'], [0.5, '#ff5032'], [1, '#851933']]) {
    base.addColorStop(position, shade);
  }
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 1536);
  ctx.fillStyle = '#45132966';
  for (let i = 0; i < 1536; i += 16) ctx.fillRect(0, i, 512, 4);
  for (const x of [0, 472]) {
    ctx.fillStyle = '#1d1d2c';
    ctx.fillRect(x, 0, 40, 1536);
    ctx.fillStyle = '#ffba32';
    for (let i = 0; i < 1536; i += 96) ctx.fillRect(x, i, 40, 48);
    ctx.fillStyle = '#fff5bb';
    ctx.fillRect(x === 0 ? 40 : 464, 0, 8, 1536);
  }
  ctx.fillStyle = '#ffcf59';
  ctx.fillRect(0, 0, 512, 25);
  for (let i = 0; i < 4; i++) {
    const top = 78 + i * 363;
    ctx.beginPath();
    ctx.moveTo(72, top + 212);
    ctx.lineTo(256, top);
    ctx.lineTo(440, top + 212);
    ctx.lineTo(440, top + 320);
    ctx.lineTo(256, top + 108);
    ctx.lineTo(72, top + 320);
    ctx.closePath();
    ctx.shadowColor = '#ffb914';
    ctx.shadowBlur = 32;
    ctx.fillStyle = '#fffbe1';
    ctx.fill();
  }
  const map = new THREE.CanvasTexture(ctx.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function ramps(group, locations) {
  const paint = new THREE.MeshBasicMaterial({ map: deckPaint() });
  const steel = new THREE.MeshLambertMaterial({ color: 0x382d40, side: THREE.DoubleSide });
  for (const { x, z, rx, rz, height, length, width } of locations) {
    const ramp = new THREE.Group();
    ramp.position.set(x, 0.012, z);
    ramp.rotation.y = Math.atan2(-rz, rx);
    const slope = Math.atan2(height, length);
    const deck = new THREE.Mesh(new THREE.PlaneGeometry(width, Math.hypot(length, height)), paint);
    deck.rotation.x = slope - Math.PI / 2;
    deck.position.set(0, height / 2, -length / 2);
    const w = width / 2;
    const sides = new THREE.BufferGeometry();
    sides.setAttribute('position', new THREE.Float32BufferAttribute([
      -w, 0, 0, -w, 0, -length, -w, height, -length,
       w, 0, 0,  w, 0, -length,  w, height, -length,
    ], 3));
    sides.setIndex([0, 1, 2, 3, 5, 4, 1, 4, 5, 1, 5, 2]);
    sides.computeVertexNormals();
    ramp.add(deck, new THREE.Mesh(sides, steel));
    group.add(ramp);
  }
}

function haloTexture() {
  const ctx = drawingSurface(128, 128);
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, '#8fffff');
  gradient.addColorStop(0.37, '#09d5ffad');
  gradient.addColorStop(0.6, '#008cff42');
  gradient.addColorStop(1, '#006bff00');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(ctx.canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function nitroToken() {
  const token = new THREE.Group();
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: haloTexture(), blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  halo.scale.setScalar(3.8);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.065, 8, 40),
    new THREE.MeshBasicMaterial({ color: 0x28eaff }));
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.84, 40),
    new THREE.MeshBasicMaterial({ color: 0x034175, side: THREE.DoubleSide }));
  const bolt = new THREE.Shape();
  bolt.moveTo(0.05, 0.68);
  bolt.lineTo(-0.42, -0.08);
  bolt.lineTo(-0.04, -0.08);
  bolt.lineTo(-0.22, -0.7);
  bolt.lineTo(0.47, 0.14);
  bolt.lineTo(0.08, 0.14);
  bolt.lineTo(0.31, 0.68);
  bolt.closePath();
  const symbol = new THREE.Mesh(new THREE.ExtrudeGeometry(bolt, {
    depth: 0.12, bevelSize: 0.016, bevelThickness: 0.012, bevelSegments: 1,
  }), new THREE.MeshBasicMaterial({ color: 0xe5ffff }));
  symbol.position.z = -0.06;
  halo.position.z = 0.12;
  token.add(glass, rim, symbol, halo);
  return token;
}

export function createStuntModels(track) {
  const group = new THREE.Group();
  ramps(group, track.ramps);
  const template = nitroToken();
  const tokens = track.pickups.map(item => {
    const token = template.clone();
    token.position.set(item.x, item.y, item.z);
    group.add(token);
    return token;
  });
  group.sync = ({ drive, race, collected }) => {
    const { x, z } = drive.body.interpolatedPosition;
    const time = race.totalTime;
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      const item = track.pickups[i];
      token.visible = !collected.has(item) && (x - item.x) ** 2 + (z - item.z) ** 2 < 165 ** 2;
      if (!token.visible) continue;
      token.position.y = item.y + 0.12 * Math.sin(time * 4 + i);
      token.rotation.y = Math.atan2(-item.rz, item.rx) + 0.44 * Math.sin(time * 3 + i);
    }
  };
  return group;
}
