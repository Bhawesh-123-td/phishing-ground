import './style.css';
import MESSAGE_BANK from './data/game_messages.json';
import { FAMILY_LABELS, LEVELS, RED_FLAGS } from './game/levels.js';
import {
  createFamilyStats,
  generateSafeSlots,
  pickNextMessage,
  recordFamilyOutcome,
} from './game/sampler.js';
import { evaluateAnswer, formatRupees } from './game/scoring.js';
import { mutateMessage, updateMutationIntensity } from './game/mutator.js';
import { OnDeviceScorer } from './ai/scorer.js';
import { loadBenchmarksJson, renderUnderTheHoodPanel } from './ui/under_the_hood.js';
import { renderLearnCard, renderSkillReportScreen } from './ui/skill_report.js';

const CHANNEL_META = {
  sms: { icon: '💬', label: 'SMS' },
  whatsapp: { icon: '📱', label: 'Chat' },
  email: { icon: '✉️', label: 'Email' },
};

const scorer = new OnDeviceScorer();

const state = {
  screen: 'play', // 'play' | 'level_end' | 'skill_report'
  levelIndex: 0,
  score: 0,
  streak: 0,
  bestStreak: 0,
  timerEnabled: true,
  secondsLeft: LEVELS[0].secondsPerMessage,
  timerExpired: false,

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

function loadNextMessage() {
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
  startTimer();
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
  loadNextMessage();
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
    const isFinalLevel = state.levelIndex === LEVELS.length - 1;
    state.screen = isFinalLevel ? 'skill_report' : 'level_end';
    render();
    return;
  }
  state.messageIndex += 1;
  loadNextMessage();
  render();
}

async function runCoPilotScan() {
  if (state.scanning || state.scansLeft <= 0 || state.feedback || !state.currentMessage) return;
  if (state.modelStatus === 'error') return;

  state.scanning = true;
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
    // If Local OpenVINO stopped mid-session, fall back gracefully to Browser WASM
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

  return `
    <div class="scan-result" aria-live="polite">
      <div class="scan-head">
        <span class="risk-badge ${riskClass}">${riskIcon} ${riskPct}% Scam Risk · ${escapeHtml(predLabel)}</span>
        <span class="latency-text">Batched ${out.batchSize} variants in ${out.latencyMs.toFixed(2)} ms</span>
      </div>
      <div>
        <strong style="font-size:0.8rem;color:var(--muted);">Word-occlusion drivers (1 batched ORT-Web call):</strong>
        <div class="word-pills">
          ${scamPills || '<span class="word-pill">No strong scam tokens</span>'}
          ${safePills}
        </div>
      </div>
      <p class="scan-note">Co-pilot scores text on-device only. Verify links, OTP requests, and urgency yourself.</p>
    </div>
  `;
}

function renderTopbar() {
  const lat = state.latencyStats;
  const latPill =
    lat.count > 0
      ? ` · p50 ${lat.p50Ms.toFixed(2)}ms / p95 ${lat.p95Ms.toFixed(2)}ms`
      : '';

  let aiPill = `<span class="pill">⏳ Loading On-Device AI...</span>`;
  if (state.modelStatus === 'ready') {
    const engLabel = scorer.engine === 'openvino' ? 'Local OpenVINO' : 'ORT-Web WASM';
    aiPill = `<span class="pill pill-ready">⚡ ${engLabel} Ready${latPill}</span>`;
  } else if (state.modelStatus === 'error') {
    aiPill = `<span class="pill pill-error">⚠ AI Unavailable (Manual Mode)</span>`;
  }

  return `
    <header class="topbar">
      <div class="brand">
        <span class="logo" aria-hidden="true">SD</span>
        <div>
          <h1>Phishing Ground — Suraksha Desk</h1>
          <p>Train your instincts against scams · Powered by On-Device AI</p>
        </div>
      </div>
      <div class="header-pills">
        <span class="pill pill-privacy">🔒 On-Device Only · Never Sent to Server</span>
        ${aiPill}
        <button type="button" id="toggle-uth-btn" class="btn-chip ${state.showUnderHood ? 'active' : ''}" aria-expanded="${state.showUnderHood ? 'true' : 'false'}">
          ⚙️ Under the Hood
        </button>
      </div>
    </header>
  `;
}

