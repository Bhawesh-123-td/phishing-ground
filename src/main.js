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
  playLampClick,
  playLevelClear,
  playPing,
  playScan,
  playWrong,
  setMuted,
} from './game/sfx.js';
import { OnDeviceScorer } from './ai/scorer.js';
import { loadBenchmarksJson, renderUnderTheHoodPanel } from './ui/under_the_hood.js';
import { renderLearnCard, renderSkillReportScreen } from './ui/skill_report.js';
import { renderHappyCitizenSvg } from './ui/desk_art.js';
import {
  CINEMATIC_SHOT_COUNT,
  renderCinematicHtml,
  resolveAssetUrl,
  startCinematicLoop,
  stopCinematicLoop,
} from './ui/cinematic.js';

const CHANNEL_META = {
  sms: { icon: '💬', label: 'SMS' },
  whatsapp: { icon: '📱', label: 'Chat' },
  email: { icon: '✉️', label: 'Email' },
};

const PERSONA_AVATARS = ['👵🏽', '🧑🏽‍🎓', '👨🏽‍💼', '🛵', '👩🏽‍🏫'];

const HAPPY_QUOTES = [
  'Thank you! You saved my hard-earned money!',
  'Phew! I almost fell for that trap—you are a lifesaver!',
  'Good thing I checked with the Suraksha Desk first!',
  'You spotted that instantly! My account is completely safe.',
];

const scorer = new OnDeviceScorer();

