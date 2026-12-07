// pitch.js — the stadium: grass, markings, goals, stands and the crowd.
// One job: draw everything that is not a player, a ball, or the scoreboard.

import { PITCH, GOAL_HALF, GOAL_DEPTH, VIEW_W, VIEW_H, mulberry32 } from './config.js';

// The crowd is a fixed set of dots, seeded once, so every render agrees.
const crowd = [];
{
  const rng = mulberry32(20261207);
  const addStand = (x0, y0, x1, y1, count) => {
    for (let i = 0; i < count; i++) {
      crowd.push({
        x: x0 + rng() * (x1 - x0),
        y: y0 + rng() * (y1 - y0),
        hue: Math.floor(rng() * 360),
        phase: rng() * Math.PI * 2,
        speed: 0.5 + rng() * 1.5,
      });
    }
  };
  addStand(20, 20, VIEW_W - 20, PITCH.y - 14, 260); // north stand
  addStand(20, PITCH.y + PITCH.h + 14, VIEW_W - 20, VIEW_H - 16, 260); // south stand
  addStand(16, PITCH.y, PITCH.x - 14, PITCH.y + PITCH.h, 90); // west stand
  addStand(PITCH.x + PITCH.w + 14, PITCH.y, VIEW_W - 16, PITCH.y + PITCH.h, 90); // east stand
}

export function drawStands(ctx, excitement, frame) {
  // Concrete bowls behind the crowd.
  ctx.fillStyle = '#3a3f4a';
  ctx.fillRect(8, 8, VIEW_W - 16, PITCH.y - 22);
  ctx.fillRect(8, PITCH.y + PITCH.h + 8, VIEW_W - 16, VIEW_H - PITCH.y - PITCH.h - 16);
  ctx.fillRect(8, PITCH.y, PITCH.x - 22, PITCH.h);
  ctx.fillRect(PITCH.x + PITCH.w + 14, PITCH.y, VIEW_W - PITCH.x - PITCH.w - 22, PITCH.h);
  // The crowd itself: dots that bob, higher and faster when excited.
  for (const c of crowd) {
    const jump = excitement * 7 * Math.abs(Math.sin(frame * 0.09 * c.speed + c.phase));
    ctx.fillStyle = `hsl(${c.hue}, 65%, ${48 + excitement * 14}%)`;
    ctx.beginPath();
    ctx.arc(c.x, c.y - jump, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function stripeGrass(ctx) {
  const { x, y, w, h } = PITCH;
  const stripes = 11;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#3da33d' : '#359135';
    ctx.fillRect(x + (w / stripes) * i, y, w / stripes + 1, h);
  }
}

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

export function drawPitch(ctx) {
  const { x, y, w, h } = PITCH;
  const midX = x + w / 2;
  const midY = y + h / 2;
  stripeGrass(ctx);
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  // Halfway line and centre circle.
  line(ctx, midX, y, midX, y + h);
  ctx.beginPath();
  ctx.arc(midX, midY, 74, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(midX, midY, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes, six-yard boxes and arcs, both ends.
  for (const side of [0, 1]) {
    const gx = side === 0 ? x : x + w;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(gx, gx + dir * 150), midY - 132, 150, 264);
    ctx.strokeRect(Math.min(gx, gx + dir * 64), midY - 78, 64, 156);
    ctx.beginPath();
    ctx.arc(gx + dir * 150, midY, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(gx + dir * 96, midY, 62, side === 0 ? -Math.PI / 3.2 : Math.PI - Math.PI / 3.2, side === 0 ? Math.PI / 3.2 : Math.PI + Math.PI / 3.2);
    ctx.stroke();
  }
  const corners = [[x, y, 0], [x + w, y, Math.PI / 2], [x, y + h, -Math.PI / 2], [x + w, y + h, Math.PI]];
  for (const [cx, cy, a0] of corners) {
    ctx.beginPath();
    ctx.arc(cx, cy, 12, a0, a0 + Math.PI / 2);
    ctx.stroke();
  }
  drawGoal(ctx, 0);
  drawGoal(ctx, 1);
}

function drawGoal(ctx, side) {
  const { x, y, w, h } = PITCH;
  const midY = y + h / 2;
  const gx = side === 0 ? x : x + w;
  const dir = side === 0 ? -1 : 1;
  // Net: a pale mesh box behind the line.
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(Math.min(gx, gx + dir * GOAL_DEPTH), midY - GOAL_HALF, GOAL_DEPTH, GOAL_HALF * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    line(ctx, gx + dir * (GOAL_DEPTH / 4) * i, midY - GOAL_HALF, gx + dir * (GOAL_DEPTH / 4) * i, midY + GOAL_HALF);
  }
  for (let i = 0; i <= 6; i++) {
    line(ctx, gx, midY - GOAL_HALF + (GOAL_HALF * 2 / 6) * i, gx + dir * GOAL_DEPTH, midY - GOAL_HALF + (GOAL_HALF * 2 / 6) * i);
  }
  // Posts and crossbar.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  line(ctx, gx, midY - GOAL_HALF, gx, midY + GOAL_HALF);
  ctx.beginPath();
  ctx.arc(gx, midY - GOAL_HALF, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(gx, midY + GOAL_HALF, 5, 0, Math.PI * 2);
  ctx.fill();
}

// Confetti pieces that burst from the goal mouth and fall.
export function makeConfetti(x, y) {
  const rng = mulberry32((Math.random() * 1e9) | 0);
  const pieces = [];
  const colors = ['#ffd23e', '#e23b3b', '#2f6fe0', '#ffffff', '#3da33d', '#ff8ad8'];
  for (let i = 0; i < 160; i++) {
    pieces.push({
      x,
      y,
      vx: (rng() - 0.5) * 9,
      vy: -2 - rng() * 7,
      w: 4 + rng() * 5,
      h: 3 + rng() * 4,
      color: colors[i % colors.length],
      rot: rng() * Math.PI * 2,
      vr: (rng() - 0.5) * 0.3,
      life: 1,
    });
  }
  return pieces;
}

export function updateConfetti(pieces) {
  for (const c of pieces) {
    c.x += c.vx;
    c.y += c.vy;
    c.vy += 0.16;
    c.vx *= 0.985;
    c.rot += c.vr;
    c.life -= 0.008;
  }
  return pieces.filter((c) => c.life > 0 && c.y < VIEW_H + 20);
}

export function drawConfetti(ctx, pieces) {
  for (const c of pieces) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.globalAlpha = Math.max(0, Math.min(1, c.life));
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}
