// Keyboard + mouse input. The game reads a single shared state object;
// nothing here knows about players, the ball or the match.

export const keys = Object.create(null);
export const mouse = { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 };

let canvasEl = null;

export function bindInput(canvas) {
  canvasEl = canvas;
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
      e.preventDefault();
    }
    keys[e.key.toLowerCase()] = true;
  });
  window.addEventListener('keyup', (e) => {
    keys[e.key.toLowerCase()] = false;
  });
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
    mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
  });
  canvas.addEventListener('mousedown', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.clickX = (e.clientX - r.left) * (canvas.width / r.width);
    mouse.clickY = (e.clientY - r.top) * (canvas.height / r.height);
    mouse.clicked = true;
  });
  window.addEventListener('blur', () => {
    for (const k of Object.keys(keys)) keys[k] = false;
  });
}

export function consumeClick() {
  if (!mouse.clicked) return null;
  mouse.clicked = false;
  return { x: mouse.clickX, y: mouse.clickY };
}

// Movement vector from WASD / arrow keys, normalized.
export function moveVector() {
  let x = 0, y = 0;
  if (keys['a'] || keys['arrowleft']) x -= 1;
  if (keys['d'] || keys['arrowright']) x += 1;
  if (keys['w'] || keys['arrowup']) y -= 1;
  if (keys['s'] || keys['arrowdown']) y += 1;
  if (x !== 0 && y !== 0) {
    const inv = 1 / Math.sqrt(2);
    x *= inv; y *= inv;
  }
  return { x, y };
}

export function sprintHeld() {
  return !!(keys['shift']);
}

export function passPressed() {
  return !!keys['x'];
}

export function shootPressed() {
  return !!keys[' '];
}

export function restartPressed() {
  return !!keys['r'];
}

export function consumeKey(key) {
  if (keys[key]) {
    keys[key] = false;
    return true;
  }
  return false;
}
