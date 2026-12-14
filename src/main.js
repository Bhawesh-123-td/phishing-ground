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
import {
  renderDeskAnalystSvg,
  renderHappyCitizenSvg,
  renderIntroSceneSvg,
  renderTitleDeskSvg,
} from './ui/desk_art.js';

const CHANNEL_META = {
  sms: { icon: '💬', label: 'SMS', css: 'ch-sms' },
  whatsapp: { icon: '📱', label: 'Chat', css: 'ch-whatsapp' },
  email: { icon: '✉️', label: 'Email', css: 'ch-email' },
};

const PERSONA_AVATARS = ['👵🏽', '🧑🏽‍🎓', '👨🏽‍💼', '🛵', '👩🏽‍🏫'];

const HAPPY_QUOTES = [
  'Thank you, Arjun! You saved my hard-earned money!',
  'Phew! I almost fell for that trap—you are a lifesaver!',
  'Good thing I checked with the Suraksha Desk first!',
  'You spotted that instantly! My account is completely safe.',
];

const INTRO_SCENES = [
  {
    title: 'Night Shift at the Suraksha Desk',
    caption:
      'Meet Arjun — a junior cyber-defense analyst working late at the Suraksha Desk to help everyday citizens stay safe.',
  },
  {
    title: 'Scam Wave Hits Citizens',
    caption:
      'Fake KYC alerts, UPI collect traps, and urgent impersonations are flooding people’s phones—mixed in with real bank updates.',
  },
  {
    title: 'On-Device AI Shield Ready',
    caption:
      'With an on-device AI scanner on his desk monitor and his own sharp instincts, Arjun picks up the first citizen’s case...',
  },
];

const scorer = new OnDeviceScorer();

