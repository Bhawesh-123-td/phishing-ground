/**
 * Lightweight Web Audio API sound effects & ambient night-desk hum
 * (zero external audio files).
 */

let audioCtx = null;
let muted = false;
let ambientDesired = false;
let ambientNodes = null;

function getCtx() {
  if (muted || typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function tone(freq, duration, type = 'sine', gainVal = 0.08, delay = 0) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(gainVal, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration);
}

export function startAmbient() {
  ambientDesired = true;
  if (muted || ambientNodes) return;
  const ctx = getCtx();
  if (!ctx) return;

  try {
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const masterGain = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.value = 58;
    osc2.type = 'triangle';
    osc2.frequency.value = 87;

    filter.type = 'lowpass';
    filter.frequency.value = 175;

    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    masterGain.gain.linearRampToValueAtTime(0.018, ctx.currentTime + 0.8);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(masterGain);
    masterGain.connect(ctx.destination);

    osc1.start();
    osc2.start();
    ambientNodes = { osc1, osc2, filter, masterGain };
  } catch {
    ambientNodes = null;
  }
}

export function stopAmbient(clearDesired = true) {
  if (clearDesired) {
    ambientDesired = false;
  }
  if (!ambientNodes) return;
  try {
    ambientNodes.osc1.stop();
    ambientNodes.osc2.stop();
    ambientNodes.masterGain.disconnect();
  } catch {
    // Ignore stop errors if context already closed
  }
  ambientNodes = null;
}

export function setMuted(val) {
  muted = Boolean(val);
  if (muted) {
    stopAmbient(false);
  } else if (ambientDesired) {
    startAmbient();
  }
}

export function isMuted() {
  return muted;
}

export function playPing() {
  tone(740, 0.08, 'sine', 0.06, 0);
  tone(980, 0.09, 'sine', 0.05, 0.07);
}

export function playScan() {
  tone(520, 0.09, 'triangle', 0.07, 0);
  tone(780, 0.09, 'triangle', 0.07, 0.08);
  tone(1040, 0.14, 'sine', 0.07, 0.16);
}

export function playCorrect() {
  tone(523.25, 0.1, 'triangle', 0.08, 0);
  tone(659.25, 0.1, 'triangle', 0.08, 0.07);
  tone(783.99, 0.18, 'sine', 0.09, 0.14);
}

export function playWrong() {
  tone(220, 0.16, 'sawtooth', 0.07, 0);
  tone(165, 0.24, 'sawtooth', 0.07, 0.13);
}

export function playLevelClear() {
  tone(523.25, 0.12, 'triangle', 0.08, 0);
  tone(659.25, 0.12, 'triangle', 0.08, 0.1);
  tone(783.99, 0.12, 'triangle', 0.08, 0.2);
  tone(1046.5, 0.28, 'sine', 0.1, 0.3);
}

export function playLampClick() {
  tone(1400, 0.025, 'square', 0.05, 0);
  tone(180, 0.07, 'sine', 0.08, 0.02);
}

export function playCinematicChord() {
  tone(110, 1.1, 'sine', 0.05, 0);
  tone(164.81, 1.0, 'triangle', 0.035, 0.06);
  tone(220, 0.9, 'sine', 0.03, 0.12);
}

export function playStamp() {
  tone(135, 0.09, 'triangle', 0.11, 0);
  tone(72, 0.14, 'sine', 0.1, 0.015);
  tone(920, 0.025, 'square', 0.04, 0);
}

export function playPaper() {
  tone(920, 0.045, 'triangle', 0.035, 0);
  tone(1380, 0.06, 'sine', 0.03, 0.03);
}

export function playPhoneBuzz() {
  tone(190, 0.09, 'sawtooth', 0.04, 0);
  tone(210, 0.09, 'sawtooth', 0.04, 0.12);
}

export function playKeyTap() {
  tone(1150, 0.022, 'triangle', 0.04, 0);
}
