// Draws side views of vehicles on a canvas. They face right.
// x = front bumper, y = road surface, len = length in pixels.
const COLORS = ['#e8eceb', '#d9534a', '#4d93c9', '#e0b23c', '#8fa3a8', '#6fa96b', '#f0f2f1', '#3f5f8a'];
const BOXES = ['#b9683a', '#4b7a9b', '#8a8f4a', '#9aa5a8'];

function wheel(ctx, x, y, r) {
  ctx.fillStyle = '#0d1113'; ctx.beginPath(); ctx.arc(x, y - r, r, 0, 7); ctx.fill();
  ctx.fillStyle = '#aab4b6'; ctx.beginPath(); ctx.arc(x, y - r, r * 0.42, 0, 7); ctx.fill();
}
function box(ctx, x, y, w, h, r, color) {
  ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill();
}

function car(ctx, x, y, L, color) {
  const h = L * 0.36, back = x - L, r = L * 0.085;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(back, y - r);
  ctx.lineTo(back, y - h * 0.62);
  ctx.quadraticCurveTo(back + L * 0.03, y - h * 0.68, back + L * 0.1, y - h * 0.7);
  ctx.lineTo(back + L * 0.24, y - h * 1.02);
  ctx.lineTo(back + L * 0.58, y - h * 1.02);
  ctx.lineTo(back + L * 0.76, y - h * 0.68);
  ctx.quadraticCurveTo(x, y - h * 0.62, x, y - h * 0.4);
  ctx.lineTo(x, y - r);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#22303a';
  ctx.beginPath(); ctx.moveTo(back + L * 0.2, y - h * 0.7); ctx.lineTo(back + L * 0.27, y - h * 0.94); ctx.lineTo(back + L * 0.4, y - h * 0.94); ctx.lineTo(back + L * 0.4, y - h * 0.7); ctx.fill();
  ctx.beginPath(); ctx.moveTo(back + L * 0.43, y - h * 0.7); ctx.lineTo(back + L * 0.43, y - h * 0.94); ctx.lineTo(back + L * 0.56, y - h * 0.94); ctx.lineTo(back + L * 0.69, y - h * 0.7); ctx.fill();
  wheel(ctx, back + L * 0.2, y, r); wheel(ctx, back + L * 0.79, y, r);
}

function truck(ctx, x, y, L, color, tanker) {
  const h = L * 0.27, back = x - L, r = L * 0.034;
  box(ctx, back, y - r * 2.1, L * 0.95, r, 0, '#2d3538');
  if (tanker) {
    box(ctx, back, y - h * 0.95, L * 0.76, h * 0.68, h * 0.32, '#d5dbdc');
    ctx.fillStyle = '#c8452f'; ctx.fillRect(back + L * 0.05, y - h * 0.65, L * 0.66, h * 0.09);
  } else {
    box(ctx, back, y - h * 1.05, L * 0.77, h * 0.82, 2, color);
    ctx.strokeStyle = 'rgba(0,0,0,.22)'; ctx.lineWidth = 1;
    for (let i = 1; i < 8; i++) { ctx.beginPath(); ctx.moveTo(back + (L * 0.77 * i) / 8, y - h * 1.02); ctx.lineTo(back + (L * 0.77 * i) / 8, y - h * 0.26); ctx.stroke(); }
  }
  box(ctx, back + L * 0.8, y - h * 0.92, L * 0.2, h * 0.75, 3, '#e58a2b');
  box(ctx, back + L * 0.89, y - h * 0.82, L * 0.09, h * 0.28, 2, '#22303a');
  [0.09, 0.17, 0.58, 0.88].forEach(p => wheel(ctx, back + L * p, y, r * 1.15));
}

function bus(ctx, x, y, L) {
  const h = L * 0.25, back = x - L, r = L * 0.036;
  box(ctx, back, y - h * 1.05, L, h * 0.92, 4, '#c8452f');
  for (let i = 0; i < 7; i++) box(ctx, back + L * (0.04 + i * 0.12), y - h * 0.93, L * 0.1, h * 0.33, 1, '#22303a');
  box(ctx, back + L * 0.9, y - h * 0.93, L * 0.09, h * 0.45, 2, '#22303a');
  ctx.fillStyle = '#f3e9cf'; ctx.fillRect(back, y - h * 0.48, L, h * 0.08);
  wheel(ctx, back + L * 0.2, y, r * 1.1); wheel(ctx, back + L * 0.8, y, r * 1.1);
}

// index picks the colour and type, so the same vehicle looks the same on every road
export function drawVehicle(ctx, { x, y, len, heavy, index, dark, brake, hit }) {
  const h = len * (heavy ? 0.27 : 0.36), back = x - len;
  if (dark && !hit) {
    const reach = heavy ? len * 0.9 : len * 2.2, g = ctx.createLinearGradient(x, 0, x + reach, 0);
    g.addColorStop(0, 'rgba(255,243,200,.5)'); g.addColorStop(1, 'rgba(255,243,200,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x, y - h * 0.5); ctx.lineTo(x + reach, y - h * 0.75); ctx.lineTo(x + reach, y); ctx.lineTo(x, y - h * 0.3); ctx.fill();
  }
  if (!heavy) car(ctx, x, y, len, COLORS[index % COLORS.length]);
  else if (index % 3 === 1) bus(ctx, x, y, len);
  else truck(ctx, x, y, len, BOXES[index % BOXES.length], index % 3 === 2);

  const lamp = Math.max(2, h * 0.13);
  if (brake) {
    const g = ctx.createRadialGradient(back, y - h * 0.5, 0, back, y - h * 0.5, lamp * 4);
    g.addColorStop(0, 'rgba(255,60,40,.9)'); g.addColorStop(1, 'rgba(255,60,40,0)');
    ctx.fillStyle = g; ctx.fillRect(back - lamp * 4, y - h * 0.5 - lamp * 4, lamp * 8, lamp * 8);
  }
  ctx.fillStyle = brake ? '#ff4a36' : '#9c2a20'; ctx.fillRect(back - 0.5, y - h * 0.58, lamp * 0.8, lamp * 1.4);
  ctx.fillStyle = '#fff2c4'; ctx.fillRect(x - lamp, y - h * 0.5, lamp, lamp);
}

// A burst drawn where two vehicles met
export function drawBurst(ctx, x, y, size) {
  for (const [r, c] of [[size, '#ff6a3d'], [size * 0.6, '#ffd24a']]) {
    ctx.fillStyle = c; ctx.beginPath();
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2, d = i % 2 ? r * 0.5 : r;
      ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
    ctx.closePath(); ctx.fill();
  }
}
