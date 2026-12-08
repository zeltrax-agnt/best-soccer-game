// Players: creation, movement, stamina, trapping and rendering.
// A player is one body with a role, a home slot and a stamina tank.
// Stamina shapes decisions: sprinting drains it, and below 25 a player
// runs slower, so a sprint is a commitment, not a free gear.

import {
  FORMATION, LOW_STAMINA_SPEED, PITCH, PLAYER_RADIUS, SPRINT_DRAIN,
  SPRINT_SPEED, STAMINA_REGEN, WALK_SPEED, clamp, slotPosition,
} from './config.js';

let nextNumber = 1;

export function makeTeam(teamDef, dir) {
  const players = FORMATION.map((slot, i) => {
    const home = slotPosition(slot, dir);
    return {
      id: `${teamDef.short}-${i}`,
      team: teamDef,
      dir,
      role: slot.role,
      number: nextNumber++,
      x: home.x,
      y: home.y,
      homeX: home.x,
      homeY: home.y,
      shift: slot.hold,
      vx: 0,
      vy: 0,
      stamina: 100,
      sprinting: false,
      // Diving goalkeeper state: null, or {tx, ty, t}.
      dive: null,
      // Facing angle, for the little direction tick on the shirt.
      face: dir === 1 ? 0 : Math.PI,
      // A run in behind: the target point the player is sprinting to.
      runTarget: null,
    };
  });
  return { def: teamDef, dir, players };
}

export function resetTeamPositions(team, ballX, ballY) {
  for (const p of team.players) {
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.dive = null;
    p.runTarget = null;
    p.stamina = Math.max(p.stamina, 60);
  }
}

// Move a player toward (tx, ty) at up to `speed`, with stamina applied.
// Returns true when the player arrived within 6px.
export function moveToward(p, tx, ty, speed, dt, wantSprint) {
  const dx = tx - p.x, dy = ty - p.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d < 6) {
    p.vx = 0; p.vy = 0;
    return true;
  }
  let sp = speed;
  p.sprinting = false;
  if (wantSprint && p.stamina > 8) {
    sp = SPRINT_SPEED;
    p.stamina = Math.max(0, p.stamina - SPRINT_DRAIN * dt);
    p.sprinting = true;
  } else {
    p.stamina = Math.min(100, p.stamina + STAMINA_REGEN * dt);
  }
  if (p.stamina < 25) sp *= LOW_STAMINA_SPEED;
  const step = Math.min(d, sp * dt);
  p.vx = (dx / d) * sp;
  p.vy = (dy / d) * sp;
  p.x += (dx / d) * step;
  p.y += (dy / d) * step;
  p.face = Math.atan2(dy, dx);
  return false;
}

// Direct velocity movement (human control): the player runs where the
// stick points, stamina still governing the sprint gear.
export function moveWithVelocity(p, mx, my, dt) {
  if (mx === 0 && my === 0) {
    p.vx = 0; p.vy = 0;
    p.stamina = Math.min(100, p.stamina + STAMINA_REGEN * dt);
    p.sprinting = false;
    return;
  }
  let sp = WALK_SPEED;
  p.sprinting = false;
  if (p.wantSprint && p.stamina > 8) {
    sp = SPRINT_SPEED;
    p.stamina = Math.max(0, p.stamina - SPRINT_DRAIN * dt);
    p.sprinting = true;
  } else {
    p.stamina = Math.min(100, p.stamina + STAMINA_REGEN * dt);
  }
  if (p.stamina < 25) sp *= LOW_STAMINA_SPEED;
  p.vx = mx * sp;
  p.vy = my * sp;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.face = Math.atan2(my, mx);
}

// Keep a player inside the pitch (goalkeepers may step a little behind
// their line to collect a ball).
export function clampToPitch(p, margin) {
  p.x = clamp(p.x, PITCH.x - margin, PITCH.x + PITCH.w + margin);
  p.y = clamp(p.y, PITCH.y - margin, PITCH.y + PITCH.h + margin);
}

export function drawPlayer(ctx, p, isControlled, isBallCarrier) {
  // Selection ring under the controlled player.
  if (isControlled) {
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_RADIUS + 6, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Diving keeper stretches toward the ball; everyone else is a circle.
  const stretch = p.dive ? 1.35 : 1;
  ctx.save();
  ctx.translate(p.x, p.y);
  if (p.dive) ctx.rotate(Math.atan2(p.dive.ty - p.y, p.dive.tx - p.x));
  ctx.scale(stretch, 1 / Math.sqrt(stretch));
  ctx.fillStyle = p.team.kit;
  ctx.strokeStyle = p.team.kitTrim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, PLAYER_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Shirt number, white on the kit.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.number), 0, 0.5);
  ctx.restore();
  // Goalkeeper gloves: a small white cuff so the keeper reads at a glance.
  if (p.role === 'GK') {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(p.x - 9, p.y - 9, 3, 0, Math.PI * 2);
    ctx.arc(p.x + 9, p.y - 9, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Ball carrier gets a tiny white marker above the head.
  if (isBallCarrier) {
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - PLAYER_RADIUS - 12);
    ctx.lineTo(p.x - 5, p.y - PLAYER_RADIUS - 4);
    ctx.lineTo(p.x + 5, p.y - PLAYER_RADIUS - 4);
    ctx.closePath();
    ctx.fill();
  }
  // Sprint puff: a couple of dust dots behind a sprinting player.
  if (p.sprinting) {
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.arc(p.x - p.vx * 0.03, p.y - p.vy * 0.03 + 8, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}
