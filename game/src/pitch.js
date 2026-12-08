// Pitch rendering: striped grass, markings, goals, nets and the crowd.
// The crowd is a ring of animated stands around the pitch: thousands of
// tiny fans whose wave rises with excitement after a goal.

import { GOAL_DEPTH, GOAL_MOUTH, PITCH, VIEW_H, VIEW_W, makeRng, pitchCenterY } from './config.js';

// Precomputed crowd dots, seeded so every load looks the same.
const CROWD_COLORS = ['#e8e8e8', '#f2c14e', '#d94f4f', '#4f7fd9', '#69b36b', '#e07fb0', '#8a5fd0'];
const crowdDots = [];
{
  const rng = makeRng(20261207);
  const addBand = (x0, y0, w, h, count) => {
    for (let i = 0; i < count; i++) {
      crowdDots.push({
        x: x0 + rng() * w,
        y: y0 + rng() * h,
        c: CROWD_COLORS[Math.floor(rng() * CROWD_COLORS.length)],
        ph: rng() * Math.PI * 2,
        sp: 0.7 + rng() * 0.9,
      });
    }
  };
  addBand(8, 8, VIEW_W - 16, PITCH.y - 26, 900); // top stand
  addBand(8, PITCH.y + PITCH.h + 18, VIEW_W - 16, VIEW_H - PITCH.y - PITCH.h - 26, 900); // bottom stand
  addBand(8, PITCH.y - 8, PITCH.x - 26, PITCH.h + 16, 260); // left stand
  addBand(PITCH.x + PITCH.w + 18, PITCH.y - 8, VIEW_W - PITCH.x - PITCH.w - 26, PITCH.h + 16, 260); // right stand
}

export function drawCrowd(ctx, time, excitement) {
  // Stand base.
  ctx.fillStyle = '#232a3d';
  ctx.fillRect(0, 0, VIEW_W, PITCH.y - 14);
  ctx.fillRect(0, PITCH.y + PITCH.h + 14, VIEW_W, VIEW_H - PITCH.y - PITCH.h - 14);
  ctx.fillRect(0, PITCH.y - 14, PITCH.x - 14, PITCH.h + 28);
  ctx.fillRect(PITCH.x + PITCH.w + 14, PITCH.y - 14, VIEW_W - PITCH.x - PITCH.w - 14, PITCH.h + 28);
  // The wave: fans lift in a travelling ripple while excitement is high.
  for (const d of crowdDots) {
    const wave = excitement > 0.02
      ? Math.max(0, Math.sin(time * 5 - d.x * 0.012 + d.ph * 0.2)) * excitement * 9
      : Math.sin(time * d.sp + d.ph) * 0.8;
    ctx.fillStyle = d.c;
    ctx.fillRect(d.x, d.y - wave, 3, 3);
  }
  // Advertising hoardings between stands and grass.
  ctx.fillStyle = '#0f7a3d';
  ctx.fillRect(PITCH.x - 14, PITCH.y - 14, PITCH.w + 28, 6);
  ctx.fillRect(PITCH.x - 14, PITCH.y + PITCH.h + 8, PITCH.w + 28, 6);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 9px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('STRIKER\u2019S DERBY  \u2022  MAKE.FUN  \u2022  CRIMSON COMETS v AZURE ARROWS', VIEW_W / 2, PITCH.y - 10);
  ctx.fillText('PASS  \u2022  SHOOT  \u2022  SPRINT', VIEW_W / 2, PITCH.y + PITCH.h + 11);
}

export function drawPitch(ctx) {
  // Grass stripes.
  const stripes = 11;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#3da35a' : '#35924f';
    ctx.fillRect(PITCH.x + (i * PITCH.w) / stripes, PITCH.y, PITCH.w / stripes + 1, PITCH.h);
  }
  const cy = pitchCenterY();
  const cx = PITCH.x + PITCH.w / 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2.5;
  // Touchlines and halfway line.
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  ctx.beginPath();
  ctx.moveTo(cx, PITCH.y);
  ctx.lineTo(cx, PITCH.y + PITCH.h);
  ctx.stroke();
  // Centre circle and spot.
  ctx.beginPath();
  ctx.arc(cx, cy, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes, six-yard boxes and penalty spots, both ends.
  for (const dir of [1, -1]) {
    const x0 = dir === 1 ? PITCH.x : PITCH.x + PITCH.w;
    const s = dir;
    ctx.strokeRect(Math.min(x0, x0 + s * 150), cy - 165, 150, 330);
    ctx.strokeRect(Math.min(x0, x0 + s * 62), cy - 95, 62, 190);
    ctx.beginPath();
    ctx.arc(x0 + s * 108, cy, 3.5, 0, Math.PI * 2);
    ctx.fill();
    // Corner arcs.
    const cornerY = dir === 1 ? PITCH.y : PITCH.y + PITCH.h;
    ctx.beginPath();
    ctx.arc(x0, cornerY, 14, 0, Math.PI * 2);
    ctx.stroke();
    const cornerY2 = dir === 1 ? PITCH.y + PITCH.h : PITCH.y;
    ctx.beginPath();
    ctx.arc(x0, cornerY2, 14, 0, Math.PI * 2);
    ctx.stroke();
  }
  drawGoals(ctx);
}

function drawGoals(ctx) {
  const cy = pitchCenterY();
  for (const side of ['left', 'right']) {
    const gx = side === 'left' ? PITCH.x - GOAL_DEPTH : PITCH.x + PITCH.w;
    const gw = GOAL_DEPTH;
    // Net: light mesh over a dark frame.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(gx, cy - GOAL_MOUTH / 2, gw, GOAL_MOUTH);
    ctx.strokeStyle = '#f2f2f2';
    ctx.lineWidth = 3;
    ctx.strokeRect(gx, cy - GOAL_MOUTH / 2, gw, GOAL_MOUTH);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(gx + (gw * i) / 5, cy - GOAL_MOUTH / 2);
      ctx.lineTo(gx + (gw * i) / 5, cy + GOAL_MOUTH / 2);
      ctx.stroke();
    }
    for (let i = 1; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(gx, cy - GOAL_MOUTH / 2 + (GOAL_MOUTH * i) / 6);
      ctx.lineTo(gx + gw, cy - GOAL_MOUTH / 2 + (GOAL_MOUTH * i) / 6);
      ctx.stroke();
    }
  }
}