function renderSidebar() {
  const level = LEVELS[state.levelIndex];
  const pct = Math.max(0, Math.round((state.savings / level.startingSavings) * 100));
  const levelButtons = LEVELS.map(
    (lv, i) => `
      <button type="button" class="btn-chip ${i === state.levelIndex ? 'active' : ''}" data-level="${i}">
        L${lv.id}: ${escapeHtml(lv.personaName.split(' ')[0])}
      </button>
    `,
  ).join('');

  return `
    <aside class="panel" aria-label="Citizen status and controls">
      <div class="persona-header">
        <div>
          <span class="level-tag">Level ${level.id} of ${LEVELS.length} · ${escapeHtml(level.title)}</span>
          <h2 class="persona-name">${escapeHtml(level.personaName)}</h2>
          <p class="persona-role">${escapeHtml(level.personaRole)}</p>
        </div>
      </div>
      <p class="persona-bio">${escapeHtml(level.personaBio)}</p>

      <div class="meter-label">
        <span>Citizen Savings</span>
        <span>${formatRupees(state.savings)} / ${formatRupees(level.startingSavings)}</span>
      </div>
      <div class="meter-track" role="progressbar" aria-valuemin="0" aria-valuemax="${level.startingSavings}" aria-valuenow="${state.savings}" aria-label="Citizen savings">
        <div class="meter-fill ${pct <= 35 ? 'low' : ''}" style="width: ${pct}%"></div>
      </div>

      <div class="stat-row">
        <div class="stat-box">
          <span class="val">${state.score}</span>
          <span class="lbl">Score</span>
        </div>
        <div class="stat-box">
          <span class="val">${state.streak} 🔥</span>
          <span class="lbl">Streak</span>
        </div>
        <div class="stat-box">
          <span class="val">${Math.min(state.messageIndex + 1, level.roundSize)}/${level.roundSize}</span>
          <span class="lbl">Messages</span>
        </div>
      </div>

      <div class="mutation-box" aria-label="Scammer AI adaptive mutation intensity">
        <div class="meter-label" style="margin-bottom:0.25rem;">
          <span>Scammer AI Mutation</span>
          <span>m = ${state.mutationIntensity.toFixed(2)}</span>
        </div>
        <div class="meter-track" aria-hidden="true">
          <div class="meter-fill ${state.mutationIntensity >= 0.5 ? 'low' : ''}" style="width:${Math.round(state.mutationIntensity * 100)}%"></div>
        </div>
        <span style="display:block;font-size:0.74rem;color:var(--muted);margin-top:0.35rem;">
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
          <span style="display:block;color:var(--muted);margin-bottom:0.35rem;">AI Engine:</span>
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
          <span style="display:block;color:var(--muted);margin-bottom:0.35rem;">Switch Level (1–${LEVELS.length}):</span>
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
    : `🔍 Scan with AI Co-pilot (${state.scansLeft} left)`;

  const latText =
    state.latencyStats.count > 0
      ? `Last (${scorer.engine === 'openvino' ? 'OV' : 'WASM'}): ${state.latencyStats.lastMs.toFixed(2)} ms · p50: ${state.latencyStats.p50Ms.toFixed(2)} ms`
      : scorer.engine === 'openvino'
        ? 'Local OpenVINO ready'
        : 'Local WASM ready';

  let feedbackHtml = '';
  if (state.feedback) {
    const fb = state.feedback;
    const isLast = state.savings <= 0 || state.messageIndex + 1 >= level.roundSize;
    const truthFlags = msg.flags.length ? msg.flags.join(', ') : 'None (Legitimate)';
    const icon = fb.verdictCorrect ? '✅' : '❌';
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
          ${isLast ? 'Finish Level →' : 'Next Message →'} <span class="key-hint">Enter</span>
        </button>
      </div>
    `;
  }

  return `
    <section class="panel" aria-label="Citizen inbox">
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
        <strong>Incoming Message ${state.messageIndex + 1} of ${level.roundSize}</strong>
        ${timerHtml}
      </div>

      <article class="phone-card">
        <div class="msg-meta">
          <span class="channel-badge">${ch.icon} ${ch.label}</span>
          <span class="sender-id">From: ${escapeHtml(msg.sender)}</span>
        </div>
        <p class="msg-body">${renderHighlightedBody(state.currentDisplayText, state.scanOutput)}</p>

        <div class="copilot-bar">
          <button type="button" id="scan-btn" class="btn-scan" ${scanDisabled ? 'disabled' : ''}>
            ${scanLabel} <span class="key-hint">A</span>
          </button>
          <span class="latency-text">${latText}</span>
        </div>
        ${renderScanPanel()}
      </article>

      <div class="flags-section">
        <p class="flags-title">Tag up to 2 red flags before answering (optional, keys 1–6):</p>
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
    <section class="panel summary-card" aria-label="Level summary">
      <span class="level-tag">Level ${level.id} Complete</span>
      <h2>${survived ? `🛡️ ${escapeHtml(level.personaName)} Protected!` : `💸 ${escapeHtml(level.personaName)}'s Savings Hit ₹0`}</h2>
      <p style="color:var(--muted);">
        ${
          survived
            ? `You defended ${escapeHtml(level.personaName)} with ${formatRupees(state.savings)} remaining.`
            : 'Too many scams slipped through. Replay this desk or inspect what went wrong.'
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
            ? `<button type="button" id="next-level-btn" class="btn-primary">Continue to Level ${level.id + 1} →</button>`
            : `<button type="button" id="view-report-btn" class="btn-primary">View Skill Report →</button>`
        }
        <button type="button" id="replay-level-btn" class="btn-chip" style="padding:0.65rem 1rem;font-size:0.9rem;">
          Replay Level ${level.id}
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
      const idx = Number(btn.getAttribute('data-level'));
      startLevel(idx);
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
      const warm = await scorer.scoreMessage(state.currentDisplayText);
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

  const uthHtml =
    state.showUnderHood && state.screen !== 'skill_report'
      ? renderUnderTheHoodPanel({
          scorer,
          benchmarks: state.benchmarks,
          benchmarksError: state.benchmarksError,
        })
      : '';
  root.innerHTML = `
    <a class="skip-link" href="#main-desk">Skip to Suraksha Desk</a>
    ${renderTopbar()}
    ${uthHtml}
    <main id="main-desk" class="desk-grid">
      ${renderSidebar()}
      <div>${mainBody}</div>
    </main>
  `;
  bindEvents();
}

window.addEventListener('keydown', (e) => {
  if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;

  if (e.key === 'Escape' && state.showUnderHood) {
    e.preventDefault();
    state.showUnderHood = false;
    render();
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
  startLevel(0);

  loadBenchmarksJson()
    .then((b) => {
      state.benchmarks = b;
      render();
    })
    .catch((err) => {
      state.benchmarksError = err instanceof Error ? err.message : String(err);
      render();
    });

  scorer.probeLocalOpenVino().then(() => {
    render();
  });

  try {
    await scorer.init();
    state.modelStatus = 'ready';
    const warm = await scorer.scoreMessage(state.currentMessage.text);
    state.latencyStats = warm.stats;
  } catch (err) {
    state.modelStatus = 'error';
    state.modelError = err instanceof Error ? err.message : String(err);
  }
  render();
}

boot();
