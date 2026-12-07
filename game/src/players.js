// players.js — the footballers: bodies, stamina, switching, passing, shooting.
// One job: what a player is and how one moves, dribbles and strikes the ball.

import { PITCH, FORMATION, PHYSICS, TEAMS } from './config.js';
import { kickBall } from './ball.js';
import { kickThump } from './audio.js';

let nextId = 1;

export function makePlayer(teamKey, slot) {
  const team = TEAMS[teamKey];
  const f = FORMATION[slot];
  return {
    id: nextId++,
    team: teamKey,
    role: f.role,
    slot,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    faceX: team.attackDir,
    faceY: 0,
    stamina: PHYSICS.staminaMax,
    sprinting: false,
    tackleCooldown: 0,
    controlled: false,
    homeX: 0, // formation anchor, in pitch coordinates
    homeY: 0,
    r: 13,
  };
}

export function placeTeam(players, teamKey) {
  const team = TEAMS[teamKey];
  for (const p of players) {
    if (p.team !== teamKey) continue;
    const f = FORMATION[p.slot];
    // x grows toward the goal this team attacks; flip for the away side.
    const fx = team.attackDir === 1 ? f.x : 1 - f.x;
    p.homeX = PITCH.x + fx * PITCH.w;
    p.homeY = PITCH.y + f.y * PITCH.h;
    p.x = p.homeX;
    p.y = p.homeY;
    p.faceX = team.attackDir;
    p.faceY = 0;
    p.stamina = PHYSICS.staminaMax;
    p.tackleCooldown = 0;
  }
}

export function makeTeams() {
  const players = [];
  for (let i = 0; i < 5; i++) players.push(makePlayer('home', i));
  for (let i = 0; i < 5; i++) players.push(makePlayer('away', i));
  placeTeam(players, 'home');
  placeTeam(players, 'away');
  return players;
}

export function clampToPitch(p) {
  p.x = Math.max(PITCH.x + p.r, Math.min(PITCH.x + PITCH.w - p.r, p.x));
  p.y = Math.max(PITCH.y + p.r, Math.min(PITCH.y + PITCH.h - p.r, p.y));
}

// Move a player toward a target point at up to `speed`, facing the way it runs.
export function moveToward(p, tx, ty, speed) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 1.5) return;
  const s = Math.min(speed, d);
  p.x += (dx / d) * s;
  p.y += (dy / d) * s;
  p.faceX = dx / d;
  p.faceY = dy / d;
  clampToPitch(p);
}

// The human-controlled player: arrows/WASD move, Shift sprints on stamina.
export function updateControlled(p, mv, sprintKey) {
  const wantSprint = sprintKey && p.stamina > 1 && (mv.x !== 0 || mv.y !== 0);
  const speed = wantSprint ? PHYSICS.sprintSpeed : PHYSICS.playerSpeed;
  p.sprinting = wantSprint;
  if (wantSprint) p.stamina = Math.max(0, p.stamina - PHYSICS.staminaDrain);
  else p.stamina = Math.min(PHYSICS.staminaMax, p.stamina + PHYSICS.staminaRefill);
  if (mv.x !== 0 || mv.y !== 0) {
    p.x += mv.x * speed;
    p.y += mv.y * speed;
    p.faceX = mv.x;
    p.faceY = mv.y;
    clampToPitch(p);
  }
  if (p.tackleCooldown > 0) p.tackleCooldown -= 1;
}

// Pass to the teammate best placed in the direction the player faces
// (or toward the mouse click when one is given). Returns the receiver.
export function doPass(ball, passer, teammates, aim) {
  const candidates = teammates.filter((t) => t !== passer && t.role !== 'GK');
  if (candidates.length === 0) return null;
  let best = null;
  let bestScore = -Infinity;
  for (const t of candidates) {
    const dx = t.x - passer.x;
    const dy = t.y - passer.y;
    const d = Math.hypot(dx, dy) || 1;
    let score = -d * 0.6;
    if (aim) {
      const ax = aim.x - passer.x;
      const ay = aim.y - passer.y;
      const ad = Math.hypot(ax, ay) || 1;
      score += ((dx * ax + dy * ay) / (d * ad)) * 160;
    } else {
      score += ((dx * passer.faceX + dy * passer.faceY) / d) * 160;
    }
    // Prefer a teammate ahead of the ball, making a run.
    if (passer.team === 'home' ? t.x > passer.x : t.x < passer.x) score += 40;
    if (score > bestScore) { bestScore = score; best = t; }
  }
  if (!best) return null;
  kickBall(ball, best.x - passer.x, best.y - passer.y, PHYSICS.passSpeed, 0, passer);
  kickThump(0.4);
  return best;
}

// Shoot at the goal this team attacks, aiming off-centre so the keeper has
// to move — and sometimes missing wide, so not every shot is a goal.
// The shot rises: it leaves the ground and comes down before the line.
export function doShoot(ball, shooter) {
  const team = TEAMS[shooter.team];
  const goalX = team.attackDir === 1 ? PITCH.x + PITCH.w : PITCH.x;
  const midY = PITCH.y + PITCH.h / 2;
  const wide = Math.random() < 0.22; // about one shot in five misses the mouth
  const off = wide ? 58 + Math.random() * 18 : 14 + Math.random() * 30;
  const aimY = midY + (shooter.y < midY ? -off : off);
  kickBall(ball, goalX - shooter.x, aimY - shooter.y, PHYSICS.shootSpeed, PHYSICS.shootLift, shooter);
  kickThump(1);
}

// A defender close to the ball carrier can win it with a tackle.
export function tryTackle(ball, defender) {
  if (!ball.owner || ball.owner.team === defender.team) return false;
  if (defender.tackleCooldown > 0) return false;
  const d = Math.hypot(ball.owner.x - defender.x, ball.owner.y - defender.y);
  if (d > PHYSICS.tackleRange) return false;
  defender.tackleCooldown = 45;
  ball.owner = defender;
  ball.lastTouch = defender;
  return true;
}

export function drawPlayer(ctx, p, isControlled) {
  const team = TEAMS[p.team];
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 9, 12, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Stamina ring under the controlled player.
  if (isControlled) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 19, -Math.PI / 2, -Math.PI / 2 + (p.stamina / 100) * Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffe14d';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 24, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Body: kit shirt, shorts, head, kit number.
  ctx.fillStyle = team.shorts;
  ctx.beginPath();
  ctx.arc(p.x, p.y + 7, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = team.kit;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.kitTrim;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#f2c89b';
  ctx.beginPath();
  ctx.arc(p.x, p.y - 4, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = team.kitTrim;
  ctx.font = 'bold 11px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.slot + 1), p.x, p.y + 1);
  if (p.role === 'GK') {
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 9px Arial, sans-serif';
    ctx.fillText('GK', p.x, p.y - 20);
  }
}
