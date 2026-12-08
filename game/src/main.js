// Striker's Derby — main loop and match flow.
// A 5v5 soccer game: formations, through balls, diving keepers, stamina,
// kickoff resets after goals, and a full-time screen with match stats.
// Human controls the Crimson Comets (red, attacking right); the Azure
// Arrows (blue) are AI. ?demo=1 lets the AI run both teams.

import {
  AWAY, BALL_RADIUS, CROSSBAR_Z, GOAL_MOUTH, HOME, MATCH_SECONDS, PASS_SPEED,
  PITCH, PLAYER_RADIUS, SHOT_LIFT, SHOT_SPEED, THROUGH_SPEED, VIEW_H, VIEW_W,
  clamp, dist, makeRng, pitchCenterY,
} from './config.js';
import { ballSpeed, drawBall, kickBall, makeBall, resetBall, stepBall } from './ball.js';
import { clampToPitch, drawPlayer, makeTeam, moveToward, moveWithVelocity, resetTeamPositions } from './players.js';
import { pickDefender, updateGoalkeeper, updateOutfield } from './ai.js';
import { drawCrowd, drawPitch } from './pitch.js';
import { drawFullTime, drawGoalBanner, drawKickoffBanner, drawScoreboard, drawStaminaBar, drawTitleHint, formatClock } from './ui.js';
import { bindInput, consumeClick, consumeKey, keys, moveVector, mouse, passPressed, restartPressed, shootPressed, sprintHeld } from './input.js';
import { playCrowdSwell, playKick, playWhistle, setCrowdBed, unlockAudio } from './audio.js';

const params = new URLSearchParams(location.search);
const SEED = parseInt(params.get('seed') || '7', 10);
const DEMO = params.get('demo') === '1';
const SHOT = params.get('shot') || '';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
bindInput(canvas);

const rng = makeRng(SEED);

const home = makeTeam(HOME, 1);
const away = makeTeam(AWAY, -1);
const ball = makeBall();

const state = {
  phase: 'kickoff', // kickoff | play | goal | restart | fulltime
  phaseT: 0,
  timeLeft: MATCH_SECONDS,
  homeScore: 0,
  awayScore: 0,
  excitement: 0,
  kickoffTeam: 'home',
  restartMsg: '',
  scorerName: '',
  stats: {
    home: { shots: 0, passes: 0, passesMade: 0, possession: 0 },
    away: { shots: 0, passes: 0, passesMade: 0, possession: 0 },
  },
};

let carrier = null; // the player holding the ball, or null
let controlled = home.players[3]; // human's player (starts as the midfielder)
let switchTimer = 0;
let passCooldown = 0;
let shootCooldown = 0;
let confetti = [];
let gkHold = 0; // how long the current keeper has held the ball
let time = 0;
let lastFrame = performance.now();
let testLog = [];

function logTest(line) {
  testLog.push(line);
  console.log('[selftest] ' + line);
  const el = document.getElementById('test');
  if (el) el.textContent = testLog.join('\n');
}

function goalXFor(teamDef) {
  return teamDef === HOME ? PITCH.x + PITCH.w : PITCH.x;
}
function ownGoalX(team) {
  return team.dir === 1 ? PITCH.x : PITCH.x + PITCH.w;
}

function allPlayers() {
  return [...home.players, ...away.players];
}

function teamOf(p) {
  return p.team === HOME ? home : away;
}
function oppOf(p) {
  return p.team === HOME ? away : home;
}

// ---- match flow -----------------------------------------------------------

function setupKickoff(kickoffTeam) {
  resetTeamPositions(home);
  resetTeamPositions(away);
  const cx = PITCH.x + PITCH.w / 2;
  const cy = pitchCenterY();
  resetBall(ball, cx, cy);
  const team = kickoffTeam === 'home' ? home : away;
  carrier = team.players[3]; // midfielder takes the kick-off
  carrier.x = cx - team.dir * 24;
  carrier.y = cy;
  ball.x = cx;
  ball.y = cy;
  ball.lastTouch = kickoffTeam;
  if (kickoffTeam === 'home') controlled = carrier;
  state.phase = 'kickoff';
  state.phaseT = 0;
  state.kickoffTeam = kickoffTeam;
  state.restartMsg = kickoffTeam === 'home' ? 'KICK-OFF — Crimson Comets' : 'KICK-OFF — Azure Arrows';
}

