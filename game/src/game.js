// game.js — the match itself: phases, kickoff, goals, the clock, switching.
// One job: own the state machine and step it once a frame.

import { PITCH, MATCH_SECONDS, TEAMS } from './config.js';
import { makeBall, resetBall, updateBall, crossedGoalLine } from './ball.js';
import { makeTeams, placeTeam, updateControlled, doPass, doShoot, tryTackle } from './players.js';
import { updateGoalkeeper, updateOutfieldAI, tryTrap } from './ai.js';
import { makeConfetti, updateConfetti } from './pitch.js';
import { whistle, setCrowdLevel } from './audio.js';

export function newMatch() {
  const players = makeTeams();
  const ball = makeBall();
  const state = {
    phase: 'title', // title | play | goal | fulltime
    players,
    ball,
    score: { home: 0, away: 0 },
    secondsLeft: MATCH_SECONDS,
    frame: 0,
    goalTimer: 0,
    goalScorer: null,
    goalTeam: null,
    confetti: [],
    excitement: 0.15,
    controlledId: players[0].id,
    hint: '',
    hintTimer: 0,
    lastKickoffTeam: 'home',
  };
  kickoff(state, 'home');
  return state;
}

export function kickoff(state, teamKey) {
  placeTeam(state.players, 'home');
  placeTeam(state.players, 'away');
  resetBall(state.ball, PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2);
  // The kicking team's forwards start on the ball.
  const kickers = state.players.filter((p) => p.team === teamKey && p.role === 'FW');
  const kicker = kickers[0];
  kicker.x = PITCH.x + PITCH.w / 2 - TEAMS[teamKey].attackDir * 18;
  kicker.y = PITCH.y + PITCH.h / 2;
  state.ball.owner = kicker;
  state.ball.lastTouch = kicker;
  state.lastKickoffTeam = teamKey;
  pickControlled(state);
}

// The human plays the nearest outfield Comet to the ball when defending,
// and keeps the ball carrier when the Comets have it.
export function pickControlled(state) {
  const ball = state.ball;
  const comets = state.players.filter((p) => p.team === 'home' && p.role !== 'GK');
  let pick;
  if (ball.owner && ball.owner.team === 'home') {
    pick = ball.owner;
  } else {
    pick = comets.reduce((best, p) => {
      const d = Math.hypot(p.x - ball.x, p.y - ball.y);
      const bd = Math.hypot(best.x - ball.x, best.y - ball.y);
      return d < bd ? p : best;
    });
  }
  for (const p of state.players) p.controlled = false;
  pick.controlled = true;
  state.controlledId = pick.id;
}

export function controlledPlayer(state) {
  return state.players.find((p) => p.id === state.controlledId);
}

function startGoal(state, scoringTeam) {
  state.phase = 'goal';
  state.goalTimer = 150; // 2.5 seconds of celebration
  state.score[scoringTeam] += 1;
  state.goalTeam = scoringTeam;
  state.goalScorer = TEAMS[scoringTeam].name;
  const goalX = scoringTeam === 'home' ? PITCH.x + PITCH.w : PITCH.x;
  state.confetti = makeConfetti(goalX, PITCH.y + PITCH.h / 2);
  state.excitement = 1;
  setCrowdLevel(1);
  whistle(false);
}

export function stepMatch(state, input) {
  state.frame += 1;
  state.excitement += (0.15 - state.excitement) * 0.004;
  setCrowdLevel(state.excitement);

  if (state.phase === 'title') {
    if (input.keys.has('start')) {
      state.phase = 'play';
      whistle(false);
      state.hint = 'You are the Comets (red) — chase the ball, X passes, Space shoots!';
      state.hintTimer = 300;
    }
    return;
  }

  if (state.phase === 'fulltime') {
    if (input.keys.has('restart')) {
      const fresh = newMatch();
      fresh.phase = 'play';
      Object.assign(state, fresh);
      whistle(false);
    }
    return;
  }

  if (state.phase === 'goal') {
    state.confetti = updateConfetti(state.confetti);
    state.goalTimer -= 1;
    if (state.goalTimer <= 0) {
      // The team that conceded kicks off again.
      const conceded = state.goalTeam === 'home' ? 'away' : 'home';
      kickoff(state, conceded);
      state.phase = 'play';
      whistle(false);
    }
    return;
  }

  // Phase 'play': the clock runs, players move, the ball moves.
  state.secondsLeft -= 1 / 60;
  if (state.secondsLeft <= 0) {
    state.secondsLeft = 0;
    state.phase = 'fulltime';
    state.ball.owner = null;
    whistle(true);
    setCrowdLevel(0.5);
    return;
  }
  if (state.hintTimer > 0) state.hintTimer -= 1;

  const ctrl = controlledPlayer(state);
  const mv = input.moveVector();
  updateControlled(ctrl, mv, input.keys.has('sprint'));

  // Human actions, edge-triggered by the caller through input.consume.
  if (input.consumePass && state.ball.owner === ctrl) {
    const mates = state.players.filter((p) => p.team === 'home' && p.role !== 'GK');
    const receiver = doPass(state.ball, ctrl, mates, input.passAim);
    if (receiver) pickControlled(state);
  }
  if (input.consumeShoot && state.ball.owner === ctrl) {
    doShoot(state.ball, ctrl);
  }
  if (input.clickAim && state.ball.owner === ctrl) {
    const mates = state.players.filter((p) => p.team === 'home' && p.role !== 'GK');
    const receiver = doPass(state.ball, ctrl, mates, input.clickAim);
    if (receiver) pickControlled(state);
  }

  // AI for everyone else.
  for (const p of state.players) {
    if (p.controlled) continue;
    if (p.role === 'GK') updateGoalkeeper(p, state.ball, state.frame);
    else updateOutfieldAI(p, state.ball, state.players, ctrl, state.frame);
  }

  // The controlled player can tackle when the Falcons have the ball.
  if (state.ball.owner && state.ball.owner.team === 'away') {
    if (tryTackle(state.ball, ctrl)) pickControlled(state);
  }

  // Loose balls get trapped by whoever reaches them first.
  updateBall(state.ball);
  for (const p of state.players) {
    if (!state.ball.owner) tryTrap(state.ball, p);
  }
  // Possession changed: re-pick the controlled Comet.
  if (state.ball.owner && state.ball.owner.team === 'home') {
    if (ctrl.id !== state.ball.owner.id) pickControlled(state);
  } else if (!state.ball.owner || state.ball.owner.team === 'away') {
    const nearest = state.players
      .filter((p) => p.team === 'home' && p.role !== 'GK')
      .reduce((best, p) => {
        const d = Math.hypot(p.x - state.ball.x, p.y - state.ball.y);
        const bd = Math.hypot(best.x - state.ball.x, best.y - state.ball.y);
        return d < bd ? p : best;
      });
    if (nearest.id !== state.controlledId) pickControlled(state);
  }

  // Did the ball cross a goal line?
  const scorer = crossedGoalLine(state.ball);
  if (scorer) startGoal(state, scorer);
}