const state = {
  screen: 'black', // 'black' | 'menu' | 'intro' | 'play' | 'level_end' | 'skill_report'
  introStep: 0,
  showSettings: false,
  paused: false,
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
    if (
      state.feedback ||
      state.screen !== 'play' ||
      !state.timerEnabled ||
      state.showSettings ||
      state.paused
    ) {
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
  const level = LEVELS[state.levelIndex];
  if (fill) {
    const pct = Math.max(0, Math.round((state.secondsLeft / level.secondsPerMessage) * 100));
    fill.style.width = `${pct}%`;
    fill.classList.toggle('urgent', state.secondsLeft <= 6);
  }
  if (label) {
    label.textContent = state.timerExpired ? '0s' : `${state.secondsLeft}s`;
  }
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

function enterMainMenu() {
  stopCinematicLoop();
  stopTimer();
  state.paused = false;
  state.showSettings = false;
  state.screen = 'menu';
  playLampClick();
  render();
}

function startIntro() {
  stopTimer();
  stopCinematicLoop();
  state.paused = false;
  state.showSettings = false;
  state.screen = 'intro';
  state.introStep = 0;
  render();
  startCinematicLoop(0, advanceIntro);
}

function advanceIntro() {
  if (state.screen !== 'intro') return;
  if (state.introStep + 1 < CINEMATIC_SHOT_COUNT) {
    state.introStep += 1;
    render();
    startCinematicLoop(state.introStep, advanceIntro);
  } else {
    stopCinematicLoop();
    startLevel(0);
  }
}

function startLevel(idx) {
  stopCinematicLoop();
  stopTimer();
  state.showSettings = false;
  state.paused = false;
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

function resetShiftAndStart() {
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
}

function toggleFlag(flag) {
  if (state.feedback || state.paused) return;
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
  if (state.feedback || state.paused || !state.currentMessage) return;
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
  if (state.scanning || state.scansLeft <= 0 || state.feedback || state.paused || !state.currentMessage) {
    return;
  }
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

function renderBlackScreen() {
  return `
    <div class="black-screen" id="black-entry" role="button" tabindex="0" aria-label="Click to start Phishing Ground">
      <div style="text-align:center;">
        <button type="button" id="black-start-btn" class="black-cta">CLICK TO START</button>
        <p class="black-sub">Phishing Ground · Suraksha Desk</p>
      </div>
    </div>
  `;
}

function renderDeskMainMenu() {
  const deskUrl = resolveAssetUrl('assets/desk-workspace.jpg');
  const privacyLabel =
    scorer.engine === 'openvino'
      ? '🔒 ON-DEVICE AI · LOCAL INTEL OPENVINO CPU'
      : '🔒 ON-DEVICE AI · LOCAL BROWSER WASM';

  return `
    <main class="desk-menu-stage" id="desk-menu" aria-label="Suraksha Desk main menu">
      <div class="desk-bg-layer" id="desk-parallax" style="background-image:url('${deskUrl}')"></div>
      <div class="desk-atmosphere" aria-hidden="true"></div>

      <div class="desk-menu-layer">
        <div class="desk-title-plaque">
          <h1>Phishing Ground</h1>
          <p>Suraksha Desk</p>
        </div>

        <button type="button" id="menu-settings-btn" class="desk-hotspot hotspot-settings" aria-label="Open settings and hardware benchmarks">
          ⚙ Settings
        </button>

        <button type="button" id="menu-start-btn" class="desk-hotspot hotspot-start" aria-label="Start game">
          ▶ Start Game
        </button>

        <button
          type="button"
          id="menu-sound-btn"
          class="desk-hotspot hotspot-sound"
          aria-pressed="${state.soundMuted ? 'false' : 'true'}"
          aria-label="Toggle sound"
        >
          ${state.soundMuted ? '🔇 Sound: Off' : '🔊 Sound: On'}
        </button>

        <div class="desk-privacy-tag">${privacyLabel}</div>
      </div>
    </main>
  `;
}

function renderDeskHud() {
  const level = LEVELS[state.levelIndex];
  const pct = Math.max(0, Math.round((state.savings / level.startingSavings) * 100));
  const mult = streakMultiplier(state.streak);
  const avatar = PERSONA_AVATARS[state.levelIndex] || '🛡️';
  const pips = Array.from({ length: level.roundSize }, (_, i) => {
    const past = state.roundHistory[i];
    if (past) {
      return `<span class="pip ${past.result.verdictCorrect ? 'ok' : 'bad'}" title="Task ${i + 1}"></span>`;
    }
    if (i === state.messageIndex && state.screen === 'play') {
      return `<span class="pip current" title="Current Task ${i + 1}"></span>`;
    }
    return `<span class="pip" title="Task ${i + 1}"></span>`;
  }).join('');

  return `
    <header class="desk-hud" aria-label="Workspace HUD">
      <div class="hud-group">
        <span class="hud-badge">
          <span aria-hidden="true">${avatar}</span>
          <span>Case 0${level.id}: ${escapeHtml(level.personaName)}</span>
        </span>
        <span class="hud-badge ${state.lastHitShake ? 'shake' : ''}">
          <span>${formatRupees(state.savings)}</span>
          <span class="hud-savings-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${level.startingSavings}" aria-valuenow="${state.savings}" aria-label="Citizen savings">
            <span class="hud-savings-fill ${pct <= 35 ? 'low' : ''}" style="width:${pct}%"></span>
          </span>
        </span>
        <span class="hud-badge">Score: ${state.score.toLocaleString()}</span>
        <span class="hud-badge" style="color:${state.streak >= 2 ? 'var(--warn)' : 'var(--text)'}">
          ${state.streak} 🔥 (${mult.toFixed(2)}x)
        </span>
      </div>

      <div class="hud-group">
        <div class="hud-pips" aria-label="Round progress">${pips}</div>
        <div class="hud-actions">
          <button type="button" id="pause-btn" class="btn-chip" title="Pause (P)">⏸</button>
          <button type="button" id="hud-sound-btn" class="btn-chip" title="Toggle sound">
            ${state.soundMuted ? '🔇' : '🔊'}
          </button>
          <button type="button" id="open-settings-btn" class="btn-chip" title="Settings & Under the Hood">
            ⚙ Settings
          </button>
        </div>
      </div>
    </header>
  `;
}

function renderScanPanel() {
  if (!state.scanOutput) {
    const latText =
      state.latencyStats.count > 0
        ? `Ready (${scorer.engine === 'openvino' ? 'OpenVINO' : 'WASM'} p50: ${state.latencyStats.p50Ms.toFixed(2)} ms)`
        : scorer.engine === 'openvino'
          ? 'Local Intel OpenVINO CPU ready'
          : 'Local Browser WASM ready';
    return `<p class="latency-text" style="margin:0.55rem 0 0;text-align:center;">${latText}</p>`;
  }

  const out = state.scanOutput;
  const riskPct = Math.round(out.scamRisk * 100);
  const riskClass = riskPct >= 65 ? 'risk-high' : riskPct >= 40 ? 'risk-mid' : 'risk-low';
  const riskIcon = riskPct >= 65 ? '🚨' : riskPct >= 40 ? '⚠️' : '🛡️';
  const predLabel = FAMILY_LABELS[out.predictedClass] || out.predictedClass;
  const engineTag = out.engineUsed === 'openvino' ? 'Local OpenVINO CPU' : 'Browser WASM';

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
        <span class="risk-badge ${riskClass}">${riskIcon} ${riskPct}% Risk · ${escapeHtml(predLabel)}</span>
        <span class="latency-text">${out.latencyMs.toFixed(2)} ms · ${engineTag}</span>
      </div>
      <div class="word-pills">
        ${scamPills || '<span class="word-pill">No strong scam tokens</span>'}
        ${safePills}
      </div>
      <p style="margin:0.45rem 0 0;font-size:0.73rem;color:var(--muted);">
        Batched ${out.batchSize} word-occlusion variants on-device. High mutation can fool AI—verify yourself.
      </p>
    </div>
  `;
}

function renderGameplayInWorkspace() {
  const level = LEVELS[state.levelIndex];
  const msg = state.currentMessage;
  if (!msg) return '';
  const ch = CHANNEL_META[msg.channel] || CHANNEL_META.sms;
  const locked = Boolean(state.feedback);
  const charUrl = resolveAssetUrl('assets/character-analyst.jpg');

  let moodClass = '';
  let moodText = 'FOCUSED';
  if (state.scanning) {
    moodClass = 'mood-scanning';
    moodText = 'SCANNING';
  } else if (state.feedback) {
    moodClass = state.feedback.verdictCorrect ? 'mood-happy' : 'mood-alert';
    moodText = state.feedback.verdictCorrect ? 'SECURED!' : 'BREACH!';
  }

  const timerTrack = state.timerEnabled
    ? `<div class="terminal-timer-track" aria-hidden="true">
        <div id="timer-fill" class="terminal-timer-fill ${state.secondsLeft <= 6 ? 'urgent' : ''}" style="width:${Math.round((state.secondsLeft / level.secondsPerMessage) * 100)}%"></div>
      </div>`
    : '';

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

    const happyQuote = HAPPY_QUOTES[state.messageIndex % HAPPY_QUOTES.length];
    const happyBlock = fb.verdictCorrect
      ? renderHappyCitizenSvg(level.personaName, happyQuote, false)
      : '';

    feedbackHtml = `
      <div class="feedback-card ${fb.outcome}" role="status" aria-live="polite">
        ${happyBlock}
        <div class="feedback-head">
          <h3>${icon} ${escapeHtml(fb.headline)}</h3>
          <strong>${fb.pointsDelta >= 0 ? `+${fb.pointsDelta}` : fb.pointsDelta} pts</strong>
        </div>
        <p>${escapeHtml(fb.subtext)}</p>
        <p>
          <strong>Type:</strong> ${escapeHtml(FAMILY_LABELS[msg.family] || msg.family)} ·
          <strong>Flags:</strong> ${escapeHtml(truthFlags)}
        </p>
        <p style="color:var(--muted);">${escapeHtml(msg.reason)}</p>
        <button type="button" id="next-msg-btn" class="btn-primary">
          ${isLast ? 'Complete Case →' : 'Next Message →'} <span class="key-hint">Enter</span>
        </button>
      </div>
    `;
  }

  return `
    <div class="desk-play-grid">
      <section class="glass-panel msg-terminal ${state.scanning ? 'scanning' : ''} ${state.animateNewMsg ? 'animate-in' : ''}" aria-label="Incoming message on desk">
        ${timerTrack}
        ${
          state.modelStatus === 'error'
            ? `<div class="alert-banner" role="alert">
                <div class="uth-row-between">
                  <span><strong>AI Co-pilot unavailable:</strong> ${escapeHtml(state.modelError || 'Local model failed to load.')} Manual play still works.</span>
                  <button type="button" id="retry-ai-btn" class="btn-chip">↻ Retry</button>
                </div>
              </div>`
            : ''
        }

        <div class="msg-head-row">
          <div style="display:flex;align-items:center;gap:0.5rem;">
            <span class="channel-badge">${ch.icon} ${ch.label}</span>
            <span class="sender-id">${escapeHtml(msg.sender)}</span>
          </div>
          <span class="latency-text">
            Alert ${state.messageIndex + 1}/${level.roundSize}${state.timerEnabled ? ` · <span id="timer-label">${state.timerExpired ? '0s' : `${state.secondsLeft}s`}</span>` : ''}
          </span>
        </div>

        ${stampHtml}

        <div class="msg-bubble">
          <p class="msg-body">${renderHighlightedBody(state.currentDisplayText, state.scanOutput)}</p>
        </div>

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

      <aside class="analyst-rail" aria-label="Analyst comms and AI Co-pilot">
        <div class="glass-panel char-comms-card ${moodClass}">
          <div class="char-portrait-wrap">
            <img src="${charUrl}" alt="Suraksha Desk analyst" class="char-portrait-img" />
            <span class="char-status-chip">${moodText}</span>
          </div>
          <div style="flex:1;min-width:0;">
            <span class="level-tag">Suraksha Analyst</span>
            <h2 class="persona-name">Protecting ${escapeHtml(level.personaName)}</h2>
            <p class="persona-role">${escapeHtml(level.personaRole)}</p>
            <div style="margin-top:0.5rem;">
              <div class="meter-label">
                <span>Scammer Adaptation</span>
                <span>m = ${state.mutationIntensity.toFixed(2)}</span>
              </div>
              <div class="meter-track" aria-hidden="true">
                <div class="meter-fill ${state.mutationIntensity >= 0.5 ? 'low' : ''}" style="width:${Math.round(state.mutationIntensity * 100)}%"></div>
              </div>
            </div>
          </div>
        </div>

        <div class="glass-panel">
          <button type="button" id="scan-btn" class="btn-scan" ${scanDisabled ? 'disabled' : ''}>
            ${scanLabel} <span class="key-hint">A</span>
          </button>
          ${renderScanPanel()}
        </div>
      </aside>
    </div>
  `;
}

function renderLevelEndOverlay() {
  const level = LEVELS[state.levelIndex];
  const total = state.roundHistory.length;
  const correct = state.roundHistory.filter((r) => r.result.verdictCorrect).length;
  const missedScams = state.roundHistory.filter((r) => r.result.outcome === 'missed_scam').length;
  const falseAlarms = state.roundHistory.filter((r) => r.result.outcome === 'false_alarm').length;
  const accPct = total > 0 ? Math.round((correct / total) * 100) : 0;
  const survived = state.savings > 0;
  const hasNext = state.levelIndex + 1 < LEVELS.length;

  const celebrationHtml = survived
    ? renderHappyCitizenSvg(
        level.personaName,
        `Thank you! My ${formatRupees(state.savings)} savings are completely safe!`,
        true,
      )
    : '';

  return `
    <section class="glass-panel summary-overlay" aria-label="Case results">
      <span class="level-tag">Case 0${level.id} Complete</span>
      <h2 style="margin:0.2rem 0 0.4rem;">${survived ? `🎉 ${escapeHtml(level.personaName)} Protected!` : `💸 ${escapeHtml(level.personaName)}'s Savings Hit ₹0`}</h2>
      ${celebrationHtml}

      <div class="summary-grid">
        <div class="stat-box">
          <span class="val">${accPct}%</span>
          <span class="lbl">Accuracy (${correct}/${total})</span>
        </div>
        <div class="stat-box">
          <span class="val">${state.score}</span>
          <span class="lbl">Shift Score</span>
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
            : `<button type="button" id="view-report-btn" class="btn-primary">View Final Skill Report →</button>`
        }
        <button type="button" id="replay-level-btn" class="btn-chip" style="padding:0.65rem 1rem;font-size:0.88rem;">
          Replay Case 0${level.id}
        </button>
        ${
          hasNext
            ? `<button type="button" id="view-report-btn" class="btn-chip" style="padding:0.65rem 1rem;font-size:0.88rem;">Skill Report</button>`
            : ''
        }
      </div>
    </section>
  `;
}

function renderSkillReportOverlay() {
  return `
    <div class="summary-overlay">
      ${renderSkillReportScreen({
        allHistory: state.allHistory,
        score: state.score,
        bestStreak: state.bestStreak,
        mutationIntensity: state.peakMutation,
        scorer,
        benchmarks: state.benchmarks,
        benchmarksError: state.benchmarksError,
      })}
      <div style="margin-top:0.75rem;text-align:center;">
        <button type="button" id="back-to-menu-btn" class="btn-chip" style="padding:0.65rem 1.1rem;">
          ← Return to Desk Menu
        </button>
      </div>
    </div>
  `;
}

function renderSettingsModal() {
  if (!state.showSettings) return '';
  const levelButtons = LEVELS.map(
    (lv, i) => `
      <button type="button" class="btn-chip ${i === state.levelIndex && state.screen === 'play' ? 'active' : ''}" data-level="${i}">
        Case 0${lv.id}: ${escapeHtml(lv.personaName.split(' ')[0])}
      </button>
    `,
  ).join('');

  const uthHtml = renderUnderTheHoodPanel({
    scorer,
    benchmarks: state.benchmarks,
    benchmarksError: state.benchmarksError,
    onCloseButton: false,
  });

  return `
    <div class="modal-backdrop" id="settings-backdrop" role="dialog" aria-modal="true" aria-label="Game settings and under the hood">
      <div class="settings-modal">
        <div class="uth-row-between">
          <div>
            <span class="level-tag">Suraksha Desk Console</span>
            <h2 style="margin:0.15rem 0 0;font-size:1.2rem;">⚙ Settings & Under the Hood</h2>
          </div>
          <button type="button" id="close-settings-btn" class="btn-chip">✕ Close (Esc)</button>
        </div>

        <div class="settings-grid">
          <div class="settings-card">
            <h4>Gameplay Options</h4>
            <label class="toggle-label" style="margin-bottom:0.55rem;">
              <span>🔊 Sound Effects</span>
              <input type="checkbox" id="sfx-toggle" ${!state.soundMuted ? 'checked' : ''} />
            </label>
            <label class="toggle-label">
              <span>⏱ Per-Message Timer</span>
              <input type="checkbox" id="timer-toggle" ${state.timerEnabled ? 'checked' : ''} />
            </label>
          </div>

          <div class="settings-card">
            <h4>Jump to Citizen Case</h4>
            <div class="level-tabs">${levelButtons}</div>
            <div style="display:flex;gap:0.45rem;flex-wrap:wrap;margin-top:0.65rem;">
              ${
                state.allHistory.length > 0
                  ? `<button type="button" id="settings-report-btn" class="btn-chip">🏅 Skill Report</button>`
                  : ''
              }
              <button type="button" id="settings-menu-btn" class="btn-chip">🖥 Desk Menu</button>
            </div>
          </div>
        </div>

        ${uthHtml}
      </div>
    </div>
  `;
}

function renderPauseModal() {
  if (!state.paused || state.screen !== 'play' || state.showSettings) return '';
  return `
    <div class="modal-backdrop" id="pause-backdrop" role="dialog" aria-modal="true" aria-label="Game paused">
      <div class="pause-modal">
        <span class="level-tag">Suraksha Desk</span>
        <h2 style="margin:0.25rem 0 0.5rem;">⏸ Shift Paused</h2>
        <p style="color:var(--muted);font-size:0.9rem;margin:0 0 1rem;">
          Timer paused while you inspect the workspace.
        </p>
        <div style="display:flex;flex-direction:column;gap:0.55rem;">
          <button type="button" id="resume-btn" class="btn-primary" style="justify-content:center;margin-top:0;">▶ Resume Shift</button>
          <button type="button" id="pause-restart-btn" class="btn-chip" style="padding:0.65rem;">↻ Restart Case 0${LEVELS[state.levelIndex].id}</button>
          <button type="button" id="pause-menu-btn" class="btn-chip" style="padding:0.65rem;">🖥 Return to Desk Menu</button>
        </div>
      </div>
    </div>
  `;
}

function bindMenuParallax() {
  const menu = document.getElementById('desk-menu');
  const layer = document.getElementById('desk-parallax');
  if (!menu || !layer) return;
  menu.addEventListener('pointermove', (e) => {
    const px = (e.clientX / window.innerWidth - 0.5) * 2;
    const py = (e.clientY / window.innerHeight - 0.5) * 2;
    layer.style.setProperty('--px', px.toFixed(3));
    layer.style.setProperty('--py', py.toFixed(3));
  });
}

function bindEvents() {
  // Black screen
  document.getElementById('black-entry')?.addEventListener('click', enterMainMenu);

  // Desk Main Menu
  bindMenuParallax();
  document.getElementById('menu-start-btn')?.addEventListener('click', startIntro);
  document.getElementById('menu-settings-btn')?.addEventListener('click', () => {
    state.showSettings = true;
    render();
  });
  document.getElementById('menu-sound-btn')?.addEventListener('click', () => {
    state.soundMuted = !state.soundMuted;
    setMuted(state.soundMuted);
    if (!state.soundMuted) playPing();
    render();
  });

  // Cinematic Intro
  document.getElementById('cine-next-btn')?.addEventListener('click', advanceIntro);
  document.getElementById('cine-skip-btn')?.addEventListener('click', () => {
    stopCinematicLoop();
    startLevel(0);
  });

  // Workspace HUD & Pause
  document.getElementById('pause-btn')?.addEventListener('click', () => {
    state.paused = !state.paused;
    render();
  });
  document.getElementById('hud-sound-btn')?.addEventListener('click', () => {
    state.soundMuted = !state.soundMuted;
    setMuted(state.soundMuted);
    render();
  });
  document.getElementById('open-settings-btn')?.addEventListener('click', () => {
    state.showSettings = true;
    render();
  });

  // Pause Modal
  document.getElementById('resume-btn')?.addEventListener('click', () => {
    state.paused = false;
    render();
  });
  document.getElementById('pause-restart-btn')?.addEventListener('click', () => {
    startLevel(state.levelIndex);
  });
  document.getElementById('pause-menu-btn')?.addEventListener('click', enterMainMenu);

  // Settings Modal
  document.getElementById('close-settings-btn')?.addEventListener('click', () => {
    state.showSettings = false;
    render();
  });
  document.getElementById('settings-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'settings-backdrop') {
      state.showSettings = false;
      render();
    }
  });
  document.getElementById('sfx-toggle')?.addEventListener('change', (e) => {
    state.soundMuted = !e.target.checked;
    setMuted(state.soundMuted);
    render();
  });
  document.getElementById('timer-toggle')?.addEventListener('change', (e) => {
    state.timerEnabled = e.target.checked;
    if (state.timerEnabled && state.screen === 'play') {
      startTimer();
    } else {
      stopTimer();
    }
    render();
  });
  document.getElementById('settings-report-btn')?.addEventListener('click', () => {
    stopTimer();
    state.showSettings = false;
    state.screen = 'skill_report';
    render();
  });
  document.getElementById('settings-menu-btn')?.addEventListener('click', enterMainMenu);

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

  document.querySelectorAll('[data-level]').forEach((btn) => {
    btn.addEventListener('click', () => {
      startLevel(Number(btn.getAttribute('data-level')));
    });
  });

  // Gameplay controls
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
  document.getElementById('replay-all-btn')?.addEventListener('click', resetShiftAndStart);
  document.getElementById('back-to-menu-btn')?.addEventListener('click', enterMainMenu);
}

function render() {
  const root = document.getElementById('app');
  const settingsHtml = renderSettingsModal();
  const pauseHtml = renderPauseModal();

  if (state.screen === 'black') {
    root.innerHTML = renderBlackScreen();
    bindEvents();
    return;
  }

  if (state.screen === 'menu') {
    root.innerHTML = `
      <a class="skip-link" href="#desk-menu">Skip to Menu</a>
      ${renderDeskMainMenu()}
      ${settingsHtml}
    `;
    bindEvents();
    return;
  }

  if (state.screen === 'intro') {
    root.innerHTML = renderCinematicHtml(state.introStep);
    bindEvents();
    return;
  }

  // Gameplay, Level End, and Skill Report all keep the exact table workspace image as the persistent environment
  const tableUrl = resolveAssetUrl('assets/desk-workspace.jpg');
  let stageBody = '';
  if (state.screen === 'play') {
    stageBody = renderGameplayInWorkspace();
  } else if (state.screen === 'level_end') {
    stageBody = renderLevelEndOverlay();
  } else {
    stageBody = renderSkillReportOverlay();
  }

  root.innerHTML = `
    <div class="workspace-stage">
      <div class="workspace-bg" style="background-image:url('${tableUrl}')" aria-hidden="true"></div>
      <div class="workspace-vignette" aria-hidden="true"></div>
      <div class="workspace-shell">
        <a class="skip-link" href="#main-desk">Skip to Workspace</a>
        ${renderDeskHud()}
        <main id="main-desk">${stageBody}</main>
      </div>
      ${pauseHtml}
      ${settingsHtml}
    </div>
  `;

  bindEvents();
  state.animateNewMsg = false;
  state.animateStamp = false;
  state.lastHitShake = false;
}

window.addEventListener('keydown', (e) => {
  if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;

  if (e.key === 'Escape') {
    if (state.showSettings) {
      e.preventDefault();
      state.showSettings = false;
      render();
      return;
    }
    if (state.paused) {
      e.preventDefault();
      state.paused = false;
      render();
      return;
    }
  }
  if (state.showSettings) return;

  if (state.screen === 'black' && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    enterMainMenu();
    return;
  }

  if (state.screen === 'menu' && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    startIntro();
    return;
  }

  if (state.screen === 'intro') {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      advanceIntro();
    } else if (e.key.toLowerCase() === 's') {
      e.preventDefault();
      stopCinematicLoop();
      startLevel(0);
    }
    return;
  }

  if (state.screen !== 'play') return;

  const k = e.key.toLowerCase();
  if (k === 'p') {
    e.preventDefault();
    state.paused = !state.paused;
    render();
    return;
  }
  if (state.paused) return;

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
      if (state.showSettings || state.screen === 'skill_report') render();
    })
    .catch((err) => {
      state.benchmarksError = err instanceof Error ? err.message : String(err);
      if (state.showSettings || state.screen === 'skill_report') render();
    });

  await scorer.probeLocalOpenVino();

  if (scorer.localServer.available) {
    state.modelStatus = 'ready';
    try {
      const warm = await scorer.scoreMessage(MESSAGE_BANK[0].text);
      state.latencyStats = warm.stats;
    } catch {
      state.latencyStats = scorer.getLatencyStats('openvino');
    }
    if (state.screen !== 'black') render();
    scorer.init().catch(() => {});
    return;
  }

  try {
    await scorer.init();
    state.modelStatus = 'ready';
    const warm = await scorer.scoreMessage(MESSAGE_BANK[0].text);
    state.latencyStats = warm.stats;
  } catch (err) {
    state.modelStatus = 'error';
    state.modelError = err instanceof Error ? err.message : String(err);
  }
  if (state.screen !== 'black') render();
}

boot();