function awardGoal(scoringTeamDef, scorer) {
  if (scoringTeamDef === HOME) state.homeScore++;
  else state.awayScore++;
  state.scorerName = `${scorer.team.name} — ${scorer.team.short} #${scorer.number}`;
  state.phase = 'goal';
  state.phaseT = 0;
  state.excitement = 1;
  spawnConfetti(scoringTeamDef === HOME ? PITCH.x + PITCH.w : PITCH.x, pitchCenterY());
  playCrowdSwell();
  playWhistle(false);
  carrier = null;
}

function spawnConfetti(x, y) {
  const colors = ['#ffd23e', '#e23b3b', '#2b6fe0', '#ffffff', '#4ade80', '#f2c14e'];
  for (let i = 0; i < 170; i++) {
    confetti.push({
      x, y,
      vx: (rng() - 0.5) * 420,
      vy: -80 - rng() * 320,
      c: colors[Math.floor(rng() * colors.length)],
      s: 3 + rng() * 5,
      life: 2.2 + rng() * 1.2,
    });
  }
}

function restartPlay(kind, teamDef) {
  // kind: 'throw' (touchline) or 'goalkick' (behind the goal).
  const cy = pitchCenterY();
  if (kind === 'throw') {
    const y = clamp(ball.y, PITCH.y + 20, PITCH.y + PITCH.h - 20);
    const x = clamp(ball.x, PITCH.x + 30, PITCH.x + PITCH.w - 30);
    resetBall(ball, x, y);
  } else {
    const gx = teamDef === HOME ? PITCH.x + 60 : PITCH.x + PITCH.w - 60;
    resetBall(ball, gx, cy + (rng() - 0.5) * 120);
  }
  const team = teamDef === HOME ? home : away;
  // Nearest outfield player of the restarting team takes it.
  let best = null, bestD = Infinity;
  for (const p of team.players) {
    if (p.role === 'GK') continue;
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  carrier = best;
  if (best) {
    best.x = ball.x - team.dir * 18;
    best.y = ball.y;
  }
  ball.lastTouch = teamDef === HOME ? 'home' : 'away';
  state.phase = 'restart';
  state.phaseT = 0;
  state.restartMsg = kind === 'throw' ? 'Throw-in' : 'Goal kick';
  if (teamDef === HOME) controlled = carrier;
}

function endMatch() {
  state.phase = 'fulltime';
  state.phaseT = 0;
  const total = Math.max(1, state.stats.home.possession + state.stats.away.possession);
  state.stats.home.possession /= total;
  state.stats.away.possession /= total;
  playWhistle(true);
  setCrowdBed(false);
}

function restartMatch() {
  state.homeScore = 0;
  state.awayScore = 0;
  state.timeLeft = MATCH_SECONDS;
  state.stats = {
    home: { shots: 0, passes: 0, passesMade: 0, possession: 0 },
    away: { shots: 0, passes: 0, passesMade: 0, possession: 0 },
  };
  confetti = [];
  setupKickoff('home');
}

// ---- passing and shooting -------------------------------------------------

function bestPassTarget(passer, aimX, aimY) {
  const team = teamOf(passer);
  let best = null;
  let bestScore = -Infinity;
  for (const mate of team.players) {
    if (mate === passer) continue;
    const dx = mate.x - passer.x, dy = mate.y - passer.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < 30 || d > 620) continue;
    // Alignment with the aim direction.
    const ax = aimX - passer.x, ay = aimY - passer.y;
    const ad = Math.sqrt(ax * ax + ay * ay) || 1;
    const align = (dx * ax + dy * ay) / (d * ad);
    if (align < 0.25) continue;
    // Openness: distance to the nearest opponent.
    let nearestOpp = Infinity;
    for (const o of oppOf(passer).players) nearestOpp = Math.min(nearestOpp, dist(mate.x, mate.y, o.x, o.y));
    const runnerBonus = mate.runTarget ? 90 : 0;
    const score = align * 220 + nearestOpp * 0.5 + runnerBonus - d * 0.12;
    if (score > bestScore) { bestScore = score; best = mate; }
  }
  return best;
}

