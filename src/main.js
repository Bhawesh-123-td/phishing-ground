import './style.css';
import MESSAGE_BANK from './data/game_messages.json';
import { FAMILY_LABELS, LEVELS, RED_FLAGS } from './game/levels.js';
import {
  createFamilyStats,
  generateSafeSlots,
  pickNextMessage,
  recordFamilyOutcome,
} from './game/sampler.js';
import { evaluateAnswer, formatRupees, streakMultiplier } from './game/scoring.js';
import { mutateMessage, updateMutationIntensity } from './game/mutator.js';
import {
  isMuted,
  playCorrect,
  playLevelClear,
  playPing,
  playScan,
  playWrong,
  setMuted,
} from './game/sfx.js';
import { OnDeviceScorer } from './ai/scorer.js';
import { loadBenchmarksJson, renderUnderTheHoodPanel } from './ui/under_the_hood.js';
import { renderLearnCard, renderSkillReportScreen } from './ui/skill_report.js';

const CHANNEL_META = {
  sms: { icon: '💬', label: 'SMS', css: 'ch-sms' },
  whatsapp: { icon: '📱', label: 'Chat', css: 'ch-whatsapp' },
  email: { icon: '✉️', label: 'Email', css: 'ch-email' },
};

const PERSONA_AVATARS = ['👵🏽', '🧑🏽‍🎓', '👨🏽‍💼', '🛵', '👩🏽‍🏫'];

const scorer = new OnDeviceScorer();

const state = {
  screen: 'title', // 'title' | 'play' | 'level_end' | 'skill_report'
  levelIndex: 0,
  score: 0,
  streak: 0,
  bestStreak: 0,
  timerEnabled: true,
  secondsLeft: LEVELS[0].secondsPerMessage,
  timerExpired: false,
  soundMuted: false,
  lastHitShake: false,
  animateNewMsg: false,
  animateStamp: false,

  familyStats: createFamilyStats(),
  recentOutcomes: [],
  mutationIntensity: LEVELS[0].baseMutation,
  peakMutation: LEVELS[0].baseMutation,
  usedIds: new Set(),
  safeSlots: new Set(),

  savings: LEVELS[0].startingSavings,
  scansLeft: LEVELS[0].scanBudget,
  messageIndex: 0,
  currentMessage: null,
  currentDisplayText: '',
  currentMutations: [],
  messageShownAt: 0,
  selectedFlags: [],
  scanOutput: null,
  scanning: false,
  feedback: null,
  roundHistory: [],
  allHistory: [],
  samplerInfo: null,

  modelStatus: 'loading', // 'loading' | 'ready' | 'error'
  modelError: null,
  latencyStats: { engine: 'wasm', count: 0, lastMs: null, p50Ms: null, p95Ms: null },
  showUnderHood: false,
  benchmarks: null,
  benchmarksError: null,
};

let timerHandle = null;

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function stopTimer() {
  if (timerHandle !== null) {
    window.clearInterval(timerHandle);
    timerHandle = null;
  }
}

function startTimer() {
  stopTimer();
  const level = LEVELS[state.levelIndex];
  state.secondsLeft = level.secondsPerMessage;
  state.timerExpired = false;
  if (!state.timerEnabled || state.feedback || state.screen !== 'play') return;

  timerHandle = window.setInterval(() => {
    if (state.feedback || state.screen !== 'play' || !state.timerEnabled) {
      stopTimer();
      return;
    }
    if (state.secondsLeft > 0) {
      state.secondsLeft -= 1;
      if (state.secondsLeft === 0) {
        state.timerExpired = true;
      }
      updateTimerDom();
    }
  }, 1000);
}

function updateTimerDom() {
  const fill = document.getElementById('timer-fill');
  const label = document.getElementById('timer-label');
  if (!fill || !label) return;
  const level = LEVELS[state.levelIndex];
  const pct = Math.max(0, Math.round((state.secondsLeft / level.secondsPerMessage) * 100));
  fill.style.width = `${pct}%`;
  fill.classList.toggle('urgent', state.secondsLeft <= 6);
  label.textContent = state.timerExpired ? '0s (no speed bonus)' : `${state.secondsLeft}s`;
}

function loadNextMessage(playSound = true) {
  const level = LEVELS[state.levelIndex];
  const picked = pickNextMessage({
    bank: MESSAGE_BANK,
    usedIds: state.usedIds,
    level,
    slotIndex: state.messageIndex,
    safeSlots: state.safeSlots,
    familyStats: state.familyStats,
  });
  state.currentMessage = picked.message;
  const mutated = mutateMessage(picked.message.text, state.mutationIntensity, {
    isScam: picked.message.is_scam,
  });
  state.currentDisplayText = mutated.text;
  state.currentMutations = mutated.applied;
  state.messageShownAt = performance.now();
  state.samplerInfo = picked.distribution;
  state.selectedFlags = [];
  state.scanOutput = null;
  state.scanning = false;
  state.feedback = null;
  state.lastHitShake = false;
  state.animateNewMsg = true;
  state.animateStamp = false;
  startTimer();
  if (playSound) playPing();
}

