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
  playKeyTap,
  playLampClick,
  playLevelClear,
  playPaper,
  playPhoneBuzz,
  playPing,
  playScan,
  playStamp,
  playWrong,
  setMuted,
  startAmbient,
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
  'Good thing I checked with the Cipher Desk first!',
  'You spotted that instantly! My account is completely safe.',
];

const scorer = new OnDeviceScorer();

const state = {
  screen: 'black', // 'black' | 'intro' | 'play' | 'level_end' | 'skill_report'
  introStep: 0,
  chosenStance: null, // 'instinct' | 'hybrid' | null
  casePhase: 'arriving', // 'arriving' | 'inspecting' | 'resolved'
  inspectorOpen: false,
  inspectedSender: false,
  inspectedLinks: false,
  showDossier: false,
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
  analystLine: 'Click the Laptop on the desk to open the incoming alert, or click the Lamp for Settings.',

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
  if (
    !state.timerEnabled ||
    state.feedback ||
    state.screen !== 'play' ||
    state.casePhase !== 'inspecting'
  ) {
    return;
  }

  timerHandle = window.setInterval(() => {
    if (
      state.feedback ||
      state.screen !== 'play' ||
      state.casePhase !== 'inspecting' ||
      !state.timerEnabled ||
      state.showSettings ||
      state.showDossier ||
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

/**
 * Pure local forensic analysis of the current message for Inspect Sender / Links.
 */
function analyzeMessageIndicators(msg, displayText) {
  const urls =
    displayText.match(/(?:https?:\/\/)?[a-z0-9.-]+\.example\.(?:invalid|test)(?:\/[^\s,;]*)?/gi) || [];
  const phones = displayText.match(/(?:\+91-90000-\d{5}|1800-000-\d{4}|555-\d{4})/g) || [];
  const asksSensitive = /\b(otp|pin|cvv|password|mpin|4-digit|6-digit|qr|collect)\b/i.test(displayText);
  const asksMoney = /\b(rs\.?|rupees|₹|fee|deposit|transfer|pay|wire|send)\b/i.test(displayText);
  const usesUrgency = /\b(urgent|immediately|today|midnight|minutes?|hours?|freeze|blocked|suspended|turant|abhi|jaldi)\b/i.test(
    displayText,
  );

  let senderVerdict = 'Service header';
  if (msg.channel === 'email') {
    senderVerdict = msg.sender.includes('-help.') || msg.sender.includes('notice.')
      ? 'External/unverified alert address — check domain carefully'
      : 'Service notification header — still verify content & links';
  } else if (msg.channel === 'whatsapp') {
    senderVerdict = msg.sender.startsWith('+91-')
      ? `Unsaved number (${msg.sender}) — verify caller independently`
      : 'Saved Contact label — watch out for "new number" / impersonation claims';
  } else {
    senderVerdict = msg.sender.startsWith('+91-')
      ? `Personal mobile sender (${msg.sender}) claiming institutional authority`
      : `Shortcode header (${msg.sender}) — check whether message asks for OTP or sketchy links`;
  }

  return {
    sender: msg.sender,
    channelLabel: (CHANNEL_META[msg.channel] || CHANNEL_META.sms).label,
    senderVerdict,
    urls,
    phones,
    asksSensitive,
    asksMoney,
    usesUrgency,
  };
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
  state.casePhase = 'arriving';
  state.inspectorOpen = false;
  state.inspectedSender = false;
  state.inspectedLinks = false;
  state.samplerInfo = picked.distribution;
  state.selectedFlags = [];
  state.scanOutput = null;
  state.scanning = false;
  state.feedback = null;
  state.lastHitShake = false;
  state.animateNewMsg = false;
  state.animateStamp = false;

  const isEmail = picked.message.channel === 'email';
  state.analystLine = `Alert ${state.messageIndex + 1}/${level.roundSize} arrived for ${level.personaName}. Click the Laptop on the desk to open options, or click the Lamp for Settings.`;

  stopTimer();
  if (playSound) {
    if (isEmail) playPing();
    else playPhoneBuzz();
  }
}

function openIncomingAlert() {
  if (state.screen !== 'play' || state.casePhase !== 'arriving' || !state.currentMessage) return;
  state.casePhase = 'inspecting';
  state.inspectorOpen = true;
  state.animateNewMsg = true;
  state.messageShownAt = performance.now();
  state.analystLine =
    state.chosenStance === 'instinct'
      ? 'Check the sender and links closely—or click the blue mouse if you want an AI Scan.'
      : 'Inspect the message options below, or click the glowing blue mouse for an on-device AI Scan.';
  playKeyTap();
  startTimer();
  render();
}

function handleLaptopClick() {
  if (state.screen !== 'play' || !state.currentMessage) return;
  if (state.casePhase === 'arriving') {
    openIncomingAlert();
    return;
  }
  state.inspectorOpen = !state.inspectorOpen;
  playKeyTap();
  render();
}

function beginFromBlackScreen() {
  stopCinematicLoop();
  stopTimer();
  playLampClick();
  startAmbient();
  state.paused = false;
  state.showSettings = false;
  state.showDossier = false;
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

function chooseIntroStance(stance) {
  state.chosenStance = stance;
  playKeyTap();
  advanceIntro();
}

function startLevel(idx) {
  stopCinematicLoop();
  stopTimer();
  state.showSettings = false;
  state.showDossier = false;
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
  if (state.feedback || state.paused || state.casePhase !== 'inspecting') return;
  playKeyTap();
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
  if (state.feedback || state.paused || state.casePhase !== 'inspecting' || !state.currentMessage) {
    return;
  }
  stopTimer();
  playStamp();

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
  state.casePhase = 'resolved';
  state.lastHitShake = !result.verdictCorrect;
  state.animateStamp = true;

  if (result.verdictCorrect) {
    window.setTimeout(() => playCorrect(), 70);
    state.analystLine = state.currentMessage.is_scam
      ? `Nice catch! Blocked that ${FAMILY_LABELS[state.currentMessage.family]} attempt before ${level.personaName} lost a rupee.`
      : `Good verification—${level.personaName} needed that real update without a false alarm.`;
  } else {
    window.setTimeout(() => playWrong(), 70);
    state.analystLine =
      result.outcome === 'missed_scam'
        ? `That one slipped through—${level.personaName} lost ${formatRupees(level.scamPenalty)}. Watch the red flags closely!`
        : `False alarm! Flagging real messages causes alert fatigue—look for "never share OTP" cues.`;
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

  if (state.casePhase === 'arriving') {
    state.casePhase = 'inspecting';
    state.animateNewMsg = true;
    state.messageShownAt = performance.now();
    startTimer();
  }
  state.inspectorOpen = true;

  state.scanning = true;
  state.analystLine = 'Running on-device word-occlusion scan right on our workstation...';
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
    const pct = Math.round(out.scamRisk * 100);
    state.analystLine =
      pct >= 60
        ? `AI flags ${pct}% risk (${out.latencyMs.toFixed(1)} ms). Check the highlighted trigger words.`
        : `AI sees ${pct}% risk—remember high mutation can fool it, so verify the message yourself!`;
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
        <p class="black-sub">Phishing Ground · Cipher Desk</p>
      </div>
    </div>
  `;
}

function renderSlimTopbar() {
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
    <header class="desk-topbar-slim" aria-label="Shift status bar">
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
          ${state.streak}🔥 (${mult.toFixed(2)}x)
        </span>
      </div>

      <div class="hud-group">
        <div class="hud-pips" aria-label="Case progress">${pips}</div>
        <div class="hud-actions">
          <button type="button" id="hud-sound-btn" class="btn-chip" title="Toggle sound">
            ${state.soundMuted ? '🔇' : '🔊'}
          </button>
          <button type="button" id="pause-btn" class="btn-chip" title="Pause (P)">⏸ Pause</button>
        </div>
      </div>
    </header>
  `;
}

function renderDeskHotspots() {
  const level = LEVELS[state.levelIndex];
  const msg = state.currentMessage;
  if (!msg) return '';

  const isArriving = state.casePhase === 'arriving';
  const scanDisabled =
    state.scanning || state.scansLeft <= 0 || Boolean(state.feedback) || state.modelStatus === 'error';
  const laptopLabel = isArriving
    ? '💻 New Alert · Click Laptop'
    : state.inspectorOpen
      ? '💻 Laptop Open · Click to Hide'
      : '💻 Click Laptop · Open Options';

  return `
    <button
      type="button"
      id="hit-lamp-btn"
      class="desk-hit hit-lamp"
      aria-label="Desk Lamp — Open Settings and Under the Hood"
      title="Click the Desk Lamp to open Settings & Under the Hood"
    >
      <span class="hit-label">💡 Lamp · Settings</span>
    </button>

    <button
      type="button"
      id="hit-laptop-btn"
      class="desk-hit hit-laptop ${isArriving ? 'hit-alert' : state.inspectorOpen ? 'hit-active' : ''}"
      aria-label="Laptop — Open or toggle message options"
      title="Click the Laptop to open or hide the message and options"
    >
      <span class="hit-label">${laptopLabel}</span>
    </button>

    <button
      type="button"
      id="hit-mouse-btn"
      class="desk-hit hit-mouse ${state.scanning ? 'hit-active' : ''}"
      ${scanDisabled ? 'disabled' : ''}
      aria-label="Glowing Blue Mouse — Run On-Device AI Co-pilot Scan"
      title="Click the Blue Mouse (or press A) to run On-Device AI Scan"
    >
      <span class="hit-label">🖱️ Mouse · AI Scan (${state.scansLeft})</span>
    </button>

    <button
      type="button"
      id="hit-dossier-btn"
      class="desk-hit hit-dossier"
      aria-label="Case File — Open citizen dossier and safety guide"
      title="Open citizen dossier & safety guide"
    >
      📁 Case File · ${escapeHtml(level.personaName.split(' ')[0])}
    </button>

    <div class="desk-mobile-bar" aria-label="Desk controls">
      <button type="button" id="mob-lamp-btn" class="desk-mobile-pill">💡 Lamp · Settings</button>
      <button type="button" id="mob-laptop-btn" class="desk-mobile-pill ${isArriving ? 'hit-alert' : ''}">
        ${isArriving ? '💻 Open Alert' : state.inspectorOpen ? '💻 Hide Options' : '💻 Open Options'}
      </button>
      <button type="button" id="mob-mouse-btn" class="desk-mobile-pill" ${scanDisabled ? 'disabled' : ''}>
        🖱️ AI Scan (${state.scansLeft})
      </button>
      <button type="button" id="mob-dossier-btn" class="desk-mobile-pill">
        📁 ${escapeHtml(level.personaName.split(' ')[0])}
      </button>
    </div>
  `;
}

function renderInspectorWindow() {
  if (!state.inspectorOpen || state.casePhase === 'arriving' || !state.currentMessage) return '';
  const level = LEVELS[state.levelIndex];
  const msg = state.currentMessage;
  const ch = CHANNEL_META[msg.channel] || CHANNEL_META.sms;
  const locked = Boolean(state.feedback);
  const scanDisabled =
    state.scanning || state.scansLeft <= 0 || locked || state.modelStatus === 'error';
  const indicators = analyzeMessageIndicators(msg, state.currentDisplayText);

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

  let forensicHtml = '';
  if (state.inspectedSender || state.inspectedLinks) {
    const senderBlock = state.inspectedSender
      ? `<p><strong>Sender Check (${escapeHtml(indicators.channelLabel)}):</strong> <code>${escapeHtml(indicators.sender)}</code> — ${escapeHtml(indicators.senderVerdict)}</p>`
      : '';
    const linkList = indicators.urls.length
      ? indicators.urls.map((u) => `<code>${escapeHtml(u)}</code>`).join(', ')
      : 'None';
    const phoneList = indicators.phones.length
      ? indicators.phones.map((p) => `<code>${escapeHtml(p)}</code>`).join(', ')
      : 'None';
    const triggers = [
      indicators.asksSensitive ? 'Asks OTP/PIN/QR' : null,
      indicators.asksMoney ? 'Requests money/fee' : null,
      indicators.usesUrgency ? 'Urgent deadline/threat' : null,
    ].filter(Boolean);
    const linksBlock = state.inspectedLinks
      ? `<p><strong>Links:</strong> ${linkList} · <strong>Numbers:</strong> ${phoneList} · <strong>Triggers:</strong> ${escapeHtml(triggers.join(', ') || 'None detected')}</p>`
      : '';

    forensicHtml = `<div class="forensic-drawer">${senderBlock}${linksBlock}</div>`;
  }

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
          ? '🛡️ SCAM FLAGGED'
          : '✅ APPROVED SAFE'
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
          <strong>Class:</strong> ${escapeHtml(FAMILY_LABELS[msg.family] || msg.family)} ·
          <strong>Flags:</strong> ${escapeHtml(truthFlags)}
        </p>
        <p style="color:var(--muted);">${escapeHtml(msg.reason)}</p>
        <button type="button" id="next-msg-btn" class="btn-primary">
          ${isLast ? 'Finish Case →' : 'Next Alert →'} <span class="key-hint">Enter</span>
        </button>
      </div>
    `;
  }

  return `
    <section class="desk-inspector ${state.scanning ? 'scanning' : ''} ${state.animateNewMsg ? 'animate-in' : ''}" aria-label="Active message on workstation">
      ${timerTrack}
      ${
        state.modelStatus === 'error'
          ? `<div class="alert-banner" role="alert">
              <div class="uth-row-between">
                <span><strong>AI Scanner unavailable:</strong> ${escapeHtml(state.modelError || 'Local model failed to load.')} Manual investigation works normally.</span>
                <button type="button" id="retry-ai-btn" class="btn-chip">↻ Retry</button>
              </div>
            </div>`
          : ''
      }

      <div class="msg-head-row">
        <div style="display:flex;align-items:center;gap:0.45rem;">
          <span class="channel-badge">${ch.icon} ${ch.label}</span>
          <span class="sender-id">${escapeHtml(msg.sender)}</span>
        </div>
        <div style="display:flex;align-items:center;gap:0.45rem;">
          <span class="latency-text">
            Alert ${state.messageIndex + 1}/${level.roundSize}${state.timerEnabled ? ` · <span id="timer-label">${state.timerExpired ? '0s' : `${state.secondsLeft}s`}</span>` : ''}
          </span>
          <button type="button" id="minimize-inspector-btn" class="btn-chip" style="padding:0.15rem 0.45rem;" title="Hide back to desk (click Laptop to reopen)">✕</button>
        </div>
      </div>

      ${stampHtml}

      <div class="msg-bubble">
        <p class="msg-body">${renderHighlightedBody(state.currentDisplayText, state.scanOutput)}</p>
      </div>

      <div class="investigate-row">
        <button type="button" id="inspect-sender-btn" class="btn-investigate ${state.inspectedSender ? 'active' : ''}">
          🔎 Inspect Sender
        </button>
        <button type="button" id="inspect-links-btn" class="btn-investigate ${state.inspectedLinks ? 'active' : ''}">
          🔗 Inspect Links & Triggers
        </button>
        <button type="button" id="scan-btn" class="btn-investigate" ${scanDisabled ? 'disabled' : ''}>
          🔍 AI Scan [A] (${state.scansLeft})
        </button>
      </div>

      ${forensicHtml}

      <div class="flags-section">
        <p class="flags-title">Tag up to 2 red flags (keys 1–6):</p>
        <div class="flags-grid">${flagButtons}</div>
      </div>

      <div class="verdict-row">
        <button type="button" id="btn-safe" class="btn-verdict btn-safe" ${locked ? 'disabled' : ''}>
          ✓ Approve Safe <span class="key-hint">S</span>
        </button>
        <button type="button" id="btn-scam" class="btn-verdict btn-scam" ${locked ? 'disabled' : ''}>
          ⚠ Flag Scam <span class="key-hint">F</span>
        </button>
      </div>

      ${feedbackHtml}
    </section>
  `;
}

function renderAiHoloReadout() {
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
    <aside class="ai-holo-card" aria-live="polite" aria-label="On-device AI scan readout">
      <div class="scan-head">
        <span class="risk-badge ${riskClass}">${riskIcon} ${riskPct}% Risk · ${escapeHtml(predLabel)}</span>
        <span class="latency-text">${out.latencyMs.toFixed(2)} ms · ${engineTag}</span>
      </div>
      <div class="word-pills">
        ${scamPills || '<span class="word-pill">No strong scam tokens</span>'}
        ${safePills}
      </div>
      <p style="margin:0.4rem 0 0;font-size:0.71rem;color:var(--muted);">
        Batched ${out.batchSize} word-occlusion variants on-device. Verify manually at high mutation.
      </p>
    </aside>
  `;
}

function renderCharacterReactionDock() {
  const charUrl = resolveAssetUrl('assets/character-analyst.jpg');
  let moodClass = 'mood-focused';
  let moodText = 'ON DUTY';
  if (state.scanning) {
    moodClass = 'mood-scanning';
    moodText = 'SCANNING';
  } else if (state.feedback) {
    moodClass = state.feedback.verdictCorrect ? 'mood-happy' : 'mood-alert';
    moodText = state.feedback.verdictCorrect ? 'HAPPY!' : 'ALERT!';
  }

  return `
    <aside class="char-reaction-dock ${moodClass}" aria-label="Cris reaction">
      <div class="char-portrait-wrap">
        <img src="${charUrl}" alt="Cris at the Cipher Desk" class="char-portrait-img" />
        <span class="char-status-chip">${moodText}</span>
      </div>
      <div style="min-width:0;flex:1;">
        <span class="char-dock-name">Cris · Cipher Desk</span>
        <p class="char-dock-line">${escapeHtml(state.analystLine)}</p>
      </div>
    </aside>
  `;
}

function renderDossierModal() {
  if (!state.showDossier) return '';
  const level = LEVELS[state.levelIndex];
  const avatar = PERSONA_AVATARS[state.levelIndex] || '🛡️';
  const pct = Math.max(0, Math.round((state.savings / level.startingSavings) * 100));

  return `
    <div class="modal-backdrop" id="dossier-backdrop" role="dialog" aria-modal="true" aria-label="Citizen case dossier">
      <div class="dossier-modal">
        <div class="uth-row-between">
          <div>
            <span class="level-tag">Case File 0${level.id} / 0${LEVELS.length}</span>
            <h2 style="margin:0.15rem 0 0;font-size:1.15rem;">${avatar} ${escapeHtml(level.personaName)} — ${escapeHtml(level.personaRole)}</h2>
          </div>
          <button type="button" id="close-dossier-btn" class="btn-chip">✕ Close</button>
        </div>

        <p style="font-size:0.86rem;color:var(--muted);margin:0.65rem 0;">${escapeHtml(level.personaBio)}</p>

        <div class="settings-card" style="margin-bottom:0.75rem;">
          <div class="meter-label">
            <span>Protected Savings</span>
            <span>${formatRupees(state.savings)} / ${formatRupees(level.startingSavings)} (${pct}%)</span>
          </div>
          <div class="meter-track" aria-hidden="true">
            <div class="meter-fill ${pct <= 35 ? 'low' : ''}" style="width:${pct}%"></div>
          </div>
          <div class="meter-label" style="margin-top:0.65rem;">
            <span>Scammer AI Adaptation</span>
            <span>m = ${state.mutationIntensity.toFixed(2)}</span>
          </div>
          <div class="meter-track" aria-hidden="true">
            <div class="meter-fill ${state.mutationIntensity >= 0.5 ? 'low' : ''}" style="width:${Math.round(state.mutationIntensity * 100)}%"></div>
          </div>
        </div>

        <div class="learn-card" style="margin-top:0;">
          <div class="learn-head">
            <span class="level-tag">Field Rules</span>
            <h3>${escapeHtml(level.learnCard.title)}</h3>
          </div>
          <ul class="learn-list">
            ${level.learnCard.tips.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}
          </ul>
        </div>
      </div>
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
    <section class="summary-overlay" aria-label="Case results">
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
        <button type="button" id="replay-level-btn" class="btn-chip" style="padding:0.65rem 1rem;font-size:0.86rem;">
          Replay Case 0${level.id}
        </button>
        ${
          hasNext
            ? `<button type="button" id="view-report-btn" class="btn-chip" style="padding:0.65rem 1rem;font-size:0.86rem;">Skill Report</button>`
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
      <div style="margin-top:0.85rem;text-align:center;">
        <button type="button" id="back-to-desk-btn" class="btn-chip" style="padding:0.65rem 1.1rem;">
          ← Back to Desk (Case 01)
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
    <div class="modal-backdrop" id="settings-backdrop" role="dialog" aria-modal="true" aria-label="Desk lamp settings and under the hood">
      <div class="settings-modal">
        <div class="uth-row-between">
          <div>
            <span class="level-tag">💡 Desk Lamp Controls</span>
            <h2 style="margin:0.15rem 0 0;font-size:1.15rem;">⚙ Settings & Under the Hood</h2>
          </div>
          <button type="button" id="close-settings-btn" class="btn-chip">✕ Close (Esc)</button>
        </div>

        <div class="settings-grid">
          <div class="settings-card">
            <h4>Audio & Timer</h4>
            <label class="toggle-label" style="margin-bottom:0.55rem;">
              <span>🔊 Ambient & SFX Audio</span>
              <input type="checkbox" id="sfx-toggle" ${!state.soundMuted ? 'checked' : ''} />
            </label>
            <label class="toggle-label">
              <span>⏱ Per-Alert Timer</span>
              <input type="checkbox" id="timer-toggle" ${state.timerEnabled ? 'checked' : ''} />
            </label>
          </div>

          <div class="settings-card">
            <h4>Switch Citizen Case</h4>
            <div class="level-tabs">${levelButtons}</div>
            <div style="display:flex;gap:0.45rem;flex-wrap:wrap;margin-top:0.65rem;">
              ${
                state.allHistory.length > 0
                  ? `<button type="button" id="settings-report-btn" class="btn-chip">🏅 Skill Report</button>`
                  : ''
              }
              <button type="button" id="settings-intro-btn" class="btn-chip">🎬 Replay Story Intro</button>
            </div>
          </div>
        </div>

        ${uthHtml}
      </div>
    </div>
  `;
}

function renderPauseModal() {
  if (!state.paused || state.screen !== 'play' || state.showSettings || state.showDossier) return '';
  return `
    <div class="modal-backdrop" id="pause-backdrop" role="dialog" aria-modal="true" aria-label="Shift paused">
      <div class="pause-modal">
        <span class="level-tag">Cipher Desk</span>
        <h2 style="margin:0.25rem 0 0.5rem;">⏸ Shift Paused</h2>
        <p style="color:var(--muted);font-size:0.88rem;margin:0 0 1rem;">
          The desk clock is paused.
        </p>
        <div style="display:flex;flex-direction:column;gap:0.55rem;">
          <button type="button" id="resume-btn" class="btn-primary" style="justify-content:center;margin-top:0;">▶ Resume Shift</button>
          <button type="button" id="pause-settings-btn" class="btn-chip" style="padding:0.62rem;">⚙ Settings & Intel Benchmarks</button>
          <button type="button" id="pause-restart-btn" class="btn-chip" style="padding:0.62rem;">↻ Restart Case 0${LEVELS[state.levelIndex].id}</button>
          <button type="button" id="pause-intro-btn" class="btn-chip" style="padding:0.62rem;">🎬 Replay Story Intro</button>
        </div>
      </div>
    </div>
  `;
}

function bindEvents() {
  // Black screen -> immediate cinematic intro
  document.getElementById('black-entry')?.addEventListener('click', beginFromBlackScreen);

  // Telltale Cinematic Intro
  document.querySelectorAll('[data-stance]').forEach((btn) => {
    btn.addEventListener('click', () => {
      chooseIntroStance(btn.getAttribute('data-stance'));
    });
  });
  document.getElementById('cine-next-btn')?.addEventListener('click', advanceIntro);
  document.getElementById('cine-skip-btn')?.addEventListener('click', () => {
    stopCinematicLoop();
    startLevel(0);
  });

  // Topbar controls
  document.getElementById('hud-sound-btn')?.addEventListener('click', () => {
    state.soundMuted = !state.soundMuted;
    setMuted(state.soundMuted);
    render();
  });
  document.getElementById('pause-btn')?.addEventListener('click', () => {
    state.paused = !state.paused;
    render();
  });

  // Physical Desk Hit-Zones (+ responsive fallback pills)
  const openLampSettings = () => {
    playLampClick();
    state.showSettings = true;
    render();
  };
  const openCitizenDossier = () => {
    playPaper();
    state.showDossier = true;
    render();
  };
  document.getElementById('hit-lamp-btn')?.addEventListener('click', openLampSettings);
  document.getElementById('mob-lamp-btn')?.addEventListener('click', openLampSettings);
  document.getElementById('hit-laptop-btn')?.addEventListener('click', handleLaptopClick);
  document.getElementById('mob-laptop-btn')?.addEventListener('click', handleLaptopClick);
  document.getElementById('hit-mouse-btn')?.addEventListener('click', runCoPilotScan);
  document.getElementById('mob-mouse-btn')?.addEventListener('click', runCoPilotScan);
  document.getElementById('scan-btn')?.addEventListener('click', runCoPilotScan);
  document.getElementById('hit-dossier-btn')?.addEventListener('click', openCitizenDossier);
  document.getElementById('mob-dossier-btn')?.addEventListener('click', openCitizenDossier);

  document.getElementById('minimize-inspector-btn')?.addEventListener('click', () => {
    playKeyTap();
    state.inspectorOpen = false;
    render();
  });

  // Forensic inspection
  document.getElementById('inspect-sender-btn')?.addEventListener('click', () => {
    playKeyTap();
    state.inspectedSender = !state.inspectedSender;
    render();
  });
  document.getElementById('inspect-links-btn')?.addEventListener('click', () => {
    playKeyTap();
    state.inspectedLinks = !state.inspectedLinks;
    render();
  });

  // Dossier modal
  document.getElementById('close-dossier-btn')?.addEventListener('click', () => {
    state.showDossier = false;
    render();
  });
  document.getElementById('dossier-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'dossier-backdrop') {
      state.showDossier = false;
      render();
    }
  });

  // Pause modal
  document.getElementById('resume-btn')?.addEventListener('click', () => {
    state.paused = false;
    render();
  });
  document.getElementById('pause-settings-btn')?.addEventListener('click', () => {
    state.paused = false;
    state.showSettings = true;
    render();
  });
  document.getElementById('pause-restart-btn')?.addEventListener('click', () => {
    startLevel(state.levelIndex);
  });
  document.getElementById('pause-intro-btn')?.addEventListener('click', beginFromBlackScreen);

  // Settings modal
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
    if (state.timerEnabled && state.screen === 'play' && state.casePhase === 'inspecting') {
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
  document.getElementById('settings-intro-btn')?.addEventListener('click', beginFromBlackScreen);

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

  // Gameplay verdict & flags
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
  document.getElementById('back-to-desk-btn')?.addEventListener('click', () => startLevel(0));
}

function render() {
  const root = document.getElementById('app');

  if (state.screen === 'black') {
    root.innerHTML = renderBlackScreen();
    bindEvents();
    return;
  }

  if (state.screen === 'intro') {
    root.innerHTML = renderCinematicHtml(state.introStep, state.chosenStance);
    bindEvents();
    return;
  }

  const deskUrl = resolveAssetUrl('assets/desk-workspace.jpg');
  const settingsHtml = renderSettingsModal();
  const dossierHtml = renderDossierModal();
  const pauseHtml = renderPauseModal();

  let stageBody = '';
  if (state.screen === 'play') {
    stageBody = `
      ${renderDeskHotspots()}
      ${renderInspectorWindow()}
      ${renderAiHoloReadout()}
      ${renderCharacterReactionDock()}
    `;
  } else if (state.screen === 'level_end') {
    stageBody = renderLevelEndOverlay();
  } else {
    stageBody = renderSkillReportOverlay();
  }

  root.innerHTML = `
    <div class="desk-world">
      <div class="desk-world-bg" style="background-image:url('${deskUrl}')" aria-hidden="true"></div>
      <div class="desk-light-overlay" aria-hidden="true"></div>
      <a class="skip-link" href="#desk-stage">Skip to Desk</a>
      ${renderSlimTopbar()}
      <main id="desk-stage" class="desk-stage-area">${stageBody}</main>
      ${dossierHtml}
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
    if (state.showDossier) {
      e.preventDefault();
      state.showDossier = false;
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
  if (state.showSettings || state.showDossier) return;

  if (state.screen === 'black' && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    beginFromBlackScreen();
    return;
  }

  if (state.screen === 'intro') {
    if (state.introStep === 2) {
      if (e.key === '1') {
        e.preventDefault();
        chooseIntroStance('instinct');
      } else if (e.key === '2') {
        e.preventDefault();
        chooseIntroStance('hybrid');
      } else if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        stopCinematicLoop();
        startLevel(0);
      }
      return;
    }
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

  if (state.casePhase === 'arriving') {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openIncomingAlert();
    } else if (k === 'a') {
      e.preventDefault();
      runCoPilotScan();
    }
    return;
  }

  if (state.casePhase === 'inspecting' && !state.feedback) {
    if (!state.inspectorOpen && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      state.inspectorOpen = true;
      render();
      return;
    }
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
  } else if (state.feedback && (e.key === 'Enter' || e.key === ' ')) {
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