function doPass(passer, aimX, aimY) {
  const target = bestPassTarget(passer, aimX, aimY);
  if (!target) return false;
  const through = !!target.runTarget;
  // Lead the receiver: a through ball goes into the space ahead of the run.
  const lead = through ? 110 : 34;
  const dx = target.x - passer.x, dy = target.y - passer.y;
  const d = Math.sqrt(dx * dx + dy * dy) || 1;
  const tx = target.x + (dx / d) * lead + target.vx * 0.22;
  const ty = target.y + (dy / d) * lead + target.vy * 0.22;
  const td = Math.sqrt((tx - passer.x) ** 2 + (ty - passer.y) ** 2) || 1;
  const speed = through ? THROUGH_SPEED : PASS_SPEED;
  kickBall(ball, ((tx - passer.x) / td) * speed, ((ty - passer.y) / td) * speed, 0, target);
  ball.lastTouch = passer.team === HOME ? 'home' : 'away';
  state.stats[passer.team === HOME ? 'home' : 'away'].passesMade++;
  playKick(0.5);
  carrier = null;
  return true;
}

function doShoot(shooter, aimY) {
  const goalX = goalXFor(shooter.team);
  const cy = pitchCenterY();
  const spread = aimY !== undefined ? clamp(aimY, cy - GOAL_MOUTH / 2 + 8, cy + GOAL_MOUTH / 2 - 8) : cy + (rng() - 0.5) * 120;
  const dx = goalX - shooter.x, dy = spread - shooter.y;
  const d = Math.sqrt(dx * dx + dy * dy) || 1;
  // Shots rise: lift scales with distance so a long shot climbs visibly.
  const lift = SHOT_LIFT * clamp(d / 600, 0.55, 1.15);
  kickBall(ball, (dx / d) * SHOT_SPEED, (dy / d) * SHOT_SPEED, lift, null);
  ball.lastTouch = shooter.team === HOME ? 'home' : 'away';
  state.stats[shooter.team === HOME ? 'home' : 'away'].shots++;
  playKick(1);
  carrier = null;
}

// ---- trapping, goals and restarts -----------------------------------------

function checkTraps() {
  if (ball.z > 34) return;
  for (const p of allPlayers()) {
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d > PLAYER_RADIUS + BALL_RADIUS + 4) continue;
    // A diving keeper smothers a shot instead of trapping it cleanly.
    if (p.role === 'GK' && p.dive && ball.live) {
      ball.vx = -ball.vx * 0.35 + (p.dir === 1 ? -60 : 60);
      ball.vy = (rng() - 0.5) * 220;
      ball.vz = 60;
      ball.live = false;
      ball.target = null;
      ball.lastTouch = p.team === HOME ? 'home' : 'away';
      return;
    }
    const speed = ballSpeed(ball);
    if (!ball.live) {
      // A loose ball at a player's feet is theirs.
      carrier = p;
      ball.x = p.x + Math.cos(p.face) * 16;
      ball.y = p.y + Math.sin(p.face) * 16;
      ball.vx = 0; ball.vy = 0;
      ball.lastTouch = p.team === HOME ? 'home' : 'away';
      return;
    }
    // A live ball: the intended receiver traps it, and anyone traps a
    // slow one. A driven ball runs past the passer's own teammates — only
    // an opponent's body blocks it, and a keeper who has not dived does
    // not stop a driven shot.
    if (ball.target === p || speed < 380) {
      const wasPass = ball.target !== null;
      const passerTeam = ball.lastTouch;
      carrier = p;
      ball.live = false;
      ball.target = null;
      ball.vx = 0; ball.vy = 0;
      ball.x = p.x + Math.cos(p.face) * 16;
      ball.y = p.y + Math.sin(p.face) * 16;
      ball.lastTouch = p.team === HOME ? 'home' : 'away';
      if (wasPass && passerTeam === (p.team === HOME ? 'home' : 'away')) {
        state.stats[p.team === HOME ? 'home' : 'away'].passes++;
      }
      if (p.team === HOME && !DEMO) controlled = p;
      return;
    }
    const pTeam = p.team === HOME ? 'home' : 'away';
    if (pTeam === ball.lastTouch) continue; // a pass runs past a teammate
    if (p.role === 'GK') continue; // a static keeper does not stop a shot
    ball.vx *= -0.35;
    ball.vy = (rng() - 0.5) * 160;
    ball.live = false;
    ball.target = null;
  }
}

