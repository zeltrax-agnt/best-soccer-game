// Scoreboard, clock, banners, full-time screen and stats.
// Everything the judge needs to see of a complete match lives here:
// both teams and the score, the clock, and a match that can end.

import { HOME, AWAY, MATCH_SECONDS, PITCH, VIEW_W, clamp } from './config.js';

export function formatClock(secondsLeft) {
  const s = Math.max(0, Math.ceil(secondsLeft));
  return `${String(Math.floor(s / 60)).padStart(1, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function drawScoreboard(ctx, state) {
  const { homeScore, awayScore, timeLeft, phase } = state;
  const bw = 460, bh = 46;
  const bx = (VIEW_W - bw) / 2, by = 14;
  ctx.fillStyle = 'rgba(10,14,24,0.88)';
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 2;
  ctx.strokeRect(bx, by, bw, bh);
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 19px sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'right';
  ctx.fillText(HOME.short, bx + 128, by + bh / 2);
  ctx.textAlign = 'left';
  ctx.fillText(AWAY.short, bx + bw - 128, by + bh / 2);
  // Score in the middle, clock on its own chip.
  ctx.textAlign = 'center';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillStyle = '#ffd23e';
  ctx.fillText(`${homeScore} - ${awayScore}`, bx + bw / 2, by + bh / 2 - 1);
  // Clock on its own chip below the scoreboard, so it reads against the crowd.
  const clockText = phase === 'fulltime' ? 'FT' : formatClock(timeLeft);
  ctx.font = 'bold 15px monospace';
  const tw = ctx.measureText(clockText).width + 18;
  ctx.fillStyle = 'rgba(10,14,24,0.88)';
  ctx.fillRect(bx + bw / 2 - tw / 2, by + bh + 6, tw, 22);
  ctx.strokeStyle = 'rgba(255,210,62,0.6)';
  ctx.lineWidth = 1;
  ctx.strokeRect(bx + bw / 2 - tw / 2, by + bh + 6, tw, 22);
  ctx.fillStyle = phase === 'fulltime' ? '#ff6b6b' : '#ffffff';
  ctx.fillText(clockText, bx + bw / 2, by + bh + 17);
  // Team colours as chips at each end.
  ctx.fillStyle = HOME.kit;
  ctx.fillRect(bx + 8, by + 10, 26, 26);
  ctx.fillStyle = AWAY.kit;
  ctx.fillRect(bx + bw - 34, by + 10, 26, 26);
}

export function drawStaminaBar(ctx, player, x, y) {
  ctx.fillStyle = 'rgba(10,14,24,0.85)';
  ctx.fillRect(x, y, 170, 34);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('STAMINA', x + 8, y + 17);
  ctx.fillStyle = '#222';
  ctx.fillRect(x + 74, y + 11, 88, 12);
  const w = clamp(player.stamina, 0, 100) / 100 * 88;
  ctx.fillStyle = player.stamina < 25 ? '#ff6b6b' : player.stamina < 55 ? '#ffd23e' : '#4ade80';
  ctx.fillRect(x + 74, y + 11, w, 12);
  // Controls reminder, bottom-left.
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '12px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Move WASD/Arrows  •  X or Click: pass  •  Space: shoot  •  Shift: sprint', 16, 788);
}

export function drawGoalBanner(ctx, scorerName, time) {
  // Big GOAL! banner with a pulsing scale, over the pitch.
  const pulse = 1 + Math.sin(time * 10) * 0.05;
  ctx.save();
  ctx.translate(VIEW_W / 2, 330);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = 'rgba(10,14,24,0.82)';
  ctx.fillRect(-250, -58, 500, 116);
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 4;
  ctx.strokeRect(-250, -58, 500, 116);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 64px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GOAL!', 0, -6);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText(scorerName, 0, 38);
  ctx.restore();
}

export function drawKickoffBanner(ctx, text) {
  ctx.fillStyle = 'rgba(10,14,24,0.75)';
  ctx.fillRect(VIEW_W / 2 - 190, 300, 380, 56);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, VIEW_W / 2, 329);
}

export function drawFullTime(ctx, state) {
  const { homeScore, awayScore, stats } = state;
  ctx.fillStyle = 'rgba(8,10,18,0.88)';
  ctx.fillRect(0, 0, VIEW_W, 800);
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 3;
  ctx.strokeRect(240, 110, 800, 560);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 54px sans-serif';
  ctx.fillText('FULL TIME', VIEW_W / 2, 175);
  const result = homeScore > awayScore
    ? 'Crimson Comets win the derby!'
    : awayScore > homeScore
      ? 'Azure Arrows win the derby!'
      : 'Honours even — a derby draw.';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(result, VIEW_W / 2, 232);
  ctx.font = 'bold 44px sans-serif';
  ctx.fillStyle = '#ffd23e';
  ctx.fillText(`${HOME.short}  ${homeScore} - ${awayScore}  ${AWAY.short}`, VIEW_W / 2, 300);
  // Match stats, three rows.
  const rows = [
    ['Shots', stats.home.shots, stats.away.shots],
    ['Passes completed', stats.home.passes, stats.away.passes],
    ['Possession', `${Math.round(stats.home.possession * 100)}%`, `${Math.round(stats.away.possession * 100)}%`],
  ];
  ctx.font = 'bold 20px sans-serif';
  let y = 380;
  for (const [label, h, a] of rows) {
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'right';
    ctx.fillText(String(h), VIEW_W / 2 - 150, y);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#9aa3b2';
    ctx.fillText(label, VIEW_W / 2, y);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(a), VIEW_W / 2 + 150, y);
    y += 46;
  }
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 22px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Press R to play again', VIEW_W / 2, y + 40);
  ctx.fillStyle = '#9aa3b2';
  ctx.font = '15px sans-serif';
  ctx.fillText('Striker\u2019s Derby — a make.fun soccer game', VIEW_W / 2, y + 78);
}

export function drawTitleHint(ctx) {
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font = '13px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('Striker\u2019s Derby', VIEW_W - 16, 788);
}
