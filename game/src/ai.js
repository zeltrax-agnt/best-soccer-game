// Team AI: formation discipline, pressing, marking, runs in behind,
// through balls, and a goalkeeper that positions and dives.
// The same brain drives the away team always, and the home team when
// nobody is controlling it (demo mode) or for the four outfield players
// who are not the human's controlled player.

import {
  GK_DIVE_SPEED, GK_REACT_RANGE, GOAL_MOUTH, PITCH, SHIFT, WALK_SPEED,
  clamp, dist, pitchCenterY,
} from './config.js';
import { moveToward } from './players.js';

function ownGoalX(team) {
  return team.dir === 1 ? PITCH.x : PITCH.x + PITCH.w;
}
function oppGoalX(team) {
  return team.dir === 1 ? PITCH.x + PITCH.w : PITCH.x;
}

// Where a player should stand when the team does not have the ball:
// the home slot, slid toward the ball by the role's shift, and dropped
// deeper when the opponents are attacking.
export function homeSlotPosition(p, ball) {
  const shift = SHIFT[p.role] ?? 0.4;
  const bx = p.homeX + (ball.x - p.homeX) * shift * 0.55;
  const by = p.homeY + (ball.y - p.homeY) * shift * 0.45;
  return { x: bx, y: by };
}

// Where a player should stand when the team has the ball: push up, spread
// wide, and the forward makes runs in behind the defence.
export function attackingPosition(p, ball, team) {
  const up = 0.16 * PITCH.w * team.dir;
  let x = p.homeX + up * (p.role === 'FW' ? 1.4 : p.role === 'MF' ? 1 : 0.4);
  let y = p.homeY + (ball.y - p.homeY) * 0.25;
  if (p.runTarget) {
    x = p.runTarget.x;
    y = p.runTarget.y;
  }
  return { x, y };
}

