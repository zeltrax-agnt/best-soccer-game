// Synthesized WebAudio sounds: whistle, kick thump and crowd swell.
// No audio files, no network. Everything is generated with oscillators
// and filtered noise, and every call is guarded so a missing or suspended
// AudioContext never breaks the game.

let ctx = null;
let crowdGain = null;
let crowdOn = false;

function ensureCtx() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    // A looping crowd bed: brown-ish noise through a lowpass, kept quiet
    // until a goal swells it.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    crowdGain = ctx.createGain();
    crowdGain.gain.value = 0.0;
    src.connect(filter).connect(crowdGain).connect(ctx.destination);
    src.start();
  } catch (e) {
    ctx = null;
  }
  return ctx;
}

export function unlockAudio() {
  const c = ensureCtx();
  if (c && c.state === 'suspended') c.resume().catch(() => {});
}

// Short referee whistle: two blasts, the second longer.
export function playWhistle(longBlast) {
  const c = ensureCtx();
  if (!c) return;
  try {
    const blasts = longBlast ? [[0, 0.55], [0.65, 0.9]] : [[0, 0.35]];
    for (const [at, dur] of blasts) {
      const osc = c.createOscillator();
      osc.type = 'square';
      osc.frequency.value = 2350;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, c.currentTime + at);
      g.gain.exponentialRampToValueAtTime(0.12, c.currentTime + at + 0.02);
      g.gain.setValueAtTime(0.12, c.currentTime + at + dur - 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + at + dur);
      // A tremolo on the whistle so it warbles like a pea whistle.
      const lfo = c.createOscillator();
      lfo.frequency.value = 32;
      const lfoGain = c.createGain();
      lfoGain.gain.value = 0.05;
      lfo.connect(lfoGain).connect(g.gain);
      osc.connect(g).connect(c.destination);
      osc.start(c.currentTime + at);
      osc.stop(c.currentTime + at + dur + 0.05);
      lfo.start(c.currentTime + at);
      lfo.stop(c.currentTime + at + dur + 0.05);
    }
  } catch (e) { /* sound is decoration, never fatal */ }
}

// A kick: a quick low sine drop.
export function playKick(power) {
  const c = ensureCtx();
  if (!c) return;
  try {
    const osc = c.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150 + power * 90, c.currentTime);
    osc.frequency.exponentialRampToValueAtTime(55, c.currentTime + 0.12);
    const g = c.createGain();
    g.gain.setValueAtTime(0.25, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.14);
    osc.connect(g).connect(c.destination);
    osc.start();
    osc.stop(c.currentTime + 0.16);
  } catch (e) { /* ignore */ }
}

// Crowd swell after a goal: raise the bed, then let it fall away.
export function playCrowdSwell() {
  const c = ensureCtx();
  if (!c || !crowdGain) return;
  try {
    const t = c.currentTime;
    crowdGain.gain.cancelScheduledValues(t);
    crowdGain.gain.setValueAtTime(Math.max(crowdGain.gain.value, 0.001), t);
    crowdGain.gain.exponentialRampToValueAtTime(0.5, t + 0.25);
    crowdGain.gain.exponentialRampToValueAtTime(0.06, t + 3.2);
    crowdOn = true;
  } catch (e) { /* ignore */ }
}

// Keep a faint crowd bed under open play once the user has interacted.
export function setCrowdBed(on) {
  const c = ensureCtx();
  if (!c || !crowdGain) return;
  try {
    crowdGain.gain.linearRampToValueAtTime(on ? 0.045 : 0.0, c.currentTime + 0.8);
    crowdOn = on;
  } catch (e) { /* ignore */ }
}

export function crowdIsUp() {
  return crowdOn;
}
