// Ball physics: position, velocity, height (z) and spin-free bounce.
// A shot rises: it leaves the ground with an upward velocity and falls
// back under gravity, so a shot visibly lifts while its shadow stays on
// the grass. Friction slows the roll; a pass keeps its pace until it
// reaches a foot or the line.

import { BALL_GRAVITY, BALL_RADIUS, PITCH, clamp } from './config.js';

export function makeBall() {
  return {
    x: PITCH.x + PITCH.w / 2,
    y: PITCH.y + PITCH.h / 2,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    // Who touched it last ('home' | 'away' | null) — decides restarts.
    lastTouch: null,
    // True while the ball is travelling from a pass or shot, so a
    // receiver can trap it instead of it bouncing off them.
    live: false,
    // The player this pass is meant for, if any.
    target: null,
  };
}

export function resetBall(ball, x, y) {
  ball.x = x;
  ball.y = y;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.live = false;
  ball.target = null;
}

export function kickBall(ball, vx, vy, vz, target) {
  ball.vx = vx;
  ball.vy = vy;
  ball.vz = vz || 0;
  ball.live = true;
  ball.target = target || null;
}

export function ballSpeed(ball) {
  return Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
}

export function stepBall(ball, dt) {
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  // Rolling friction: exponential decay, tuned so a pass travels but a
  // loose ball dies before the line.
  const damp = Math.pow(0.42, dt);
  ball.vx *= damp;
  ball.vy *= damp;
  if (ball.z > 0 || ball.vz > 0) {
    ball.z += ball.vz * dt;
    ball.vz -= BALL_GRAVITY * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      // A small bounce keeps a hard shot lively; a soft ball just lands.
      ball.vz = ball.vz < -260 ? -ball.vz * 0.32 : 0;
    }
  }
  if (ballSpeed(ball) < 6) {
    ball.vx = 0;
    ball.vy = 0;
    ball.live = false;
  }
  ball.x = clamp(ball.x, -80, PITCH.x + PITCH.w + 80);
  ball.y = clamp(ball.y, -80, PITCH.y + PITCH.h + 80);
}

export function drawBall(ctx, ball) {
  const lift = ball.z;
  // Shadow stays on the grass and shrinks as the ball rises.
  const shadowScale = clamp(1 - lift / 320, 0.55, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 4, BALL_RADIUS * shadowScale, BALL_RADIUS * 0.45 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  const by = ball.y - lift;
  // Ball: white with black pentagon patches, plus a motion streak when fast.
  const speed = ballSpeed(ball);
  if (speed > 260) {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ball.x - (ball.vx / speed) * 26, by - (ball.vy / speed) * 26);
    ctx.lineTo(ball.x - (ball.vx / speed) * 8, by - (ball.vy / speed) * 8);
    ctx.stroke();
  }
  ctx.fillStyle = '#f8f8f8';
  ctx.strokeStyle = '#1c1c1c';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(ball.x, by, BALL_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#1c1c1c';
  ctx.beginPath();
  ctx.arc(ball.x - 2, by - 2, 2.6, 0, Math.PI * 2);
  ctx.arc(ball.x + 3.5, by + 2.5, 2, 0, Math.PI * 2);
  ctx.fill();
}