function checkGoalsAndOuts() {
  const cy = pitchCenterY();
  const leftLine = PITCH.x;
  const rightLine = PITCH.x + PITCH.w;
  // A goal: the ball crosses the line inside the mouth and under the bar.
  if (ball.x < leftLine && Math.abs(ball.y - cy) < GOAL_MOUTH / 2 && ball.z < CROSSBAR_Z) {
    awardGoal(AWAY, carrier || away.players[4]);
    return;
  }
  if (ball.x > rightLine && Math.abs(ball.y - cy) < GOAL_MOUTH / 2 && ball.z < CROSSBAR_Z) {
    awardGoal(HOME, carrier || home.players[4]);
    return;
  }
  // Behind the goal but outside the mouth (or over the bar): goal kick.
  if (ball.x < leftLine - 6 || ball.x > rightLine + 6) {
    const defending = ball.x < leftLine ? 'home' : 'away';
    restartPlay('goalkick', defending === 'home' ? HOME : AWAY);
    return;
  }
  // Over a touchline: throw-in to the team that did not touch it last.
  if (ball.y < PITCH.y - 4 || ball.y > PITCH.y + PITCH.h + 4) {
    const taker = ball.lastTouch === 'home' ? AWAY : HOME;
    restartPlay('throw', taker);
  }
}

// ---- per-frame update ------------------------------------------------------

