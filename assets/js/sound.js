// Everything you hear is synthesised here: weather, clockwork, fire, surf, a heartbeat.
import { recall, remember } from './ui.js';

let ctx; let master; let noise; let bed = null; let beatTimer = 0; let danger = 0; let world = null;
export let muted = recall('tts-muted') === '1';

function boot() {
  if (ctx || muted) return Boolean(ctx);
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return false;
  ctx = new Audio();
  master = ctx.createGain();
  master.gain.value = 0.7;
  const limiter = ctx.createDynamicsCompressor();
  master.connect(limiter).connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  return true;
}

const gain = (value, to) => { const g = ctx.createGain(); g.gain.value = value; g.connect(to); return g; };
const filter = (type, freq, q, to) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; f.connect(to); return f; };
function hiss(to, type, freq, q, level) { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.loopStart = Math.random(); const g = gain(level, to); const f = filter(type, freq, q, g); s.connect(f); s.start(); return { stop: () => s.stop(), g, f }; }
function tone(to, type, freq, level) { const osc = ctx.createOscillator(); osc.type = type; osc.frequency.value = freq; const g = gain(level, to); osc.connect(g); osc.start(); return { stop: () => osc.stop(), g, osc }; }
function sway(param, depth, rate) { const osc = ctx.createOscillator(); osc.frequency.value = rate; const g = ctx.createGain(); g.gain.value = depth; osc.connect(g).connect(param); osc.start(); return { stop: () => osc.stop() }; }
function hit(freq, level, length, type = 'sine', to = master, bend = 0.5) {
  const t = ctx.currentTime; const osc = ctx.createOscillator(); const g = ctx.createGain(); osc.type = type;
  osc.frequency.setValueAtTime(freq, t); osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq * bend), t + length);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(g).connect(to); osc.start(t); osc.stop(t + length + 0.05);
}
function burst(freq, q, level, length, to = master) {
  const t = ctx.currentTime; const s = ctx.createBufferSource(); s.buffer = noise; const g = ctx.createGain();
  g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  s.connect(filter('bandpass', freq, q, g)); g.connect(to); s.start(t, Math.random() * 3, length + 0.05);
}

const BEDS = {
  'prison-escape': (out) => { const siren = tone(out, 'sawtooth', 340, 0); return { parts: [hiss(out, 'highpass', 1800, 0.3, 0.085), hiss(out, 'lowpass', 220, 0.4, 0.16), siren, sway(siren.osc.frequency, 90, 0.35)], tick: () => { siren.g.gain.setTargetAtTime(danger > 0.55 ? 0.006 * danger : 0, ctx.currentTime, 0.8); if (Math.random() < 0.012) burst(90, 0.6, 0.5, 2.6, out); } }; },
  'escape-room-gauntlet': (out) => { let n = 0; return { parts: [tone(out, 'sine', 55, 0.05), tone(out, 'sine', 82.6, 0.018), hiss(out, 'lowpass', 160, 0.5, 0.10)], tick: () => { n += 1; if (n % 4 === 0) { burst(n % 8 ? 2100 : 1500, 9, 0.35, 0.05, out); hit(n % 8 ? 190 : 150, 0.05, 0.07, 'triangle', out); } } }; },
  'zombie-apocalypse': (out) => { const roar = hiss(out, 'lowpass', 340, 0.6, 0.15); return { parts: [roar, sway(roar.g.gain, 0.05, 0.13), tone(out, 'sine', 43, 0.05)], tick: () => { if (Math.random() < 0.55) burst(1400 + Math.random() * 3200, 4, 0.05 + Math.random() * 0.12, 0.03, out); if (Math.random() < 0.02 + danger * 0.05) { const f = filter('bandpass', 420, 3, gain(0.5, out)); hit(74 + Math.random() * 30, 0.16, 1.5 + Math.random(), 'sawtooth', f, 0.72); } } }; },
  'island-survival': (out) => { const surf = hiss(out, 'lowpass', 620, 0.4, 0.13); const wash = hiss(out, 'highpass', 2400, 0.3, 0.018); const rain = hiss(out, 'highpass', 1700, 0.3, 0); return { parts: [surf, wash, rain, sway(surf.g.gain, 0.085, 0.11), sway(wash.g.gain, 0.014, 0.11), sway(surf.f.frequency, 260, 0.11)], tick: () => { rain.g.gain.setTargetAtTime(Math.max(0, danger - 0.25) * 0.11, ctx.currentTime, 1); if (Math.random() < 0.02 * danger) burst(80, 0.6, 0.55, 2.8, out); } }; },
  'mars-colony': (out) => { const wind = hiss(out, 'bandpass', 420, 1.6, 0.16); const high = hiss(out, 'bandpass', 1500, 5, 0.03); return { parts: [wind, high, tone(out, 'sine', 48, 0.055), sway(wind.f.frequency, 190, 0.09), sway(high.f.frequency, 500, 0.06)], tick: (n) => { high.g.gain.setTargetAtTime(0.02 + danger * 0.07, ctx.currentTime, 0.8); if (danger > 0.35 && n % 8 === 0) hit(880, 0.014, 0.16, 'square', out, 1); } }; }
};