function startLevel(idx) {
  stopTimer();
  state.levelIndex = idx;
  const level = LEVELS[idx];
  state.screen = 'play';
  state.savings = level.startingSavings;
  state.scansLeft = level.scanBudget;
  state.messageIndex = 0;
  state.roundHistory = [];
  state.mutationIntensity = Math.max(level.baseMutation, state.mutationIntensity * 0.85);
  state.mutationIntensity = Math.round(state.mutationIntensity * 100) / 100;
  state.peakMutation = Math.max(state.peakMutation, state.mutationIntensity);
  state.safeSlots = generateSafeSlots(level.roundSize, level.safeCount);
  loadNextMessage(true);
  render();
}

function toggleFlag(flag) {
  if (state.feedback) return;
  const idx = state.selectedFlags.indexOf(flag);
  if (idx >= 0) {
    state.selectedFlags.splice(idx, 1);
  } else if (state.selectedFlags.length < 2) {
    state.selectedFlags.push(flag);
  } else {
    state.selectedFlags.shift();
    state.selectedFlags.push(flag);
  }
  render();
}

function submitVerdict(choice) {
  if (state.feedback || !state.currentMessage) return;
  stopTimer();
  const level = LEVELS[state.levelIndex];
  const result = evaluateAnswer({
    message: state.currentMessage,
    choice,
    selectedFlags: state.selectedFlags,
    level,
    streak: state.streak,
    timedBonusOk: state.timerEnabled && !state.timerExpired,
  });

  state.score = Math.max(0, state.score + result.pointsDelta);
  state.savings = Math.max(0, state.savings + result.savingsDelta);
  state.streak = result.nextStreak;
  state.bestStreak = Math.max(state.bestStreak, state.streak);
  state.feedback = result;
  state.lastHitShake = !result.verdictCorrect;
  state.animateStamp = true;

  if (result.verdictCorrect) {
    playCorrect();
  } else {
    playWrong();
  }

  if (state.currentMessage.is_scam) {
    recordFamilyOutcome(state.familyStats, state.currentMessage.family, result.verdictCorrect);
  }

  state.recentOutcomes.push(result.verdictCorrect);
  state.mutationIntensity = updateMutationIntensity(
    state.mutationIntensity,
    state.recentOutcomes,
    5,
  );
  state.peakMutation = Math.max(state.peakMutation, state.mutationIntensity);

  const entry = {
    message: state.currentMessage,
    displayText: state.currentDisplayText,
    mutationIntensity: state.mutationIntensity,
    decisionMs: Math.max(0, performance.now() - state.messageShownAt),
    choice,
    selectedFlags: [...state.selectedFlags],
    result,
  };
  state.roundHistory.push(entry);
  state.allHistory.push(entry);
  render();
}

function advanceMessage() {
  if (!state.feedback) return;
  const level = LEVELS[state.levelIndex];
  if (state.savings <= 0 || state.messageIndex + 1 >= level.roundSize) {
    stopTimer();
    state.screen = 'level_end';
    if (state.savings > 0) playLevelClear();
    render();
    return;
  }
  state.messageIndex += 1;
  loadNextMessage(true);
  render();
}

async function runCoPilotScan() {
  if (state.scanning || state.scansLeft <= 0 || state.feedback || !state.currentMessage) return;
  if (state.modelStatus === 'error') return;

  state.scanning = true;
  playScan();
  render();
  try {
    if (scorer.engine === 'wasm' && !scorer.ready) {
      await scorer.init();
      state.modelStatus = 'ready';
    }
    const out = await scorer.explainWithOcclusion(state.currentDisplayText);
    state.scansLeft -= 1;
    state.scanOutput = out;
    state.latencyStats = out.stats;
  } catch (err) {
    if (scorer.engine === 'openvino') {
      scorer.localServer.available = false;
      scorer.localServer.reason = 'Local OpenVINO server disconnected; switched back to Browser WASM.';
      scorer.setEngine('wasm');
      try {
        if (!scorer.ready) await scorer.init();
        const out = await scorer.explainWithOcclusion(state.currentDisplayText);
        state.scansLeft -= 1;
        state.scanOutput = out;
        state.latencyStats = out.stats;
        state.modelStatus = 'ready';
      } catch (wasmErr) {
        state.modelStatus = 'error';
        state.modelError = wasmErr instanceof Error ? wasmErr.message : String(wasmErr);
      }
    } else {
      state.modelStatus = 'error';
      state.modelError = err instanceof Error ? err.message : String(err);
    }
  } finally {
    state.scanning = false;
    render();
  }
}

