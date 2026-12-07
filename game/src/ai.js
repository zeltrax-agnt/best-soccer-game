// ai.js — the brains off the ball: runs, pressing, marking, shooting, goalkeeping.
// One job: decide where every non-controlled player goes and when it strikes.

import { PITCH, GOAL_HALF, PHYSICS, TEAMS } from './config.js';
import { moveToward, doPass, doShoot, tryTackle } from './players.js';
import { kickBall } from './ball.js';

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function goalTarget(teamKey) {
  const dir = TEAMS[teamKey].attackDir;
  return { x: dir === 1 ? PITCH.x + PITCH.w : PITCH.x, y: PITCH.y + PITCH.h / 2 };
}

function ownGoal(teamKey) {
  const dir = TEAMS[teamKey].attackDir;
  return { x: dir === 1 ? PITCH.x : PITCH.x + PITCH.w, y: PITCH.y + PITCH.h / 2 };
}

// The goalkeeper: hold the line between the ball and the centre of its goal,
// step out when the ball is close, and dive at a shot that is already flying.
export function updateGoalkeeper(gk, ball, dt) {
  const goal = ownGoal(gk.team);
  const lineX = goal.x + (TEAMS[gk.team].attackDir === 1 ? 26 : -26);
  // Stay on the ball-goal line, a step off the line, tracking the ball.
  const t = 0.32;
  const tx = lineX + (ball.x - goal.x) * 0.06;
  const ty = goal.y + (ball.y - goal.y) * t;
  let speed = PHYSICS.playerSpeed * 0.9;
  // A loose ball rolling at the goal: rush it.
  const ballComing = !ball.owner && ball.vx !== 0;
  if (ballComing) {
    const toGoal = (TEAMS[gk.team].attackDir === 1 ? ball.vx < 0 : ball.vx > 0);
    if (toGoal && dist(ball, gk) < 230) {
      moveToward(gk, ball.x, ball.y, PHYSICS.sprintSpeed);
      return;
    }
  }
  // Dive: a fast ball inside the box gets a burst toward its line.
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  if (!ball.owner && ballSpeed > 8 && dist(ball, gk) < 230) {
    const ahead = 10;
    moveToward(gk, ball.x + ball.vx * ahead * 0.1, ball.y + ball.vy * ahead * 0.1, PHYSICS.sprintSpeed * 1.2);
    return;
  }
  // An opponent carrying the ball close in: step out to cut the angle.
  if (ball.owner && ball.owner.team !== gk.team && dist(ball.owner, gk) < 200) {
    moveToward(gk, ball.x, ball.y, PHYSICS.playerSpeed);
    return;
  }
  moveToward(gk, tx, ty, speed);
}

// An outfield AI player. `controlled` is the human's player; `hasBall` is the
// ball's owner. Teammates of the carrier make runs into space; the rest of
// the team holds shape. Defenders press the carrier, mark runners, or drop.
export function updateOutfieldAI(p, ball, players, controlled, frame) {
  const team = TEAMS[p.team];
  const hasBall = ball.owner === p;
  const myTeamHasBall = ball.owner && ball.owner.team === p.team;
  const carrier = ball.owner;

  if (hasBall) {
    // Carry it up the pitch; shoot from range, pass when pressed.
    const goal = goalTarget(p.team);
    const dGoal = dist(p, goal);
    const nearestFoe = players
      .filter((q) => q.team !== p.team && q.role !== 'GK')
      .reduce((best, q) => (dist(p, q) < dist(p, best) ? q : best));
    if (dGoal < 210 && frame % 55 === 0) {
      doShoot(ball, p);
      return;
    }
    if (dist(p, nearestFoe) < 34 && frame % 45 === 0) {
      const mate = players.filter((q) => q.team === p.team && q !== p && q.role !== 'GK');
      doPass(ball, p, mate, null);
      return;
    }
    // Dribble toward goal, veering away from the nearest opponent.
    const away = { x: p.x - nearestFoe.x, y: p.y - nearestFoe.y };
    const al = Math.hypot(away.x, away.y) || 1;
    const tx = p.x + (goal.x - p.x) * 0.02 + (away.x / al) * 6;
    const ty = p.y + (goal.y - p.y) * 0.02 + (away.y / al) * 6;
    moveToward(p, tx, ty, PHYSICS.dribbleSpeed);
    return;
  }

  if (myTeamHasBall && carrier) {
    // Make a run: push ahead of the carrier, into the channel away from it.
    const ahead = team.attackDir * 90;
    const lane = p.slot % 2 === 0 ? -70 : 70;
    const tx = Math.max(PITCH.x + 20, Math.min(PITCH.x + PITCH.w - 20, carrier.x + ahead));
    const ty = Math.max(PITCH.y + 30, Math.min(PITCH.y + PITCH.h - 30, carrier.y + lane));
    // Drift back toward the anchor so runs do not all pile up.
    const mx = tx * 0.65 + p.homeX * 0.35;
    const my = ty * 0.65 + p.homeY * 0.35;
    moveToward(p, mx, my, PHYSICS.playerSpeed * 0.85);
    return;
  }

  if (carrier) {
    // Defending: the closest outfield player presses, the next marks a runner.
    const foes = players.filter((q) => q.team === p.team && q.role !== 'GK' && q !== controlled);
    const presser = foes.reduce((best, q) => (dist(q, carrier) < dist(best, carrier) ? q : best), foes[0]);
    if (p === presser) {
      moveToward(p, carrier.x, carrier.y, PHYSICS.sprintSpeed * 0.92);
      tryTackle(ball, p);
      return;
    }
    // Mark the most advanced runner, goal-side.
    const runners = players.filter((q) => q.team !== p.team && q.role !== 'GK');
    const runner = runners.reduce((best, q) => (dist(q, goalTarget(p.team)) < dist(best, goalTarget(p.team)) ? q : best), runners[0]);
    if (runner) {
      const gx = goalTarget(p.team).x;
      const mx = runner.x + (gx - runner.x) * 0.12;
      const my = runner.y + (PITCH.y + PITCH.h / 2 - runner.y) * 0.12;
      moveToward(p, mx, my, PHYSICS.playerSpeed);
      return;
    }
  }

  // Loose ball: the nearest player of each side chases it.
  if (!carrier) {
    const mates = players.filter((q) => q.team === p.team && q.role !== 'GK');
    const chaser = mates.reduce((best, q) => (dist(q, ball) < dist(best, ball) ? q : best), mates[0]);
    if (p === chaser) {
      moveToward(p, ball.x, ball.y, PHYSICS.sprintSpeed * 0.95);
      return;
    }
  }

  // Otherwise hold the shape, shading toward the ball's side of the pitch.
  const shadeX = p.homeX + (ball.x - (PITCH.x + PITCH.w / 2)) * 0.12;
  const shadeY = p.homeY + (ball.y - (PITCH.y + PITCH.h / 2)) * 0.18;
  moveToward(p, shadeX, shadeY, PHYSICS.playerSpeed * 0.8);
}

// When the ball is loose and an AI player reaches it, it traps it.
export function tryTrap(ball, p) {
  if (ball.owner) return;
  if (ball.z > 26) return; // a rising shot cannot be trapped
  if (dist(p, ball) < PHYSICS.trapRange) {
    ball.owner = p;
    ball.vx = 0;
    ball.vy = 0;
    ball.z = 0;
    ball.vz = 0;
  }
}