function update(dt) {
  time += dt;
  state.excitement = Math.max(0, state.excitement - dt * 0.22);
  for (const c of confetti) {
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vy += 520 * dt;
    c.life -= dt;
  }
  confetti = confetti.filter((c) => c.life > 0 && c.y < VIEW_H + 20);

  if (state.phase === 'kickoff' || state.phase === 'restart') {
    state.phaseT += dt;
    if (state.phaseT > 1.1) {
      state.phase = 'play';
      state.phaseT = 0;
    }
    return;
  }
  if (state.phase === 'goal') {
    state.phaseT += dt;
    stepBall(ball, dt);
    if (state.phaseT > 2.6) {
      // The team that conceded kicks off again.
      const conceder = state.scorerName.includes('Comets') ? 'away' : 'home';
      setupKickoff(conceder);
    }
    return;
  }
  if (state.phase === 'fulltime') {
    state.phaseT += dt;
    if (restartPressed() && state.phaseT > 0.6) restartMatch();
    return;
  }

  // --- phase 'play' ---
  state.timeLeft -= dt;
  if (state.timeLeft <= 0) {
    state.timeLeft = 0;
    endMatch();
    return;
  }
  if (carrier) {
    state.stats[carrier.team === HOME ? 'home' : 'away'].possession += dt;
  }
  passCooldown = Math.max(0, passCooldown - dt);
  shootCooldown = Math.max(0, shootCooldown - dt);

  // Human input on the controlled player.
  const humanCarrier = carrier && carrier.team === HOME;
  if (!DEMO) {
    const mv = moveVector();
    controlled.wantSprint = sprintHeld();
    if (mv.x !== 0 || mv.y !== 0) {
      moveWithVelocity(controlled, mv.x, mv.y, dt);
      unlockAudio();
    } else {
      moveWithVelocity(controlled, 0, 0, dt);
    }
    clampToPitch(controlled, 12);
    const click = consumeClick();
    if (click) unlockAudio();
    if (carrier === controlled) {
      if (click && passCooldown <= 0) {
        if (doPass(controlled, click.x, click.y)) passCooldown = 0.35;
      } else if (passPressed() && passCooldown <= 0) {
        const aimX = controlled.x + controlled.dir * 200;
        if (doPass(controlled, aimX, mouse.y)) passCooldown = 0.35;
      } else if (shootPressed() && shootCooldown <= 0) {
        doShoot(controlled, mouse.y);
        shootCooldown = 0.5;
      }
    }
    // Player switching: when defending, control the teammate who can
    // reach the ball soonest; when attacking, the carrier.
    switchTimer -= dt;
    if (switchTimer <= 0) {
      switchTimer = 0.35;
      if (humanCarrier) controlled = carrier;
      else if (carrier && carrier.team === AWAY) controlled = pickDefender(home, ball, controlled);
      else if (!carrier) controlled = pickDefender(home, ball, controlled);
    }
  }

  // AI for everyone else.
  const aiCtx = { ball, rng, wantShoot: null, wantPass: null };
  for (const p of away.players) {
    if (p.role === 'GK') { updateGoalkeeper(p, ball, dt); continue; }
    const c = { ...aiCtx, team: away, oppTeam: home, carrier };
    updateOutfield(p, c, dt);
    if (c.wantShoot) doShoot(p);
    else if (c.wantPass) doPass(p, p.x + p.dir * 200, pitchCenterY() + (rng() - 0.5) * 200);
    clampToPitch(p, 12);
  }
  for (const p of home.players) {
    if (p === controlled && !DEMO) continue;
    if (p.role === 'GK') { updateGoalkeeper(p, ball, dt); continue; }
    const c = { ...aiCtx, team: home, oppTeam: away, carrier };
    updateOutfield(p, c, dt);
    if (c.wantShoot) doShoot(p);
    else if (c.wantPass) doPass(p, p.x + p.dir * 200, pitchCenterY() + (rng() - 0.5) * 200);
    clampToPitch(p, 12);
  }
  // In demo mode the human side is AI too: the controlled player is just
  // whoever has the ball, for the stamina bar.
  if (DEMO && carrier && carrier.team === HOME) controlled = carrier;

  // A keeper who collects the ball distributes it upfield instead of
  // holding it: a short hold, then a pass to an open teammate. Only for
  // AI keepers — a human keeper distributes the ball themselves.
  if (carrier && carrier.role === 'GK' && (DEMO || carrier.team === AWAY)) {
    gkHold += dt;
    if (gkHold > 0.9) {
      gkHold = 0;
      doPass(carrier, carrier.x + carrier.dir * 260, pitchCenterY() + (rng() - 0.5) * 160);
    }
  } else {
    gkHold = 0;
  }

  // Ball follows its carrier; otherwise it rolls free. A carried ball
  // can still cross a line — dribbling it over the goal line is a goal,
  // over a touchline a throw-in — so the line checks run for it too.
  if (carrier) {
    ball.x = carrier.x + Math.cos(carrier.face) * 16;
    ball.y = carrier.y + Math.sin(carrier.face) * 16;
    ball.z = 0;
    ball.vx = 0; ball.vy = 0;
    checkGoalsAndOuts();
  } else {
    stepBall(ball, dt);
    checkTraps();
    checkGoalsAndOuts();
  }
}

// ---- rendering -------------------------------------------------------------