function renderHighlightedBody(text, scanOutput) {
  if (!scanOutput || !scanOutput.wordAttributions?.length) {
    return escapeHtml(text);
  }
  const scamSet = new Set(scanOutput.topScamWords.map((w) => w.index));
  const safeSet = new Set(scanOutput.topSafeWords.map((w) => w.index));

  return scanOutput.wordAttributions
    .map((item) => {
      const safeToken = escapeHtml(item.token);
      if (scamSet.has(item.index)) {
        const pct = Math.round(item.delta * 100);
        return `<span class="tok-scam" title="Removed -> risk drops ${pct}%">${safeToken}</span>`;
      }
      if (safeSet.has(item.index)) {
        const pct = Math.round(item.delta * 100);
        return `<span class="tok-safe" title="Removed -> risk rises ${Math.abs(pct)}%">${safeToken}</span>`;
      }
      return safeToken;
    })
    .join(' ');
}

function renderScanPanel() {
  if (!state.scanOutput) return '';
  const out = state.scanOutput;
  const riskPct = Math.round(out.scamRisk * 100);
  const riskClass = riskPct >= 65 ? 'risk-high' : riskPct >= 40 ? 'risk-mid' : 'risk-low';
  const riskIcon = riskPct >= 65 ? '🚨' : riskPct >= 40 ? '⚠️' : '🛡️';
  const predLabel = FAMILY_LABELS[out.predictedClass] || out.predictedClass;

  const scamPills = out.topScamWords
    .map(
      (w) =>
        `<span class="word-pill scam">▲ "${escapeHtml(w.token)}" (+${Math.round(w.delta * 100)}%)</span>`,
    )
    .join('');

  const safePills = out.topSafeWords
    .map(
      (w) =>
        `<span class="word-pill safe">▼ "${escapeHtml(w.token)}" (${Math.round(w.delta * 100)}%)</span>`,
    )
    .join('');

  const engineTag = out.engineUsed === 'openvino' ? 'Local OpenVINO CPU' : 'Browser WASM';

  return `
    <div class="scan-result" aria-live="polite">
      <div class="scan-head">
        <span class="risk-badge ${riskClass}">${riskIcon} ${riskPct}% Scam Risk · ${escapeHtml(predLabel)}</span>
        <span class="latency-text">Batched ${out.batchSize} variants in ${out.latencyMs.toFixed(2)} ms · ${engineTag}</span>
      </div>
      <div>
        <strong style="font-size:0.78rem;color:var(--muted);">Word-occlusion drivers (1 batched inference call):</strong>
        <div class="word-pills">
          ${scamPills || '<span class="word-pill">No strong scam tokens</span>'}
          ${safePills}
        </div>
      </div>
      <p class="scan-note">Co-pilot runs 100% on-device. Scammers at high mutation can fool AI—always verify yourself.</p>
    </div>
  `;
}

function renderTopbar() {
  const lat = state.latencyStats;
  const latPill =
    lat.count > 0
      ? ` · p50 ${lat.p50Ms.toFixed(2)}ms`
      : '';

  let aiPill = `<span class="pill">⏳ Loading AI...</span>`;
  if (state.modelStatus === 'ready') {
    const engLabel = scorer.engine === 'openvino' ? 'OpenVINO' : 'ORT-Web WASM';
    aiPill = `<span class="pill pill-ready">⚡ ${engLabel}${latPill}</span>`;
  } else if (state.modelStatus === 'error') {
    aiPill = `<span class="pill pill-error">⚠ Manual Mode</span>`;
  }

  return `
    <header class="topbar">
      <div class="brand" id="brand-home" role="button" tabindex="0" title="Return to Title Screen">
        <span class="logo" aria-hidden="true">SD</span>
        <div>
          <h1>Phishing Ground</h1>
          <p>Suraksha Desk · Scam Defense Trainer</p>
        </div>
      </div>
      <div class="header-pills">
        <span class="pill pill-privacy">🔒 100% On-Device</span>
        ${aiPill}
        <button type="button" id="mute-btn" class="btn-chip" aria-pressed="${state.soundMuted ? 'true' : 'false'}" title="Toggle sound effects">
          ${state.soundMuted ? '🔇 Muted' : '🔊 SFX'}
        </button>
        <button type="button" id="toggle-uth-btn" class="btn-chip ${state.showUnderHood ? 'active' : ''}" aria-expanded="${state.showUnderHood ? 'true' : 'false'}">
          ⚙️ Under the Hood
        </button>
      </div>
    </header>
  `;
}

