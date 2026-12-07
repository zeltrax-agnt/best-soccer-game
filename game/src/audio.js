// audio.js — every sound the game makes, synthesized with WebAudio.
// One job: whistle blasts and crowd noise, no external files.

let ctx = null;
let crowdGain = null;
let crowdNodes = null;

export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') void ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  // A looped wash of filtered noise is the crowd bed; its gain is the swell.
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 420;
  filter.Q.value = 0.6;
  crowdGain = ctx.createGain();
  crowdGain.gain.value = 0.015;
  src.connect(filter).connect(crowdGain).connect(ctx.destination);
  src.start();
  crowdNodes = { src, filter };
}

export function setCrowdLevel(level) {
  if (!ctx || !crowdGain) return;
  const target = 0.012 + Math.min(1, Math.max(0, level)) * 0.11;
  crowdGain.gain.setTargetAtTime(target, ctx.currentTime, 0.4);
}

// A referee whistle: two short blasts, or one long blast for full time.
export function whistle(longBlast) {
  if (!ctx) return;
  const blasts = longBlast ? [{ at: 0, dur: 0.9 }] : [{ at: 0, dur: 0.22 }, { at: 0.3, dur: 0.22 }];
  for (const b of blasts) {
    const t0 = ctx.currentTime + b.at;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = 2350;
    const trem = ctx.createOscillator();
    trem.frequency.value = 32;
    const tremGain = ctx.createGain();
    tremGain.gain.value = 500;
    trem.connect(tremGain).connect(osc.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.08, t0 + 0.02);
    g.gain.setValueAtTime(0.08, t0 + b.dur - 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + b.dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + b.dur + 0.05);
    trem.start(t0);
    trem.stop(t0 + b.dur + 0.05);
  }
}

// A short kick thump when a pass or shot leaves a foot.
export function kickThump(power) {
  if (!ctx) return;
  const t0 = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(160 + power * 60, t0);
  osc.frequency.exponentialRampToValueAtTime(55, t0 + 0.12);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.22, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);
  osc.connect(g).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + 0.16);
}