const state = {
  screen: 'title', // 'title' | 'intro' | 'play' | 'level_end' | 'skill_report'
  introStep: 0,
  showSettings: false,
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
    if (state.feedback || state.screen !== 'play' || !state.timerEnabled || state.showSettings) {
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
  label.textContent = state.timerExpired ? '0s' : `${state.secondsLeft}s`;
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

function startIntro() {
  stopTimer();
  state.screen = 'intro';
  state.introStep = 0;
  playPing();
  render();
}

function advanceIntro() {
  if (state.introStep + 1 < INTRO_SCENES.length) {
    state.introStep += 1;
    playPing();
    render();
  } else {
    startLevel(0);
  }
}

function startLevel(idx) {
  stopTimer();
  state.showSettings = false;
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
        <span class="risk-badge ${riskClass}">${riskIcon} ${riskPct}% Scam Risk · ${escapeHtml(predLabel)}</span>
        <span class="latency-text">${out.latencyMs.toFixed(2)} ms · ${engineTag}</span>
      </div>
      <div class="word-pills">
        ${scamPills || '<span class="word-pill">No strong scam tokens</span>'}
        ${safePills}
      </div>
    </div>
  `;
}

function renderTopbar() {
  return `
    <header class="topbar">
      <div class="brand" id="brand-home" role="button" tabindex="0" title="Return to Title Screen">
        <span class="logo" aria-hidden="true">SD</span>
        <div>
          <h1>Phishing Ground</h1>
          <p>Suraksha Desk</p>
        </div>
      </div>
      <div class="header-pills">
        <button type="button" id="open-settings-btn" class="btn-chip ${state.showSettings ? 'active' : ''}" aria-expanded="${state.showSettings ? 'true' : 'false'}">
          ⚙ Settings
        </button>
      </div>
    </header>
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
            ${
              state.allHistory.length > 0
                ? `<button type="button" id="settings-report-btn" class="btn-chip" style="margin-top:0.65rem;">🏅 View Skill Report</button>`
                : ''
            }
          </div>
        </div>

        ${uthHtml}
      </div>
    </div>
  `;
}

function renderTitleScreen() {
  return `
    <section class="classic-start" aria-label="Phishing Ground title screen">
      ${renderTitleDeskSvg()}
      <h2 class="classic-title">Phishing Ground</h2>
      <p class="classic-subtitle">Suraksha Desk · Citizen Scam Defense</p>
      <button type="button" id="start-shift-btn" class="btn-start-game">
        ▶ CLICK TO START
      </button>
      <p class="classic-hint">Press Enter or click to begin · All options & Intel benchmarks live in ⚙ Settings</p>
    </section>
  `;
}

function renderIntroCutscene() {
  const scene = INTRO_SCENES[state.introStep];
  const isLast = state.introStep === INTRO_SCENES.length - 1;
  const dots = INTRO_SCENES.map(
    (_, i) => `<span class="cutscene-dot ${i <= state.introStep ? 'active' : ''}"></span>`,
  ).join('');

  return `
    <section class="cutscene-card" aria-label="Suraksha Desk backstory cutscene">
      <span class="level-tag">Story · Scene ${state.introStep + 1} of ${INTRO_SCENES.length}</span>
      <div style="margin-top:0.75rem;">${renderIntroSceneSvg(state.introStep)}</div>
      <div class="cutscene-dots" aria-hidden="true">${dots}</div>
      <h2 class="cutscene-title">${escapeHtml(scene.title)}</h2>
      <p class="cutscene-caption">${escapeHtml(scene.caption)}</p>
      <div class="cutscene-actions">
        <button type="button" id="intro-next-btn" class="btn-start-game" style="padding:0.75rem 1.4rem;font-size:0.98rem;">
          ${isLast ? '▶ Start Case 01' : 'Next →'}
        </button>
        <button type="button" id="intro-skip-btn" class="btn-chip" style="padding:0.7rem 1rem;">
          Skip ⏭
        </button>
      </div>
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
      return `<span class="pip ${past.result.verdictCorrect ? 'ok' : 'bad'}" title="Message ${i + 1}: ${past.result.verdictCorrect ? 'Solved' : 'Missed'}"></span>`;
    }
    if (i === state.messageIndex && state.screen === 'play') {
      return `<span class="pip current" title="Current Message ${i + 1}"></span>`;
    }
    return `<span class="pip" title="Upcoming Message ${i + 1}"></span>`;
  }).join('');

  return `
    <div class="hud-strip" aria-label="Game status HUD">
      <div class="hud-tile ${state.lastHitShake ? 'shake' : ''}">
        <span class="hud-k">${escapeHtml(level.personaName.split(' ')[0])}'s Savings</span>
        <span class="hud-v ${pct <= 35 ? 'savings-low' : ''}">${formatRupees(state.savings)}</span>
      </div>
      <div class="hud-tile">
        <span class="hud-k">Shift Score</span>
        <span class="hud-v">${state.score.toLocaleString()}</span>
      </div>
      <div class="hud-tile">
        <span class="hud-k">Streak</span>
        <span class="hud-v ${state.streak >= 2 ? 'streak-hot' : ''}">${state.streak} 🔥 (${mult.toFixed(2)}x)</span>
      </div>
    </div>
    <div class="pip-strip" aria-label="Case progress">${pips}</div>
  `;
}

function renderSidebar() {
  const level = LEVELS[state.levelIndex];
  const pct = Math.max(0, Math.round((state.savings / level.startingSavings) * 100));
  const avatar = PERSONA_AVATARS[state.levelIndex] || '🛡️';

  let mood = 'working';
  if (state.scanning) mood = 'scanning';
  else if (state.feedback) mood = state.feedback.verdictCorrect ? 'happy' : 'alert';

  return `
    <aside class="panel" aria-label="Arjun's Suraksha Desk and citizen dossier">
      ${renderDeskAnalystSvg(mood)}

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

      <div class="mutation-box" aria-label="Scammer AI threat level">
        <div class="meter-label" style="margin-bottom:0.25rem;">
          <span>Scammer Adaptation</span>
          <span>m = ${state.mutationIntensity.toFixed(2)}</span>
        </div>
        <div class="meter-track" aria-hidden="true">
          <div class="meter-fill ${state.mutationIntensity >= 0.5 ? 'low' : ''}" style="width:${Math.round(state.mutationIntensity * 100)}%"></div>
        </div>
      </div>
    </aside>
  `;
}