function renderTitleScreen() {
  const cases = LEVELS.map((lv, idx) => `
    <button type="button" class="case-card" data-start-level="${idx}">
      <span class="case-avatar" aria-hidden="true">${PERSONA_AVATARS[idx] || '🛡️'}</span>
      <span class="level-tag" style="display:block;">Case 0${lv.id}</span>
      <h3>${escapeHtml(lv.personaName)}</h3>
      <p>${escapeHtml(lv.personaRole)}</p>
      <p style="margin-top:0.35rem;color:var(--accent);font-weight:700;">${escapeHtml(lv.title)}</p>
      <p style="margin-top:0.2rem;">Savings: ${formatRupees(lv.startingSavings)}</p>
    </button>
  `).join('');

  return `
    <section class="title-hero" aria-label="Game start screen">
      <span class="hero-kicker">🛡️ Game for Good 2026 · On-Device AI Edition</span>
      <h2 class="hero-title">Defend Citizens at the Suraksha Desk.</h2>
      <p class="hero-lead">
        Scammers are flooding inboxes with fake KYC freezes, UPI collect traps, and urgent impersonations—mixed with real bank alerts.
        Protect each citizen's savings before they hit ₹0, use your on-device AI Co-pilot wisely, and outsmart an adaptive adversary.
      </p>

      <div class="hero-cta-row">
        <button type="button" id="start-shift-btn" class="btn-start-game">
          ▶ START SHIFT (CASE 01)
        </button>
        <span class="pill pill-privacy">
          ${
            scorer.engine === 'openvino'
              ? '🔒 Zero Cloud Calls · Running on Local Intel OpenVINO CPU'
              : '🔒 Zero Cloud Calls · Running Locally in Browser WASM'
          }
        </span>
      </div>

      <div class="how-grid">
        <div class="how-card">
          <strong>1. Inspect the Phone</strong>
          <span>Spot urgency, fake links, OTP/PIN asks, or legitimate look-alikes. Press <code>S</code> (SAFE) or <code>F</code> (SCAM).</span>
        </div>
        <div class="how-card">
          <strong>2. Deploy AI Scan (3/level)</strong>
          <span>Press <code>A</code> to run on-device word-occlusion AI and highlight suspicious words in one batched pass.</span>
        </div>
        <div class="how-card">
          <strong>3. Beat Adaptive Scammers</strong>
          <span>As your accuracy climbs, scammers mutate text with Hinglish, leetspeak, and spacing to fool the AI!</span>
        </div>
      </div>

      <span class="level-tag" style="display:block;margin-bottom:0.55rem;">Or Jump Straight to a Citizen Case:</span>
      <div class="case-grid">${cases}</div>
    </section>
  `;
}

function renderHudStrip() {
  const level = LEVELS[state.levelIndex];
  const pct = Math.max(0, Math.round((state.savings / level.startingSavings) * 100));
  const mult = streakMultiplier(state.streak);
  const pips = Array.from({ length: level.roundSize }, (_, i) => {
    const past = state.roundHistory[i];
    if (past) {
      return `<span class="pip ${past.result.verdictCorrect ? 'ok' : 'bad'}" title="Message ${i + 1}: ${past.result.verdictCorrect ? 'Correct' : 'Missed'}"></span>`;
    }
    if (i === state.messageIndex && state.screen === 'play') {
      return `<span class="pip current" title="Current Message ${i + 1}"></span>`;
    }
    return `<span class="pip" title="Upcoming Message ${i + 1}"></span>`;
  }).join('');

  return `
    <div class="hud-strip" aria-label="Game status HUD">
      <div class="hud-tile ${state.lastHitShake ? 'shake' : ''}">
        <span class="hud-k">Citizen Savings</span>
        <span class="hud-v ${pct <= 35 ? 'savings-low' : ''}">${formatRupees(state.savings)}</span>
      </div>
      <div class="hud-tile">
        <span class="hud-k">Shift Score</span>
        <span class="hud-v">${state.score.toLocaleString()}</span>
      </div>
      <div class="hud-tile">
        <span class="hud-k">Streak Multiplier</span>
        <span class="hud-v ${state.streak >= 2 ? 'streak-hot' : ''}">${state.streak} 🔥 (${mult.toFixed(2)}x)</span>
      </div>
      <div class="hud-tile">
        <span class="hud-k">Scammer AI Threat</span>
        <span class="hud-v">m = ${state.mutationIntensity.toFixed(2)}</span>
      </div>
    </div>
    <div class="pip-strip" aria-label="Round progress">${pips}</div>
  `;
}

