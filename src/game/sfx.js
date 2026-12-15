/**
 * Lightweight Web Audio API sound effects & ambient night-desk hum
 * (zero external audio files).
 */

let audioCtx = null;
let muted = false;
let sfxEnabled = true;
let ambientEnabled = true;
let masterVolume = 0.8;
let ambientDesired = false;
let ambientNodes = null;

function getCtx() {
  if (muted || masterVolume <= 0 || typeof window === 'undefined') return null;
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
  if (!sfxEnabled || muted || masterVolume <= 0) return;
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const scaledGain = Math.max(0.0002, gainVal * masterVolume);
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(scaledGain, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration);
}

export function startAmbient() {
  ambientDesired = true;
  if (muted || !ambientEnabled || masterVolume <= 0 || ambientNodes) return;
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
    masterGain.gain.linearRampToValueAtTime(Math.max(0.0002, 0.018 * masterVolume), ctx.currentTime + 0.8);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(masterGain);
    masterGain.connect(ctx.destination);

    osc1.start();
    osc2.start();
    ambientNodes = { osc1, osc2, filter, masterGain };
  } catch (err) {
    console.warn('Ambient audio failed to start:', err);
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
  } catch (err) {
    console.warn('Ambient audio stop warning:', err);
  }
  ambientNodes = null;
}

export function setMuted(val) {
  muted = Boolean(val);
  if (muted) {
    stopAmbient(false);
  } else if (ambientDesired && ambientEnabled) {
    startAmbient();
  }
}

export function isMuted() {
  return muted;
}

export function setAudioSettings({
  sfxEnabled: nextSfx,
  ambientEnabled: nextAmbient,
  volume,
} = {}) {
  if (typeof nextSfx === 'boolean') {
    sfxEnabled = nextSfx;
  }
  if (typeof nextAmbient === 'boolean') {
    ambientEnabled = nextAmbient;
  }
  if (typeof volume === 'number' && !Number.isNaN(volume)) {
    masterVolume = Math.max(0, Math.min(1, volume));
  }
  if (muted || !ambientEnabled || masterVolume <= 0) {
    stopAmbient(false);
  } else if (ambientNodes && audioCtx) {
    ambientNodes.masterGain.gain.setTargetAtTime(0.018 * masterVolume, audioCtx.currentTime, 0.08);
  } else if (ambientDesired) {
    startAmbient();
  }
}

export function getAudioSettings() {
  return {
    muted,
    sfxEnabled,
    ambientEnabled,
    volume: masterVolume,
  };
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

export function playIntroCue() {
  tone(1400, 0.024, 'square', 0.038, 0);
  tone(65, 1.35, 'sine', 0.07, 0.03);
  tone(130, 1.15, 'triangle', 0.035, 0.08);
}

export function playThreatPulse() {
  tone(440, 0.09, 'sawtooth', 0.025, 0);
  tone(311.13, 0.14, 'sine', 0.045, 0.07);
}

export function playAiPowerUp() {
  tone(330, 0.1, 'triangle', 0.045, 0);
  tone(493.88, 0.1, 'triangle', 0.05, 0.07);
  tone(659.25, 0.12, 'sine', 0.055, 0.14);
  tone(880, 0.22, 'sine', 0.06, 0.21);
}

export function playTitleReveal() {
  tone(98, 1.45, 'sine', 0.065, 0);
  tone(146.83, 1.35, 'triangle', 0.04, 0.04);
  tone(196, 1.25, 'sine', 0.035, 0.08);
  tone(293.66, 1.1, 'sine', 0.03, 0.14);
}

export function playEvidenceFound() {
  tone(880, 0.09, 'sine', 0.06, 0);
  tone(1318.51, 0.14, 'triangle', 0.065, 0.065);
}

export function playStarEarn(starNum = 1) {
  const freqs = [523.25, 659.25, 783.99];
  const base = freqs[Math.max(0, Math.min(2, starNum - 1))];
  tone(base, 0.15, 'triangle', 0.08, 0);
  tone(base * 1.5, 0.22, 'sine', 0.065, 0.05);
}

export function playLevelUnlock() {
  tone(440, 0.1, 'triangle', 0.07, 0);
  tone(554.37, 0.1, 'triangle', 0.07, 0.08);
  tone(659.25, 0.11, 'triangle', 0.075, 0.16);
  tone(880, 0.24, 'sine', 0.09, 0.24);
}

export function playBootHum() {
  tone(110, 0.22, 'sine', 0.045, 0);
  tone(220, 0.28, 'triangle', 0.04, 0.08);
  tone(440, 0.18, 'sine', 0.035, 0.16);
}

export function playTypingBurst() {
  tone(1180, 0.018, 'triangle', 0.028, 0);
  tone(1040, 0.018, 'triangle', 0.025, 0.07);
  tone(1240, 0.018, 'triangle', 0.028, 0.14);
  tone(1100, 0.02, 'triangle', 0.025, 0.21);
}

export function playBossAlert() {
  tone(185, 0.22, 'sawtooth', 0.045, 0);
  tone(138.59, 0.28, 'sawtooth', 0.05, 0.2);
  tone(92.5, 0.45, 'sine', 0.06, 0.36);
}