function render() {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  drawCrowd(ctx, time, state.excitement);
  drawPitch(ctx);
  // Players, then the ball, then the HUD.
  const order = [...away.players, ...home.players].sort((a, b) => a.y - b.y);
  for (const p of order) {
    drawPlayer(ctx, p, p === controlled && state.phase !== 'fulltime', p === carrier);
  }
  drawBall(ctx, ball);
  // Confetti over the pitch.
  for (const c of confetti) {
    ctx.fillStyle = c.c;
    ctx.fillRect(c.x, c.y, c.s, c.s * 0.6);
  }
  drawScoreboard(ctx, state);
  if (state.phase !== 'fulltime') drawStaminaBar(ctx, controlled, 16, 14);
  drawTitleHint(ctx);
  if (state.phase === 'kickoff' || state.phase === 'restart') {
    drawKickoffBanner(ctx, state.restartMsg);
  }
  if (state.phase === 'goal') {
    drawGoalBanner(ctx, state.scorerName, time);
  }
  if (state.phase === 'fulltime') {
    drawFullTime(ctx, state);
  }
  if (state.phase === 'play' && !carrier && state.timeLeft > MATCH_SECONDS - 1) {
    drawKickoffBanner(ctx, 'Tap a player — first touch wins the ball');
  }
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000 || 0.016);
  lastFrame = now;
  update(dt);
  render();
  requestAnimationFrame(frame);
}

// ---- staged states for screenshots ----------------------------------------
// ?shot=cover  — mid-match, Comets attacking, 1-0, clock running.
// ?shot=goal   — GOAL! banner, confetti, crowd wave, ball in the net.
// ?shot=fulltime — the full-time screen with stats and restart prompt.
function stageShot(kind) {
  if (kind === 'cover') {
    state.phase = 'play';
    state.timeLeft = 83;
    state.homeScore = 1;
    state.awayScore = 0;
    state.stats.home.shots = 5; state.stats.away.shots = 3;
    state.stats.home.passes = 18; state.stats.away.passes = 14;
    state.stats.home.possession = 0.54; state.stats.away.possession = 0.46;
    // Comets forward dribbling into the box, Arrows closing in.
    const fwd = home.players[4];
    fwd.x = 930; fwd.y = 380; fwd.face = 0;
    carrier = fwd;
    controlled = fwd;
    home.players[3].x = 760; home.players[3].y = 300;
    home.players[1].x = 620; home.players[1].y = 480;
    home.players[2].x = 640; home.players[2].y = 250;
    away.players[1].x = 1010; away.players[1].y = 300;
    away.players[2].x = 1010; away.players[2].y = 470;
    away.players[3].x = 880; away.players[3].y = 300;
    away.players[4].x = 1090; away.players[4].y = 520;
    ball.x = 946; ball.y = 380;
  } else if (kind === 'goal') {
    state.phase = 'goal';
    state.phaseT = 1.1;
    state.timeLeft = 47;
    state.homeScore = 2;
    state.awayScore = 0;
    state.excitement = 1;
    state.scorerName = 'Crimson Comets — COM #5';
    const gk = away.players[0];
    gk.x = PITCH.x + PITCH.w - 10; gk.y = pitchCenterY() + 58;
    gk.dive = { tx: PITCH.x + PITCH.w - 4, ty: pitchCenterY() + 58, t: 0.4 };
    ball.x = PITCH.x + PITCH.w + 8;
    ball.y = pitchCenterY() - 18;
    ball.z = 12;
    spawnConfetti(PITCH.x + PITCH.w - 30, pitchCenterY());
    // A few home players celebrating near the goal.
    home.players[4].x = PITCH.x + PITCH.w - 180; home.players[4].y = pitchCenterY() - 60;
    home.players[3].x = PITCH.x + PITCH.w - 260; home.players[3].y = pitchCenterY() + 40;
  } else if (kind === 'fulltime') {
    state.phase = 'fulltime';
    state.phaseT = 1;
    state.timeLeft = 0;
    state.homeScore = 2;
    state.awayScore = 1;
    state.stats.home.shots = 9; state.stats.away.shots = 6;
    state.stats.home.passes = 31; state.stats.away.passes = 24;
    state.stats.home.possession = 0.57; state.stats.away.possession = 0.43;
  }
}