function renderSidebar() {
  const level = LEVELS[state.levelIndex];
  const pct = Math.max(0, Math.round((state.savings / level.startingSavings) * 100));
  const avatar = PERSONA_AVATARS[state.levelIndex] || '🛡️';
  const levelButtons = LEVELS.map(
    (lv, i) => `
      <button type="button" class="btn-chip ${i === state.levelIndex ? 'active' : ''}" data-level="${i}">
        L${lv.id}
      </button>
    `,
  ).join('');

  return `
    <aside class="panel" aria-label="Citizen dossier and desk settings">
      <div class="persona-card-head">
        <span class="persona-avatar-lg" aria-hidden="true">${avatar}</span>
        <div>
          <span class="level-tag">Case 0${level.id} / 0${LEVELS.length}</span>
          <h2 class="persona-name">${escapeHtml(level.personaName)}</h2>
          <p class="persona-role">${escapeHtml(level.personaRole)}</p>
        </div>
      </div>
      <p class="persona-bio">${escapeHtml(level.personaBio)}</p>

      <div class="meter-label">
        <span>Savings Shield</span>
        <span>${pct}%</span>
      </div>
      <div class="meter-track" role="progressbar" aria-valuemin="0" aria-valuemax="${level.startingSavings}" aria-valuenow="${state.savings}" aria-label="Citizen savings">
        <div class="meter-fill ${pct <= 35 ? 'low' : ''}" style="width: ${pct}%"></div>
      </div>

      <div class="mutation-box" aria-label="Scammer AI adaptive mutation intensity">
        <div class="meter-label" style="margin-bottom:0.25rem;">
          <span>Adversary Mutation</span>
          <span>m = ${state.mutationIntensity.toFixed(2)}</span>
        </div>
        <div class="meter-track" aria-hidden="true">
          <div class="meter-fill ${state.mutationIntensity >= 0.5 ? 'low' : ''}" style="width:${Math.round(state.mutationIntensity * 100)}%"></div>
        </div>
        <span style="display:block;font-size:0.73rem;color:var(--muted);margin-top:0.35rem;">
          ${
            state.mutationIntensity >= 0.6
              ? 'High evasion: leetspeak & spacing active—Co-pilot is less reliable!'
              : state.mutationIntensity >= 0.25
                ? 'Adaptive: scammers reword urgency & links as your accuracy rises.'
                : 'Baseline: rises when recent accuracy > 80%, eases below 50%.'
          }
        </span>
      </div>

      <div class="controls-meta">
        <label class="toggle-label">
          <span>Per-message timer</span>
          <input type="checkbox" id="timer-toggle" ${state.timerEnabled ? 'checked' : ''} />
        </label>
        <div>
          <span style="display:block;color:var(--muted);margin-bottom:0.3rem;">AI Engine:</span>
          <div class="engine-toggle" role="group" aria-label="AI inference engine">
            <button
              type="button"
              class="btn-chip ${scorer.engine === 'wasm' ? 'active' : ''}"
              data-engine="wasm"
              aria-pressed="${scorer.engine === 'wasm' ? 'true' : 'false'}"
            >
              WASM
            </button>
            <button
              type="button"
              class="btn-chip ${scorer.engine === 'openvino' ? 'active' : ''}"
              data-engine="openvino"
              aria-pressed="${scorer.engine === 'openvino' ? 'true' : 'false'}"
              ${scorer.localServer.available ? '' : 'disabled'}
              title="${escapeHtml(scorer.localServer.reason)}"
            >
              OpenVINO
            </button>
          </div>
        </div>
        <div>
          <span style="display:block;color:var(--muted);margin-bottom:0.3rem;">Jump Case (1–${LEVELS.length}):</span>
          <div class="level-tabs">${levelButtons}</div>
        </div>
      </div>
    </aside>
  `;
}

