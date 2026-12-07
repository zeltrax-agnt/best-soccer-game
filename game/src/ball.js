// ball.js — the ball: position, velocity, lift, friction and goal checks.
// One job: make the ball move like a ball and say when it crosses the line.

import { PITCH, GOAL_HALF, GOAL_DEPTH, PHYSICS } from './config.js';

export function makeBall() {
  return {
    x: PITCH.x + PITCH.w / 2,
    y: PITCH.y + PITCH.h / 2,
    vx: 0,
    vy: 0,
    z: 0, // height above the pitch; a shot lifts the ball, gravity brings it down
    vz: 0,
    spin: 0,
    r: 8,
    owner: null, // the player currently dribbling it, or null when loose
    lastTouch: null,
    looseTimer: 0,
  };
}

export function resetBall(ball, x, y) {
  ball.x = x;
  ball.y = y;
  ball.vx = 0;
  ball.vy = 0;
  ball.z = 0;
  ball.vz = 0;
  ball.owner = null;
  ball.lastTouch = null;
  ball.looseTimer = 0;
}

// Kick the ball in a direction. power scales speed; lift makes a shot rise.
export function kickBall(ball, dx, dy, power, lift, kicker) {
  const len = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / len) * power;
  ball.vy = (dy / len) * power;
  ball.vz = lift;
  ball.owner = null;
  ball.lastTouch = kicker;
  ball.looseTimer = 0;
}

export function updateBall(ball) {
  if (ball.owner) {
    // Dribbling: the ball rides just ahead of its owner's feet.
    const o = ball.owner;
    ball.x = o.x + o.faceX * 16;
    ball.y = o.y + o.faceY * 16;
    ball.vx = 0;
    ball.vy = 0;
    ball.z = 0;
    ball.vz = 0;
    return;
  }
  ball.x += ball.vx;
  ball.y += ball.vy;
  ball.z += ball.vz;
  ball.vz -= PHYSICS.gravity;
  if (ball.z <= 0) {
    ball.z = 0;
    ball.vz = 0;
  }
  ball.vx *= PHYSICS.ballFriction;
  ball.vy *= PHYSICS.ballFriction;
  if (Math.hypot(ball.vx, ball.vy) < PHYSICS.ballStop) {
    ball.vx = 0;
    ball.vy = 0;
  }
  ball.spin += Math.hypot(ball.vx, ball.vy) * 0.02;
  ball.looseTimer += 1;

  // Walls: the ball bounces off the touchlines, but may enter the goal mouth.
  const top = PITCH.y;
  const bottom = PITCH.y + PITCH.h;
  const left = PITCH.x;
  const right = PITCH.x + PITCH.w;
  const midY = PITCH.y + PITCH.h / 2;
  const inMouth = Math.abs(ball.y - midY) < GOAL_HALF;
  if (ball.y < top + ball.r) { ball.y = top + ball.r; ball.vy = Math.abs(ball.vy) * 0.7; }
  if (ball.y > bottom - ball.r) { ball.y = bottom - ball.r; ball.vy = -Math.abs(ball.vy) * 0.7; }
  if (ball.x < left + ball.r && !inMouth) { ball.x = left + ball.r; ball.vx = Math.abs(ball.vx) * 0.7; }
  if (ball.x > right - ball.r && !inMouth) { ball.x = right - ball.r; ball.vx = -Math.abs(ball.vx) * 0.7; }
  // Behind the goal line the net stops it.
  if (ball.x < left - GOAL_DEPTH) { ball.x = left - GOAL_DEPTH; ball.vx = 0; }
  if (ball.x > right + GOAL_DEPTH) { ball.x = right + GOAL_DEPTH; ball.vx = 0; }
}

// Which goal, if any, has the ball just crossed? Returns 'home' | 'away' | null.
// Home attacks right, so a ball crossing the right line scores for home.
export function crossedGoalLine(ball) {
  const midY = PITCH.y + PITCH.h / 2;
  if (Math.abs(ball.y - midY) >= GOAL_HALF) return null;
  if (ball.x <= PITCH.x - 2) return 'away';
  if (ball.x >= PITCH.x + PITCH.w + 2) return 'home';
  return null;
}

export function drawBall(ctx, ball) {
  // Shadow stays on the grass and shrinks as the ball rises.
  const shrink = 1 - Math.min(0.55, ball.z / 120);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 4, ball.r * shrink, ball.r * 0.45 * shrink, 0, 0, Math.PI * 2);
  ctx.fill();
  const by = ball.y - ball.z;
  const g = ctx.createRadialGradient(ball.x - 3, by - 3, 1, ball.x, by, ball.r + 1);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.7, '#e8e8e8');
  g.addColorStop(1, '#9a9a9a');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(ball.x, by, ball.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Pentagons that rotate with the roll, so the ball reads at speed.
  ctx.fillStyle = '#1c1c1c';
  const a = ball.spin;
  for (let i = 0; i < 3; i++) {
    const ang = a + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(ball.x + Math.cos(ang) * 4.5, by + Math.sin(ang) * 4.5, 2.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(ball.x, by, 2, 0, Math.PI * 2);
  ctx.fill();
}