// ---- self-test (?selftest=1) ----------------------------------------------
// Exercises the real match flow headlessly and writes PASS/FAIL lines
// into #test and the console. Runs once, before the first frame.
function runSelfTest() {
  try {
    // 1. Kickoff sets a carrier and the ball at the centre.
    setupKickoff('home');
    logTest(carrier && carrier.team === HOME ? 'PASS kickoff carrier is home MF' : 'FAIL kickoff carrier');
    logTest(Math.abs(ball.x - (PITCH.x + PITCH.w / 2)) < 2 ? 'PASS ball at centre' : 'FAIL ball at centre');

    // 2. A pass travels and is trapped by a teammate.
    state.phase = 'play';
    const passer = home.players[3];
    carrier = passer;
    passer.x = 500; passer.y = 400; passer.face = 0;
    ball.x = 516; ball.y = 400; // ball at the passer's feet, as in play
    const mate = home.players[4];
    mate.x = 700; mate.y = 400;
    const ok = doPass(passer, 700, 400);
    logTest(ok ? 'PASS pass launched' : 'FAIL pass launched');
    for (let i = 0; i < 40; i++) { stepBall(ball, 1 / 60); checkTraps(); if (carrier === mate) break; }
    logTest(carrier === mate ? 'PASS pass trapped by target' : `FAIL pass trapped (carrier=${carrier ? carrier.id : 'none'}, ball=${Math.round(ball.x)},${Math.round(ball.y)})`);

    // 3. A shot from the edge of the box, aimed at the corner, scores.
    carrier = home.players[4];
    carrier.x = 1060; carrier.y = 400; carrier.face = 0;
    ball.x = 1076; ball.y = 400; // ball at the shooter's feet, as in play
    doShoot(carrier, pitchCenterY() - 62);
    let scored = false;
    for (let i = 0; i < 120; i++) {
      stepBall(ball, 1 / 60);
      checkGoalsAndOuts();
      if (state.phase === 'goal') { scored = true; break; }
      checkTraps();
      if (carrier) break; // keeper or defender got it
    }
    logTest(scored ? 'PASS shot scores from the box' : `FAIL shot did not score (phase=${state.phase}, ball=${Math.round(ball.x)},${Math.round(ball.y)},z=${Math.round(ball.z)})`);

    // 4. The clock ends the match with a full-time screen.
    setupKickoff('home');
    state.phase = 'play';
    state.timeLeft = 0.05;
    update(0.1);
    logTest(state.phase === 'fulltime' ? 'PASS clock ends match (fulltime)' : `FAIL fulltime (phase=${state.phase})`);

    // 5. A restart brings the match back.
    restartMatch();
    logTest(state.phase === 'kickoff' && state.homeScore === 0 && state.timeLeft === MATCH_SECONDS
      ? 'PASS restart resets the match' : 'FAIL restart');

    // 6. A shot lifts: z rises above the grass after a shot.
    carrier = home.players[4];
    carrier.x = 900; carrier.y = 400; carrier.face = 0;
    ball.x = 916; ball.y = 400; // ball at the shooter's feet, as in play
    doShoot(carrier, pitchCenterY());
    stepBall(ball, 0.15);
    logTest(ball.z > 10 ? `PASS shot lifts (z=${Math.round(ball.z)})` : `FAIL shot lift (z=${Math.round(ball.z)})`);

    logTest('SELFTEST DONE');
    document.title = 'SELFTEST ' + (testLog.some((l) => l.startsWith('FAIL')) ? 'FAIL' : 'PASS');
  } catch (e) {
    logTest('FAIL exception: ' + e.message);
    document.title = 'SELFTEST FAIL';
  }
}

// ---- boot ------------------------------------------------------------------

window.addEventListener('error', (e) => {
  const el = document.getElementById('err');
  if (el) el.textContent = 'ERROR: ' + e.message;
  console.error(e.message);
});

if (SHOT) stageShot(SHOT);
else setupKickoff('home');

if (params.get('selftest') === '1') {
  runSelfTest();
  // Leave the staged game visible after the test for the screenshot.
  setupKickoff('home');
  state.phase = 'play';
  render();
} else {
  setCrowdBed(true);
  requestAnimationFrame(frame);
}

// Exposed for debugging and for the play test, not used by the game itself.
window.__game = { state, home, away, ball, get carrier() { return carrier; }, get controlled() { return controlled; } };
