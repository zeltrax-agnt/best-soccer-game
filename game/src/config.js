// config.js — every constant the soccer game shares: pitch size, teams, rules.
// One job: hold the numbers so the other modules never hard-code them.

export const VIEW_W = 1280;
export const VIEW_H = 720;

// Scoreboard strip at the top, then the pitch, then the stands around it.
export const BOARD_H = 64;
export const PITCH = {
  x: 96,
  y: 96,
  w: 1088,
  h: 528,
};
export const GOAL_HALF = 62; // half the width of the goal mouth, in px
export const GOAL_DEPTH = 26;

export const MATCH_SECONDS = 120; // a 2-minute match, then full time
export const TEAM_SIZE = 5; // 1 goalkeeper + 4 outfield players, per side

export const TEAMS = {
  home: {
    key: 'home',
    name: 'Crimson Comets',
    short: 'COM',
    kit: '#e23b3b',
    kitTrim: '#ffffff',
    shorts: '#7a1010',
    attackDir: 1, // attacks the right-hand goal
  },
  away: {
    key: 'away',
    name: 'Azure Falcons',
    short: 'FAL',
    kit: '#2f6fe0',
    kitTrim: '#ffffff',
    shorts: '#10265e',
    attackDir: -1, // attacks the left-hand goal
  },
};

// Formation anchors, as fractions of the pitch (0..1 across, 0..1 down),
// from each team's own attacking perspective (x grows toward the goal it attacks).
export const FORMATION = [
  { role: 'GK', x: 0.04, y: 0.5 },
  { role: 'DF', x: 0.28, y: 0.26 },
  { role: 'DF', x: 0.28, y: 0.74 },
  { role: 'FW', x: 0.55, y: 0.32 },
  { role: 'FW', x: 0.55, y: 0.68 },
];

export const PHYSICS = {
  playerSpeed: 3.1,
  sprintSpeed: 4.6,
  staminaMax: 100,
  staminaDrain: 0.9, // per frame while sprinting
  staminaRefill: 0.45, // per frame while not sprinting
  ballFriction: 0.985,
  ballStop: 0.25,
  dribbleSpeed: 2.6,
  passSpeed: 9.5,
  shootSpeed: 13.5,
  shootLift: 6.5, // initial vertical velocity of a shot, so it rises
  gravity: 0.6, // pulls the lifted ball back down before it reaches the goal
  tackleRange: 22,
  trapRange: 20,
};

// Tiny deterministic RNG (mulberry32) so staged screenshots look the same
// every run while live play still feels varied.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