export function play(id) {
  world = id;
  // Browsers only allow sound after a click. Until then the first choice starts it.
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  if (!boot() || !BEDS[id] || bed?.id === id) return;
  ctx.resume();
  hush();
  const out = gain(0, master);
  out.gain.setTargetAtTime(0.8, ctx.currentTime, 1.4);
  const { parts, tick } = BEDS[id](out);
  let n = 0;
  const timer = setInterval(() => { if (!document.hidden && ctx.state === 'running') tick(n += 1); }, 250);
  bed = { id, out, parts, timer };
  clearTimeout(beatTimer);
  const beat = () => {
    if (!bed) return;
    if (danger > 0.2 && !document.hidden) { const v = 0.55 * Math.min(1, danger); hit(62, v, 0.16); setTimeout(() => bed && hit(52, v * 0.7, 0.2), 170); }
    beatTimer = setTimeout(beat, 1000 / (1.05 + danger * 1.25));
  };
  beat();
}

function hush() {
  if (!bed) return;
  const old = bed;
  bed = null;
  clearInterval(old.timer);
  clearTimeout(beatTimer);
  old.out.gain.setTargetAtTime(0, ctx.currentTime, 0.4);
  setTimeout(() => { old.parts.forEach((part) => part.stop()); old.out.disconnect(); }, 2500);
}

export const setDanger = (value) => { danger = value; };

export function stop() { world = null; hush(); }

export function cue(name) {
  if (!bed && world && !muted) play(world);
  if (!ctx || muted) return;
  if (name === 'choose') { hit(130, 0.3, 0.18, 'triangle'); burst(900, 1, 0.09, 0.08); }
  if (name === 'died') { danger = 0; hit(88, 0.95, 1.8, 'sine', master, 0.28); burst(300, 0.5, 0.55, 0.7); const t = ctx.currentTime + 0.5; const osc = ctx.createOscillator(); const g = gain(0, master); osc.frequency.value = 988; osc.connect(g); g.gain.setValueAtTime(0.05, t); g.gain.setValueAtTime(0.05, t + 1.7); g.gain.linearRampToValueAtTime(0, t + 2.3); osc.start(t); osc.stop(t + 2.4); navigator.vibrate?.([80, 60, 260]); }
  if (name === 'survived') { danger = 0; [196, 293.7, 392, 493.9, 587.3].forEach((f, i) => { const t = ctx.currentTime + i * 0.17; const osc = ctx.createOscillator(); const g = gain(0, master); osc.type = 'triangle'; osc.frequency.value = f; osc.connect(g); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.09, t + 0.5); g.gain.exponentialRampToValueAtTime(0.0001, t + 4.6); osc.start(t); osc.stop(t + 4.8); }); }
  if (name === 'badge') { hit(659, 0.07, 0.5, 'triangle', master, 1); setTimeout(() => hit(988, 0.07, 0.8, 'triangle', master, 1), 120); }
}

export function setMuted(value) {
  muted = value;
  remember('tts-muted', value ? '1' : '0');
  if (value) { hush(); ctx?.suspend(); } else { boot(); ctx?.resume(); if (world) play(world); }
}