function renderPlayArea() {
  const level = LEVELS[state.levelIndex];
  const msg = state.currentMessage;
  const ch = CHANNEL_META[msg.channel] || CHANNEL_META.sms;
  const locked = Boolean(state.feedback);

  const timerHtml = state.timerEnabled
    ? `
      <div class="timer-wrap">
        <div class="timer-bar" aria-hidden="true">
          <div id="timer-fill" class="timer-bar-fill ${state.secondsLeft <= 6 ? 'urgent' : ''}" style="width:${Math.round((state.secondsLeft / level.secondsPerMessage) * 100)}%"></div>
        </div>
        <span id="timer-label">${state.timerExpired ? '0s (no speed bonus)' : `${state.secondsLeft}s`}</span>
      </div>
    `
    : `<span class="timer-wrap">Timer Off</span>`;

  const flagButtons = RED_FLAGS.map((flag, i) => {
    const active = state.selectedFlags.includes(flag);
    return `
      <button
        type="button"
        class="flag-chip"
        data-flag="${escapeHtml(flag)}"
        aria-pressed="${active ? 'true' : 'false'}"
        ${locked ? 'disabled' : ''}
      >
        <span class="key-hint">${i + 1}</span>
        <span>${active ? '✓ ' : ''}${escapeHtml(flag)}</span>
      </button>
    `;
  }).join('');

  const scanDisabled =
    locked || state.scanning || state.scansLeft <= 0 || state.modelStatus === 'error';
  const scanLabel = state.scanning
    ? 'Scanning...'
    : `🔍 AI Co-pilot Scan (${state.scansLeft} left)`;

  const latText =
    state.latencyStats.count > 0
      ? `Last (${scorer.engine === 'openvino' ? 'OV' : 'WASM'}): ${state.latencyStats.lastMs.toFixed(2)} ms · p50: ${state.latencyStats.p50Ms.toFixed(2)} ms`
      : scorer.engine === 'openvino'
        ? 'Local OpenVINO ready'
        : 'Local WASM ready';

  let stampHtml = '';
  let feedbackHtml = '';
  if (state.feedback) {
    const fb = state.feedback;
    const isLast = state.savings <= 0 || state.messageIndex + 1 >= level.roundSize;
    const truthFlags = msg.flags.length ? msg.flags.join(', ') : 'None (Legitimate)';
    const icon = fb.verdictCorrect ? '✅' : '❌';
    const stampText =
      fb.outcome === 'correct'
        ? msg.is_scam
          ? '🛡️ SCAM BLOCKED'
          : '✅ VERIFIED SAFE'
        : fb.outcome === 'missed_scam'
          ? `💸 SCAMMED ${formatRupees(fb.savingsDelta)}`
          : '⚠️ FALSE ALARM';
    stampHtml = `<div class="stamp-row"><div class="verdict-stamp ${fb.verdictCorrect ? 'ok' : 'bad'} ${state.animateStamp ? 'animate-stamp' : ''}" aria-hidden="true">${stampText}</div></div>`;

    feedbackHtml = `
      <div class="feedback-card ${fb.outcome}" role="status" aria-live="polite">
        <div class="feedback-head">
          <h3>${icon} ${escapeHtml(fb.headline)}</h3>
          <strong>${fb.pointsDelta >= 0 ? `+${fb.pointsDelta}` : fb.pointsDelta} pts</strong>
        </div>
        <p>${escapeHtml(fb.subtext)}</p>
        <p>
          <strong>Actual class:</strong> ${escapeHtml(FAMILY_LABELS[msg.family] || msg.family)} ·
          <strong>Key flags:</strong> ${escapeHtml(truthFlags)}
        </p>
        <p style="color:var(--muted);">${escapeHtml(msg.reason)}</p>
        <button type="button" id="next-msg-btn" class="btn-primary">
          ${isLast ? 'Finish Case →' : 'Next Message →'} <span class="key-hint">Enter</span>
        </button>
      </div>
    `;
  }

  return `
    <section class="panel" aria-label="Citizen smartphone inbox">
      ${
        state.modelStatus === 'error'
          ? `<div class="alert-banner" role="alert">
              <div class="uth-row-between">
                <span><strong>On-Device AI Co-pilot unavailable:</strong> ${escapeHtml(state.modelError || 'The local model failed to load.')} All 5 levels remain fully playable in manual mode.</span>
                <button type="button" id="retry-ai-btn" class="btn-chip">↻ Retry AI Load</button>
              </div>
            </div>`
          : ''
      }
      <div class="inbox-top">
        <strong>📥 Incoming Alert ${state.messageIndex + 1} of ${level.roundSize}</strong>
        ${timerHtml}
      </div>

      <article class="phone-frame ${state.scanning ? 'scanning' : ''} ${state.animateNewMsg ? 'animate-in' : ''}">
        <div class="phone-statusbar" aria-hidden="true">
          <span>9:41</span>
          <span class="phone-notch"></span>
          <span>5G · 94% 🔋</span>
        </div>
        <div class="phone-appbar ${ch.css}">
          <span class="channel-badge">${ch.icon} ${ch.label}</span>
          <span class="sender-id">${escapeHtml(msg.sender)}</span>
        </div>
        <div class="phone-screen">
          ${stampHtml}
          <div class="msg-bubble ${ch.css}">
            <p class="msg-body">${renderHighlightedBody(state.currentDisplayText, state.scanOutput)}</p>
          </div>

          <div class="copilot-bar">
            <button type="button" id="scan-btn" class="btn-scan" ${scanDisabled ? 'disabled' : ''}>
              ${scanLabel} <span class="key-hint">A</span>
            </button>
            <span class="latency-text">${latText}</span>
          </div>
          ${renderScanPanel()}
        </div>
      </article>

      <div class="flags-section">
        <p class="flags-title">Optional bonus — tag up to 2 red flags (keys 1–6):</p>
        <div class="flags-grid">${flagButtons}</div>
      </div>

      <div class="verdict-row">
        <button type="button" id="btn-safe" class="btn-verdict btn-safe" ${locked ? 'disabled' : ''}>
          ✓ SAFE <span class="key-hint">S</span>
        </button>
        <button type="button" id="btn-scam" class="btn-verdict btn-scam" ${locked ? 'disabled' : ''}>
          ⚠ SCAM <span class="key-hint">F</span>
        </button>
      </div>

      ${feedbackHtml}
    </section>
  `;
}

