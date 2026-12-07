// ui.js — everything drawn over the pitch: scoreboard, clock, banners, menus.
// One job: tell the player (and the screenshot) the state of the match.

import { VIEW_W, BOARD_H, TEAMS } from './config.js';

export function formatClock(secondsLeft) {
  const s = Math.max(0, Math.ceil(secondsLeft));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function drawScoreboard(ctx, state) {
  const { home, away } = TEAMS;
  ctx.fillStyle = '#14181f';
  ctx.fillRect(0, 0, VIEW_W, BOARD_H);
  ctx.fillStyle = '#222a36';
  ctx.fillRect(0, BOARD_H - 4, VIEW_W, 4);

  // Team chips.
  const chip = (x, team, score, align) => {
    ctx.fillStyle = team.kit;
    ctx.fillRect(x, 10, 150, 44);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.textAlign = align === 'right' ? 'right' : 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(team.short, align === 'right' ? x + 140 : x + 10, 32);
    ctx.font = 'bold 30px Arial, sans-serif';
    ctx.fillText(String(score), align === 'right' ? x - 14 : x + 164, 33);
  };
  ctx.textAlign = 'left';
  chip(28, home, state.score.home, 'left');
  chip(VIEW_W - 178, away, state.score.away, 'right');
  // Clock in the middle, red in the last 30 seconds.
  const lowTime = state.secondsLeft <= 30 && state.phase === 'play';
  ctx.fillStyle = lowTime ? '#ff5a5a' : '#ffffff';
  ctx.font = 'bold 34px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(formatClock(state.secondsLeft), VIEW_W / 2, 30);
  ctx.fillStyle = '#9aa7b8';
  ctx.font = '13px Arial, sans-serif';
  ctx.fillText(state.phase === 'fulltime' ? 'FULL TIME' : state.phase === 'goal' ? 'GOAL!' : '2-MINUTE MATCH', VIEW_W / 2, 54);
  // Team names under the chips, small.
  ctx.fillStyle = '#c8d2de';
  ctx.font = '11px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(home.name, 28, 56);
  ctx.textAlign = 'right';
  ctx.fillText(away.name, VIEW_W - 28, 56);
  ctx.textAlign = 'left';
}

export function drawGoalBanner(ctx, scorerName, frame) {
  const pulse = 1 + Math.sin(frame * 0.12) * 0.03;
  ctx.save();
  ctx.translate(VIEW_W / 2, 330);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  const w = 560;
  const h = 110;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 4;
  ctx.strokeRect(-w / 2, -h / 2, w, h);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 64px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GOAL!', 0, -12);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px Arial, sans-serif';
  ctx.fillText(scorerName + ' scores!', 0, 34);
  ctx.restore();
}

export function drawTitleScreen(ctx) {
  ctx.fillStyle = 'rgba(10,14,20,0.72)';
  ctx.fillRect(0, 0, VIEW_W, 720);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 64px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('COMETS vs FALCONS', VIEW_W / 2, 250);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 28px Arial, sans-serif';
  ctx.fillText('Crimson Comets  ·  Azure Falcons', VIEW_W / 2, 300);
  ctx.fillStyle = '#dfe6ee';
  ctx.font = '20px Arial, sans-serif';
  ctx.fillText('Move  WASD / Arrows      Pass  X or Click      Shoot  Space      Sprint  Shift', VIEW_W / 2, 380);
  ctx.fillText('First to lead when the 2:00 clock runs out wins. Press ENTER to kick off.', VIEW_W / 2, 415);
  ctx.fillStyle = '#9aa7b8';
  ctx.font = '16px Arial, sans-serif';
  ctx.fillText('You play the Comets (red). Your captain wears the yellow marker.', VIEW_W / 2, 460);
}

export function drawFullTime(ctx, state) {
  ctx.fillStyle = 'rgba(10,14,20,0.78)';
  ctx.fillRect(0, 0, VIEW_W, 720);
  const { home, away } = TEAMS;
  const hs = state.score.home;
  const as = state.score.away;
  const verdict = hs > as ? `${home.name} WIN!` : as > hs ? `${away.name} WIN!` : 'A DRAW!';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 58px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('FULL TIME', VIEW_W / 2, 220);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 84px Arial, sans-serif';
  ctx.fillText(`${hs}  —  ${as}`, VIEW_W / 2, 330);
  ctx.font = 'bold 30px Arial, sans-serif';
  ctx.fillText(`${home.short}  vs  ${away.short}`, VIEW_W / 2, 390);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 34px Arial, sans-serif';
  ctx.fillText(verdict, VIEW_W / 2, 450);
  ctx.fillStyle = '#dfe6ee';
  ctx.font = '20px Arial, sans-serif';
  ctx.fillText('Press R to play again', VIEW_W / 2, 510);
}

export function drawHint(ctx, text) {
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.font = '15px Arial, sans-serif';
  ctx.textAlign = 'center';
  const w = ctx.measureText(text).width + 28;
  ctx.fillRect((VIEW_W - w) / 2, 700 - 34, w, 26);
  ctx.fillStyle = '#e8edf3';
  ctx.fillText(text, VIEW_W / 2, 700 - 16);
}
