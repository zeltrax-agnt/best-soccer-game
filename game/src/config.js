// Match constants, team identities and formation slots for Striker's Derby.
// Every number here is a design choice for this game only.

export const VIEW_W = 1280;
export const VIEW_H = 800;

// Pitch rectangle inside the stands.
export const PITCH = { x: 90, y: 130, w: 1100, h: 540 };
export const GOAL_MOUTH = 150; // height of the goal mouth in px
export const GOAL_DEPTH = 26;
export const CROSSBAR_Z = 64; // a shot higher than this clears the bar

export const MATCH_SECONDS = 120;
export const TEAM_SIZE = 5;

// Teams: original names, no real clubs or players.
export const HOME = {
  name: 'Crimson Comets',
  short: 'COM',
  kit: '#e23b3b',
  kitTrim: '#ffffff',
  shorts: '#7a1010',
  attackDir: 1, // attacks the right-hand goal
};
export const AWAY = {
  name: 'Azure Arrows',
  short: 'ARR',
  kit: '#2b6fe0',
  kitTrim: '#ffffff',
  shorts: '#0d2f66',
  attackDir: -1,
};

// 5v5 formation slots, as fractions of the pitch (x along the attack
// direction, y across). Roles: GK, DF, DF, MF, FW.
export const FORMATION = [
  { role: 'GK', x: 0.035, y: 0.5, hold: 0.06 },
  { role: 'DF', x: 0.22, y: 0.28, hold: 0.25 },
  { role: 'DF', x: 0.22, y: 0.72, hold: 0.25 },
  { role: 'MF', x: 0.44, y: 0.5, hold: 0.5 },
  { role: 'FW', x: 0.63, y: 0.5, hold: 0.8 },
];

// How far a player's home slot slides toward the ball (by role).
export const SHIFT = { GK: 0.05, DF: 0.22, MF: 0.42, FW: 0.62 };

export const PLAYER_RADIUS = 14;
export const BALL_RADIUS = 8;
export const WALK_SPEED = 215;
export const SPRINT_SPEED = 305;
export const SPRINT_DRAIN = 34; // stamina per second while sprinting
export const STAMINA_REGEN = 16;
export const LOW_STAMINA_SPEED = 0.82; // below 25 stamina you slow down
export const PASS_SPEED = 560;
export const THROUGH_SPEED = 640;
export const SHOT_SPEED = 780;
export const SHOT_LIFT = 210; // initial z velocity of a shot
export const BALL_GRAVITY = 520;
export const GK_DIVE_SPEED = 430;
export const GK_REACT_RANGE = 260;

// Small deterministic RNG (mulberry32) so staged screenshots are stable.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function dist(ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  return Math.sqrt(dx * dx + dy * dy);
}

export function pitchCenterY() {
  return PITCH.y + PITCH.h / 2;
}

// Convert a formation slot (fractions, attack direction +x) into pitch coords
// for a team attacking in `dir` (+1 right, -1 left).
export function slotPosition(slot, dir) {
  const fx = dir === 1 ? slot.x : 1 - slot.x;
  return {
    x: PITCH.x + fx * PITCH.w,
    y: PITCH.y + slot.y * PITCH.h,
  };
}