function renderLevelEnd() {
  const level = LEVELS[state.levelIndex];
  const total = state.roundHistory.length;
  const correct = state.roundHistory.filter((r) => r.result.verdictCorrect).length;
  const missedScams = state.roundHistory.filter((r) => r.result.outcome === 'missed_scam').length;
  const falseAlarms = state.roundHistory.filter((r) => r.result.outcome === 'false_alarm').length;
  const accPct = total > 0 ? Math.round((correct / total) * 100) : 0;
  const survived = state.savings > 0;
  const hasNext = state.levelIndex + 1 < LEVELS.length;

  return `
    <section class="panel summary-card" aria-label="Case summary">
      <span class="level-tag">Case 0${level.id} Complete</span>
      <h2>${survived ? `🛡️ ${escapeHtml(level.personaName)} Protected!` : `💸 ${escapeHtml(level.personaName)}'s Savings Hit ₹0`}</h2>
      <p style="color:var(--muted);">
        ${
          survived
            ? `You defended ${escapeHtml(level.personaName)} with ${formatRupees(state.savings)} remaining.`
            : 'Too many scams slipped through. Replay this case or review the Learn Card below.'
        }
      </p>

      <div class="summary-grid">
        <div class="stat-box">
          <span class="val">${accPct}%</span>
          <span class="lbl">Accuracy (${correct}/${total})</span>
        </div>
        <div class="stat-box">
          <span class="val">${state.score}</span>
          <span class="lbl">Total Score</span>
        </div>
        <div class="stat-box">
          <span class="val">${missedScams}</span>
          <span class="lbl">Missed Scams</span>
        </div>
        <div class="stat-box">
          <span class="val">${falseAlarms}</span>
          <span class="lbl">False Alarms</span>
        </div>
      </div>

      ${renderLearnCard(level)}

      <div style="display:flex;gap:0.75rem;flex-wrap:wrap;margin-top:1rem;">
        ${
          hasNext
            ? `<button type="button" id="next-level-btn" class="btn-primary">Next Case: Level ${level.id + 1} →</button>`
            : `<button type="button" id="view-report-btn" class="btn-primary">View Skill Report →</button>`
        }
        <button type="button" id="replay-level-btn" class="btn-chip" style="padding:0.65rem 1rem;font-size:0.9rem;">
          Replay Case 0${level.id}
        </button>
        ${
          hasNext
            ? `<button type="button" id="view-report-btn" class="btn-chip" style="padding:0.65rem 1rem;font-size:0.9rem;">View Skill Report</button>`
            : ''
        }
      </div>
    </section>
  `;
}

function bindEvents() {
  const brandHome = document.getElementById('brand-home');
  brandHome?.addEventListener('click', () => {
    stopTimer();
    state.screen = 'title';
    render();
  });
  brandHome?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      stopTimer();
      state.screen = 'title';
      render();
    }
  });

  document.getElementById('mute-btn')?.addEventListener('click', () => {
    state.soundMuted = !state.soundMuted;
    setMuted(state.soundMuted);
    render();
  });

  document.getElementById('start-shift-btn')?.addEventListener('click', () => startLevel(0));
  document.querySelectorAll('[data-start-level]').forEach((btn) => {
    btn.addEventListener('click', () => {
      startLevel(Number(btn.getAttribute('data-start-level')));
    });
  });

  document.getElementById('toggle-uth-btn')?.addEventListener('click', () => {
    state.showUnderHood = !state.showUnderHood;
    render();
  });

  document.getElementById('close-uth-btn')?.addEventListener('click', () => {
    state.showUnderHood = false;
    render();
  });

  document.querySelectorAll('[data-engine]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.getAttribute('data-engine');
      if (scorer.setEngine(next)) {
        state.latencyStats = scorer.getLatencyStats(scorer.engine);
        render();
      }
    });
  });

  document.getElementById('recheck-ov-btn')?.addEventListener('click', async () => {
    await scorer.probeLocalOpenVino();
    if (scorer.localServer.available) {
      state.modelStatus = 'ready';
      state.modelError = null;
    }
    state.latencyStats = scorer.getLatencyStats(scorer.engine);
    render();
  });

  document.getElementById('timer-toggle')?.addEventListener('change', (e) => {
    state.timerEnabled = e.target.checked;
    if (state.timerEnabled) {
      startTimer();
    } else {
      stopTimer();
    }
    render();
  });

  document.querySelectorAll('[data-level]').forEach((btn) => {
    btn.addEventListener('click', () => {
      startLevel(Number(btn.getAttribute('data-level')));
    });
  });

  document.querySelectorAll('[data-flag]').forEach((btn) => {
    btn.addEventListener('click', () => {
      toggleFlag(btn.getAttribute('data-flag'));
    });
  });

  document.getElementById('retry-ai-btn')?.addEventListener('click', async () => {
    state.modelStatus = 'loading';
    state.modelError = null;
    render();
    try {
      await scorer.init();
      state.modelStatus = 'ready';
      const warmText = state.currentDisplayText || MESSAGE_BANK[0].text;
      const warm = await scorer.scoreMessage(warmText);
      state.latencyStats = warm.stats;
    } catch (err) {
      state.modelStatus = 'error';
      state.modelError = err instanceof Error ? err.message : String(err);
    }
    render();
  });

  document.getElementById('scan-btn')?.addEventListener('click', runCoPilotScan);
  document.getElementById('btn-safe')?.addEventListener('click', () => submitVerdict('safe'));
  document.getElementById('btn-scam')?.addEventListener('click', () => submitVerdict('scam'));
  document.getElementById('next-msg-btn')?.addEventListener('click', advanceMessage);
  document.getElementById('next-level-btn')?.addEventListener('click', () => startLevel(state.levelIndex + 1));
  document.getElementById('replay-level-btn')?.addEventListener('click', () => startLevel(state.levelIndex));
  document.getElementById('view-report-btn')?.addEventListener('click', () => {
    state.screen = 'skill_report';
    render();
  });
  document.getElementById('replay-all-btn')?.addEventListener('click', () => {
    state.score = 0;
    state.streak = 0;
    state.bestStreak = 0;
    state.allHistory = [];
    state.recentOutcomes = [];
    state.mutationIntensity = LEVELS[0].baseMutation;
    state.peakMutation = LEVELS[0].baseMutation;
    state.familyStats = createFamilyStats();
    state.usedIds = new Set();
    startLevel(0);
  });
}

function render() {
  const root = document.getElementById('app');
  const uthHtml =
    state.showUnderHood && state.screen !== 'skill_report'
      ? renderUnderTheHoodPanel({
          scorer,
          benchmarks: state.benchmarks,
          benchmarksError: state.benchmarksError,
        })
      : '';

  if (state.screen === 'title') {
    root.innerHTML = `
      <a class="skip-link" href="#main-desk">Skip to Suraksha Desk</a>
      ${renderTopbar()}
      ${uthHtml}
      <main id="main-desk">${renderTitleScreen()}</main>
    `;
    bindEvents();
    return;
  }

  let mainBody;
  if (state.screen === 'play') {
    mainBody = renderPlayArea();
  } else if (state.screen === 'level_end') {
    mainBody = renderLevelEnd();
  } else {
    mainBody = renderSkillReportScreen({
      allHistory: state.allHistory,
      score: state.score,
      bestStreak: state.bestStreak,
      mutationIntensity: state.peakMutation,
      scorer,
      benchmarks: state.benchmarks,
      benchmarksError: state.benchmarksError,
    });
  }

  root.innerHTML = `
    <a class="skip-link" href="#main-desk">Skip to Suraksha Desk</a>
    ${renderTopbar()}
    ${uthHtml}
    ${state.screen !== 'skill_report' ? renderHudStrip() : ''}
    <main id="main-desk" class="desk-grid">
      ${renderSidebar()}
      <div>${mainBody}</div>
    </main>
  `;
  bindEvents();
  // Reset one-shot animations so flag/mute/panel toggles never replay them
  state.animateNewMsg = false;
  state.animateStamp = false;
  state.lastHitShake = false;
}

window.addEventListener('keydown', (e) => {
  if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;

  if (e.key === 'Escape' && state.showUnderHood) {
    e.preventDefault();
    state.showUnderHood = false;
    render();
    return;
  }

  if (state.screen === 'title' && e.key === 'Enter') {
    e.preventDefault();
    startLevel(0);
    return;
  }

  if (state.screen !== 'play') return;

  const k = e.key.toLowerCase();
  if (!state.feedback) {
    if (k === 's') {
      e.preventDefault();
      submitVerdict('safe');
    } else if (k === 'f') {
      e.preventDefault();
      submitVerdict('scam');
    } else if (k === 'a') {
      e.preventDefault();
      runCoPilotScan();
    } else if (/^[1-6]$/.test(k)) {
      e.preventDefault();
      toggleFlag(RED_FLAGS[Number(k) - 1]);
    }
  } else if (k === 'enter' || k === ' ') {
    e.preventDefault();
    advanceMessage();
  }
});

async function boot() {
  state.soundMuted = isMuted();
  render();

  loadBenchmarksJson()
    .then((b) => {
      state.benchmarks = b;
      render();
    })
    .catch((err) => {
      state.benchmarksError = err instanceof Error ? err.message : String(err);
      render();
    });

  // 1. Probe local OpenVINO first (fast on localhost; instant no-op on hosted builds)
  await scorer.probeLocalOpenVino();

  if (scorer.localServer.available) {
    state.modelStatus = 'ready';
    try {
      const warm = await scorer.scoreMessage(MESSAGE_BANK[0].text);
      state.latencyStats = warm.stats;
    } catch {
      state.latencyStats = scorer.getLatencyStats('openvino');
    }
    render();
    // Preload WASM silently in background so switching engines or fallback is instant
    scorer.init().catch(() => {});
    return;
  }

  // 2. Otherwise initialize Browser WASM (hosted build or local without server/app.py)
  try {
    await scorer.init();
    state.modelStatus = 'ready';
    const warm = await scorer.scoreMessage(MESSAGE_BANK[0].text);
    state.latencyStats = warm.stats;
  } catch (err) {
    state.modelStatus = 'error';
    state.modelError = err instanceof Error ? err.message : String(err);
  }
  render();
}

boot();