function renderPlayArea() {
  const level = LEVELS[state.levelIndex];
  const msg = state.currentMessage;
  if (!msg) return '';
  const ch = CHANNEL_META[msg.channel] || CHANNEL_META.sms;
  const locked = Boolean(state.feedback);

  const timerHtml = state.timerEnabled
    ? `
      <div class="timer-wrap">
        <div class="timer-bar" aria-hidden="true">
          <div id="timer-fill" class="timer-bar-fill ${state.secondsLeft <= 6 ? 'urgent' : ''}" style="width:${Math.round((state.secondsLeft / level.secondsPerMessage) * 100)}%"></div>
        </div>
        <span id="timer-label">${state.timerExpired ? '0s' : `${state.secondsLeft}s`}</span>
      </div>
    `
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
    : `🔍 AI Scan (${state.scansLeft} left)`;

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
          ${isLast ? 'Finish Case →' : 'Next Message →'} <span class="key-hint">Enter</span>
        </button>
      </div>
    `;
  }

  return `
    <section class="panel" aria-label="Citizen smartphone on Suraksha Desk">
      ${
        state.modelStatus === 'error'
          ? `<div class="alert-banner" role="alert">
              <div class="uth-row-between">
                <span><strong>AI Scanner unavailable:</strong> ${escapeHtml(state.modelError || 'Local model failed to load.')} Manual play still works.</span>
                <button type="button" id="retry-ai-btn" class="btn-chip">↻ Retry</button>
              </div>
            </div>`
          : ''
      }
      <div class="inbox-top">
        <strong>📥 Alert ${state.messageIndex + 1} of ${level.roundSize}</strong>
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
          </div>
          ${renderScanPanel()}
        </div>
      </article>

      <div class="flags-section">
        <p class="flags-title">Bonus — tag up to 2 red flags (keys 1–6):</p>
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

  const celebrationHtml = survived
    ? renderHappyCitizenSvg(
        level.personaName,
        `Thank you so much, Arjun! My ${formatRupees(state.savings)} savings are completely safe!`,
        true,
      )
    : '';

  return `
    <section class="panel summary-card" aria-label="Case summary">
      <span class="level-tag">Case 0${level.id} Complete</span>
      <h2>${survived ? `🎉 Case Solved — ${escapeHtml(level.personaName)} Protected!` : `💸 ${escapeHtml(level.personaName)}'s Savings Hit ₹0`}</h2>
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
        <button type="button" id="replay-level-btn" class="btn-chip" style="padding:0.65rem 1rem;font-size:0.9rem;">
          Replay Case 0${level.id}
        </button>
        ${
          hasNext
            ? `<button type="button" id="view-report-btn" class="btn-chip" style="padding:0.65rem 1rem;font-size:0.9rem;">Skill Report</button>`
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

  document.getElementById('open-settings-btn')?.addEventListener('click', () => {
    state.showSettings = !state.showSettings;
    render();
  });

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

  document.getElementById('start-shift-btn')?.addEventListener('click', startIntro);
  document.getElementById('intro-next-btn')?.addEventListener('click', advanceIntro);
  document.getElementById('intro-skip-btn')?.addEventListener('click', () => startLevel(0));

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
  const modalHtml = renderSettingsModal();

  if (state.screen === 'title') {
    root.innerHTML = `
      <a class="skip-link" href="#main-desk">Skip to Game</a>
      ${renderTopbar()}
      <main id="main-desk">${renderTitleScreen()}</main>
      ${modalHtml}
    `;
    bindEvents();
    return;
  }

  if (state.screen === 'intro') {
    root.innerHTML = `
      <a class="skip-link" href="#main-desk">Skip to Story</a>
      ${renderTopbar()}
      <main id="main-desk">${renderIntroCutscene()}</main>
      ${modalHtml}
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
    ${state.screen !== 'skill_report' ? renderHudStrip() : ''}
    <main id="main-desk" class="desk-grid">
      ${renderSidebar()}
      <div>${mainBody}</div>
    </main>
    ${modalHtml}
  `;
  bindEvents();
  state.animateNewMsg = false;
  state.animateStamp = false;
  state.lastHitShake = false;
}

window.addEventListener('keydown', (e) => {
  if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;

  if (e.key === 'Escape' && state.showSettings) {
    e.preventDefault();
    state.showSettings = false;
    render();
    return;
  }
  if (state.showSettings) return;

  if (state.screen === 'title' && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    startIntro();
    return;
  }

  if (state.screen === 'intro' && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    advanceIntro();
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
  render();
}

boot();
