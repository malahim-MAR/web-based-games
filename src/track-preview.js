import { drawingSurface, randomSequence } from './textures.js';

// A compact landscape behind the menu label, with the actual circuit at right.
export function drawTrackPreview({ id, sections, checkpoints }) {
  const ctx = drawingSurface(960, 208);
  const random = randomSequence(52);
  const desert = id === 'red-mesa';
  const snow = id === 'frost-ridge';
  const sky = ctx.createLinearGradient(0, 0, 0, 180);
  sky.addColorStop(0, snow ? '#256ea2' : desert ? '#c55328' : '#793777');
  sky.addColorStop(0.76, snow ? '#e4fbff' : desert ? '#ffce75' : '#ff9776');
  sky.addColorStop(1, snow ? '#8ed7f2' : '#f66943');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 960, 208);
  ctx.fillStyle = '#fff2bb';
  ctx.beginPath();
  ctx.arc(desert ? 544 : 520, snow ? 60 : 89, snow ? 17 : 41, 0, Math.PI * 2);
  ctx.fill();
  function polygon(color, points) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.fill();
  }
  if (snow) {
    for (let i = 0; i < 2; i++) {
      for (let x = 0; x < 1150; x += 132) {
        const summit = x + i * 60;
        const y = i * 42 + 16 + random() * 60;
        polygon(i ? '#235583' : '#6b9ebe', [[summit - 180, 208], [summit, y], [summit + 165, 208]]);
        polygon('#e5f6ff', [[summit - 175, 208], [summit, y], [summit + 40, y + 51],
          [summit, y + 20], [summit - 6, y + 52], [summit - 22, y + 47]]);
      }
    }
    for (let x = 0; x < 980; x += 16) {
      const y = 112 + 76 * random() + 30 * Math.sin(x / 65);
      for (let w = 10; w < 26; w += 6) {
        polygon('#0e3048', [[x, y], [x + w, y + w * 3], [x - w, y + w * 3]]);
      }
    }
  } else if (desert) {
    for (const [x, y, w] of [[433, 92, 46], [725, 81, 55], [626, 41, 35], [390, 30, 32], [472, 122, 22]]) {
      polygon('#a63b1b', [[x - 2 * w, 208], [x - w, y + 56], [x - w * .7, y],
        [x + w, y], [x + w * 1.2, y + 65], [x + w * 3, 208]]);
      polygon('#e4682c', [[x - w * .7, y], [x, y], [x - 5, y + 65], [x - 2 * w, 208]]);
    }
    polygon('#592132', [[0, 168], [410, 134], [548, 187], [720, 142], [960, 154], [960, 208], [0, 208]]);
    ctx.strokeStyle = '#361b2a';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    for (const x of [408, 675]) {
      ctx.beginPath();
      ctx.moveTo(x, 194); ctx.lineTo(x, 74);
      ctx.moveTo(x - 21, 109); ctx.lineTo(x - 21, 133); ctx.lineTo(x, 138);
      ctx.moveTo(x + 16, 92); ctx.lineTo(x + 16, 114); ctx.lineTo(x, 119);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#70375e';
    for (let x = 0; x < 960; x += 14) ctx.fillRect(x, 101 + random() * 42, 13, 120);
    for (const [x, y] of [[409, 38], [641, 66], [695, 25]]) {
      polygon('#241832', [[x, y], [x - 11, 208], [x + 2, 208], [x + 4, y]]);
      ctx.fillStyle = '#241832';
      for (let a = 0; a < 10; a++) {
        ctx.beginPath();
        ctx.ellipse(x, y, 59, 6, a * 0.65, 0, Math.PI);
        ctx.fill();
      }
    }
    polygon('#241832', [[0, 157], [510, 179], [960, 139], [960, 208], [0, 208]]);
  }
  const shade = ctx.createLinearGradient(0, 0, 960, 0);
  for (const [at, color] of [[0, '#111228fa'], [.3, '#111228d9'], [.55, '#11122805'], [.72, '#11122855'], [1, '#111228ed']]) {
    shade.addColorStop(at, color);
  }
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 960, 208);

  const xs = sections.map(p => p.x);
  const zs = sections.map(p => p.z);
  const w = Math.max(...xs) - Math.min(...xs);
  const h = Math.max(...zs) - Math.min(...zs);
  const scale = Math.min(172 / w, 126 / h);
  ctx.translate(826, 104);
  ctx.scale(scale, scale);
  ctx.translate(-Math.min(...xs) - w / 2, -Math.min(...zs) - h / 2);
  ctx.beginPath();
  for (const { x, z } of sections) ctx.lineTo(x, z);
  ctx.closePath();
  ctx.strokeStyle = '#0c1027bd';
  ctx.lineWidth = 13 / scale;
  ctx.stroke();
  ctx.strokeStyle = 'white';
  ctx.lineWidth = 6 / scale;
  ctx.stroke();
  ctx.fillStyle = '#ff592c';
  ctx.beginPath();
  ctx.arc(checkpoints[0].x, checkpoints[0].z, 9 / scale, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.fill();
  ctx.canvas.setAttribute('aria-hidden', 'true');
  return ctx.canvas;
}