// Pick the teammate to control when defending: the one who can reach the
// ball soonest, with a small bonus for the current controlled player so
// control does not flicker every frame.
export function pickDefender(team, ball, current) {
  let best = null;
  let bestScore = Infinity;
  for (const p of team.players) {
    if (p.role === 'GK') continue;
    const d = dist(p.x, p.y, ball.x, ball.y);
    const score = d - (p === current ? 26 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best || team.players[1];
}

// The keeper's job: stand on the line between the ball and the middle of
// the goal, a step off the line; when a shot comes in on target, dive.
export function updateGoalkeeper(gk, ball, dt) {
  const gx = ownGoalX({ dir: gk.dir });
  const cy = pitchCenterY();
  if (gk.dive) {
    const d = gk.dive;
    d.t += dt;
    const k = Math.min(1, d.t / 0.45);
    // A dive is a lunge, not a teleport: the keeper covers part of the
    // way, and his read of the shot is imperfect — a corner finish beats him.
    gk.x += (d.tx - gk.x) * Math.min(1, dt * 3);
    gk.y += (d.ty - gk.y) * Math.min(1, dt * 3);
    if (k >= 1) gk.dive = null;
    return;
  }
  // Position: a step off the line, shading toward the ball's angle.
  const t = clamp((ball.y - cy) / (GOAL_MOUTH * 1.6), -1, 1);
  const baseX = gx + (gk.dir === 1 ? 14 : -14);
  const tx = baseX;
  const ty = cy + t * 46;
  moveToward(gk, tx, ty, WALK_SPEED * 0.9, dt, false);
  // Dive at a live shot heading for the goal.
  if (ball.live && ball.z < 50) {
    const headingToGoal = gk.dir === 1 ? ball.vx < -120 : ball.vx > 120;
    const dBall = dist(gk.x, gk.y, ball.x, ball.y);
    if (headingToGoal && dBall < GK_REACT_RANGE) {
      // Where will the ball cross the goal line?
      const goalX = gx;
      const steps = Math.abs((goalX - ball.x) / (ball.vx || 1));
      const crossY = ball.y + ball.vy * steps;
      if (Math.abs(crossY - cy) < GOAL_MOUTH / 2 + 12) {
        // The read is imperfect: a corner finish beats the dive.
        const diveY = clamp(crossY + (Math.random() - 0.5) * 44, cy - GOAL_MOUTH / 2, cy + GOAL_MOUTH / 2);
        gk.dive = { tx: goalX + (gk.dir === 1 ? 6 : -6), ty: diveY, t: 0 };
      }
    }
  }
}

// One AI tick for a single outfield player.
export function updateOutfield(p, ctx, dt) {
  const { ball, team, oppTeam, carrier, rng } = ctx;
  const hasBall = carrier && carrier.team === team.def;
  const iAmCarrier = carrier === p;

  // A runner in behind: when a teammate has the ball and I am the forward,
  // sprint past the defence toward the far goal.
  if (hasBall && !iAmCarrier && p.role === 'FW' && !p.runTarget) {
    if (rng() < dt * 0.5) {
      p.runTarget = {
        x: clamp(ball.x + team.dir * 260, PITCH.x + 60, PITCH.x + PITCH.w - 60),
        y: clamp(ball.y + (rng() - 0.5) * 280, PITCH.y + 50, PITCH.y + PITCH.h - 50),
      };
    }
  }
  if (p.runTarget) {
    const arrived = moveToward(p, p.runTarget.x, p.runTarget.y, WALK_SPEED * 1.15, dt, true);
    if (arrived || (hasBall === false && rng() < dt * 0.2)) p.runTarget = null;
    return;
  }

  // A live pass aimed at me: run onto it instead of holding my slot.
  if (ball.live && ball.target === p) {
    const ix = ball.x + ball.vx * 0.12;
    const iy = ball.y + ball.vy * 0.12;
    moveToward(p, ix, iy, WALK_SPEED * 1.05, dt, true);
    return;
  }

  // Loose ball: the nearest player on each team chases it, the second
  // nearest supports a few steps behind — nobody stands and watches.
  if (!carrier) {
    const mates = team.players.filter((q) => q.role !== 'GK');
    const myDist = dist(p.x, p.y, ball.x, ball.y);
    const myRank = mates.filter((q) => dist(q.x, q.y, ball.x, ball.y) < myDist).length;
    if (myRank === 0) {
      moveToward(p, ball.x, ball.y, WALK_SPEED * 1.05, dt, myDist > 120);
      return;
    }
    if (myRank === 1) {
      moveToward(p, ball.x - team.dir * 60, clamp(ball.y, PITCH.y + 40, PITCH.y + PITCH.h - 40), WALK_SPEED * 0.9, dt, false);
      return;
    }
  }

  if (iAmCarrier) {
    // Carry the ball: dribble toward the goal, shoot when close, pass
    // when pressed or when a runner is free.
    const goalX = oppGoalX(team);
    const cy = pitchCenterY();
    const dGoal = dist(p.x, p.y, goalX, cy);
    const presser = nearestOpponent(p, oppTeam);
    const pressed = presser && dist(p.x, p.y, presser.x, presser.y) < 55;
    if (dGoal < 300 && rng() < dt * 1.4) {
      ctx.wantShoot = p;
    } else if (pressed && rng() < dt * 1.5) {
      ctx.wantPass = p;
    } else if (dGoal < 520 && rng() < dt * 0.25) {
      ctx.wantPass = p;
    }
    // Dribble: veer toward the goal, away from the nearest presser.
    let tx = p.x + team.dir * 130;
    let ty = cy + (p.y - cy) * 0.55;
    if (presser && dist(p.x, p.y, presser.x, presser.y) < 90) {
      ty += (p.y < presser.y ? -70 : 70);
    }
    moveToward(p, tx, clamp(ty, PITCH.y + 30, PITCH.y + PITCH.h - 30), WALK_SPEED * 0.95, dt, false);
    return;
  }

  if (hasBall) {
    // Support: move into space — a wide lane ahead of the ball.
    const pos = attackingPosition(p, ball, team);
    moveToward(p, pos.x, pos.y, WALK_SPEED * 0.85, dt, false);
    return;
  }

  // Defending: the nearest two press the carrier, the rest mark and
  // hold the shape between ball and goal.
  const carrierP = carrier;
  const dCarrier = carrierP ? dist(p.x, p.y, carrierP.x, carrierP.y) : Infinity;
  const mates = team.players.filter((q) => q !== p && q.role !== 'GK');
  const myRank = mates.filter((q) => dist(q.x, q.y, carrierP ? carrierP.x : ball.x, carrierP ? carrierP.y : ball.y) < dCarrier).length;
  if (carrierP && myRank < 1 && dCarrier < 420) {
    // Press the ball carrier, cutting the lane to our goal.
    const gx = ownGoalX(team);
    const tx = carrierP.x + (gx - carrierP.x) * 0.12;
    const ty = carrierP.y + (pitchCenterY() - carrierP.y) * 0.12;
    moveToward(p, tx, ty, WALK_SPEED * 1.08, dt, dCarrier > 140);
    return;
  }
  if (carrierP && myRank === 1 && dCarrier < 300) {
    // Second man: mark the carrier's nearest passing option, cutting
    // the lane between them.
    const options = oppTeam.players.filter((q) => q !== carrierP && q.role !== 'GK');
    let nearest = null;
    let nd = Infinity;
    for (const q of options) {
      const d = dist(q.x, q.y, carrierP.x, carrierP.y);
      if (d < nd) { nd = d; nearest = q; }
    }
    if (nearest) {
      moveToward(p, nearest.x + (carrierP.x - nearest.x) * 0.15, nearest.y, WALK_SPEED, dt, false);
      return;
    }
  }
  const slot = homeSlotPosition(p, ball);
  moveToward(p, slot.x, slot.y, WALK_SPEED * 0.8, dt, false);
}

function nearestOpponent(p, oppTeam) {
  let best = null;
  let bestD = Infinity;
  for (const q of oppTeam.players) {
    const d = dist(p.x, p.y, q.x, q.y);
    if (d < bestD) {
      bestD = d;
      best = q;
    }
  }
  return best;
}
