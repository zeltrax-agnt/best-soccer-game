// main.js — boot, the frame loop, and the screenshot staging hook.
// One job: wire input to the match, draw each frame, and stage ?shot= scenes.

import { VIEW_W, VIEW_H, PITCH } from './config.js';
import { newMatch, stepMatch, controlledPlayer } from './game.js';
import { drawStands, drawPitch, drawConfetti, updateConfetti, makeConfetti } from './pitch.js';
import { drawBall } from './ball.js';
import { drawPlayer } from './players.js';
import { drawScoreboard, drawGoalBanner, drawTitleScreen, drawFullTime, drawHint } from './ui.js';
import { bindInput, keys, moveVector, takeClick } from './input.js';
import { ensureAudio } from './audio.js';

// Surface any runtime error where a headless check can read it.
window.__gameErrors = [];
window.addEventListener('error', (e) => window.__gameErrors.push(String(e.message)));

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
bindInput(canvas);

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const state = newMatch();
let prevPass = false;
let prevShoot = false;

// Stage a fixed scene for screenshots: a real render of the game's own
// state, positioned so the cover shows a match in progress, the goal shot
// shows the celebration, and the full-time shot shows the result.
function stageShot(kind) {
  if (kind === 'cover') {
    state.score = { home: 1, away: 0 };
    state.secondsLeft = 83;
    // A Comet carries the ball toward the Falcons' box, defenders closing in.
    const carrier = state.players.find((p) => p.team === 'home' && p.role === 'FW' && p.slot === 3);
    carrier.x = PITCH.x + PITCH.w * 0.68;
    carrier.y = PITCH.y + PITCH.h * 0.42;
    state.ball.owner = carrier;
    state.ball.lastTouch = carrier;
    const mate = state.players.find((p) => p.team === 'home' && p.role === 'FW' && p.slot === 4);
    mate.x = PITCH.x + PITCH.w * 0.8;
    mate.y = PITCH.y + PITCH.h * 0.66;
    const foe1 = state.players.find((p) => p.team === 'away' && p.slot === 1);
    foe1.x = carrier.x + 60;
    foe1.y = carrier.y + 40;
    const foe2 = state.players.find((p) => p.team === 'away' && p.slot === 2);
    foe2.x = carrier.x + 30;
    foe2.y = carrier.y - 70;
    const gk = state.players.find((p) => p.team === 'away' && p.role === 'GK');
    gk.x = PITCH.x + PITCH.w - 30;
    gk.y = PITCH.y + PITCH.h * 0.42;
    state.excitement = 0.35;
  } else if (kind === 'goal') {
    state.score = { home: 2, away: 1 };
    state.secondsLeft = 47;
    state.phase = 'goal';
    state.goalTimer = 100000; // hold the celebration for the screenshot
    state.goalScorer = 'Crimson Comets';
    state.goalTeam = 'home';
    state.confetti = makeConfetti(PITCH.x + PITCH.w, PITCH.y + PITCH.h / 2);
    state.ball.x = PITCH.x + PITCH.w + 12;
    state.ball.y = PITCH.y + PITCH.h / 2 - 10;
    state.ball.owner = null;
    state.excitement = 1;
    const scorer = state.players.find((p) => p.team === 'home' && p.role === 'FW' && p.slot === 3);
    scorer.x = PITCH.x + PITCH.w - 130;
    scorer.y = PITCH.y + PITCH.h / 2 - 30;
    const mate = state.players.find((p) => p.team === 'home' && p.role === 'FW' && p.slot === 4);
    mate.x = scorer.x - 60;
    mate.y = scorer.y + 70;
  } else if (kind === 'fulltime') {
    state.score = { home: 3, away: 2 };
    state.secondsLeft = 0;
    state.phase = 'fulltime';
    state.ball.owner = null;
    state.ball.x = PITCH.x + PITCH.w / 2;
    state.ball.y = PITCH.y + PITCH.h / 2;
  }
  // Re-pick the controlled player for the staged positions.
  const comets = state.players.filter((p) => p.team === 'home' && p.role !== 'GK');
  const ball = state.ball;
  const pick = ball.owner && ball.owner.team === 'home'
    ? ball.owner
    : comets.reduce((best, p) => (Math.hypot(p.x - ball.x, p.y - ball.y) < Math.hypot(best.x - ball.x, best.y - ball.y) ? p : best));
  for (const p of state.players) p.controlled = false;
  pick.controlled = true;
  state.controlledId = pick.id;
}

if (shot) {
  state.phase = 'play';
  stageShot(shot);
}

function frame() {
  // Audio starts on the first user gesture; staging a screenshot must not
  // need it, so only enable it when a key or click actually happens.
  if (keys.size > 0) ensureAudio();

  const passNow = keys.has('pass');
  const shootNow = keys.has('shoot');
  const click = takeClick();
  const input = {
    keys,
    moveVector,
    consumePass: passNow && !prevPass,
    consumeShoot: shootNow && !prevShoot,
    passAim: click ? { x: click.x, y: click.y } : null,
    clickAim: click ? { x: click.x, y: click.y } : null,
  };
  prevPass = passNow;
  prevShoot = shootNow;

  if (state.phase === 'play' || state.phase === 'goal' || state.phase === 'title' || state.phase === 'fulltime') {
    stepMatch(state, input);
  }

  // ---- draw ----
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#20242c';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawStands(ctx, state.excitement, state.frame);
  drawPitch(ctx);
  // Players, far side first so nearer ones overlap naturally.
  const sorted = [...state.players].sort((a, b) => a.y - b.y);
  for (const p of sorted) drawPlayer(ctx, p, p.controlled);
  drawBall(ctx, state.ball);
  if (state.confetti.length > 0) {
    state.confetti = updateConfetti(state.confetti);
    drawConfetti(ctx, state.confetti);
  }
  drawScoreboard(ctx, state);
  if (state.phase === 'goal') drawGoalBanner(ctx, state.goalScorer || '', state.frame);
  if (state.phase === 'title') drawTitleScreen(ctx);
  if (state.phase === 'fulltime') drawFullTime(ctx, state);
  if (state.phase === 'play' && state.hintTimer > 0) drawHint(ctx, state.hint);
  if (state.phase === 'play' && state.hintTimer <= 0) {
    const ctrl = controlledPlayer(state);
    if (ctrl && state.ball.owner === ctrl) {
      drawHint(ctx, 'You have the ball — X / click to pass, Space to shoot, Shift to sprint');
    }
  }

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
