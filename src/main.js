import './style.css';
import MESSAGE_BANK from './data/game_messages.json';
import { FAMILY_LABELS, LEVELS, RED_FLAGS } from './game/levels.js';
import { LEVELS_PER_WORLD, getBossStageForSlot } from './game/campaign.js';
import { getLevelPreview, getOrCreateMission } from './game/campaign_manager.js';
import { computeAnalystRank, computeMissionStars } from './game/stars.js';
import {
  getTotalStars,
  isLevelUnlocked,
  loadSave,
  recordMissionRun,
  resetCampaignData,
  saveProgress,
} from './game/persistence.js';
import { discoverCluesForSource, extractMessageClues } from './game/evidence.js';
import {
  OFFICIAL_DIRECTORY,
  crossCheckWithDirectory,
  tokenizeClickableMessage,
} from './game/directory.js';
import {
  createFamilyStats,
  generateSafeSlots,
  pickNextMessage,
  recordFamilyOutcome,
} from './game/sampler.js';
import {
  evaluateAnswer,
  evaluateSecondaryObjective,
  formatRupees,
  streakMultiplier,
} from './game/scoring.js';
import { buildRecurringStoryCallback } from './game/story_consequences.js';
import { mutateMessage, updateMutationIntensity } from './game/mutator.js';
import {
  getAudioSettings,
  isMuted,
  playBossAlert,
  playCorrect,
  playEvidenceFound,
  playIntroCue,
  playKeyTap,
  playLampClick,
  playLevelClear,
  playLevelUnlock,
  playPaper,
  playPhoneBuzz,
  playPing,
  playScan,
  playStamp,
  playStarEarn,
  playWrong,
  setAudioSettings,
  setMuted,
  startAmbient,
} from './game/sfx.js';
import { OnDeviceScorer } from './ai/scorer.js';
import { loadBenchmarksJson, renderUnderTheHoodPanel } from './ui/under_the_hood.js';
import { renderLearnCard, renderSkillReportScreen } from './ui/skill_report.js';
import { renderHappyCitizenSvg } from './ui/desk_art.js';
import { renderCampaignMapHtml, renderProfileModalHtml } from './ui/campaign_map.js';
import { renderMainMenuHtml } from './ui/main_menu.js';
import { renderMissionBriefingHtml } from './ui/mission_briefing.js';
import { AnalystRigController, renderAnalystRigSvg } from './ui/analyst_rig.js';
import {
  hasSeenIntro,
  mountCinematicStage,
  renderBlackScreenHtml,
  resolveAssetUrl,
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

const initialSave = loadSave();

const state = {
  screen: 'black', // 'black' | 'intro' | 'menu' | 'map' | 'briefing' | 'play' | 'level_end' | 'skill_report'
  save: initialSave,
  selectedWorldId: 1,
  selectedLevelId: initialSave.unlockedLevel || 1,
  newlyUnlockedLevelId: null,
  mapNotice: '',
  showProfileModal: false,
  chosenStance: null, // 'instinct' | 'hybrid' | null
  casePhase: 'arriving', // 'arriving' | 'inspecting' | 'resolved'
  inspectorOpen: false,
  inspectedSender: false,
  inspectedLinks: false,
  showDossier: false,
  showNotebook: false,
  showDirectory: false,
  directoryFilter: '',
  directoryCheckResult: null,
  pinnedInlineSpans: [],
  showKeyboardModal: false,
  showPhoneModal: false,
  showSettings: false,
  confirmResetCampaign: false,
  paused: false,
  identityCheckedBonusGiven: false,
  senderAuditedCurrentAlert: false,
  senderAuditsThisRound: 0,
  activeStoryCallback: null,
  networkLinkedCategories: [],

  currentLevelId: 1,
  levelIndex: 0,
  deskOpeningActive: false,
  deskOpeningLine: 'Cris stepping up to Cipher Desk...',
  score: 0,
  streak: 0,
  bestStreak: 0,
  timerEnabled: initialSave.settings.timerEnabled,
  reducedMotion: initialSave.settings.reducedMotion,
  secondsLeft: LEVELS[0].secondsPerMessage,
  timerExpired: false,
  soundMuted: false,
  lastHitShake: false,
  animateNewMsg: false,
  animateStamp: false,
  deskJustEntered: false,
  analystLine: 'Click the Laptop on the desk to open the incoming alert, or click the Lamp for Settings.',

  familyStats: createFamilyStats(),
  recentOutcomes: [],
  mutationIntensity: LEVELS[0].baseMutation,
  peakMutation: LEVELS[0].baseMutation,
  usedIds: new Set(),
  safeSlots: new Set(),

  savings: LEVELS[0].startingSavings,
  scansLeft: LEVELS[0].scanBudget,
  aiScansThisRound: 0,
  roundEvidenceLog: [],
  currentClues: [],
  currentCluesFoundIds: [],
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
  lastRunResult: null,

  modelStatus: 'loading', // 'loading' | 'ready' | 'error'
  modelError: null,
  latencyStats: { engine: 'wasm', count: 0, lastMs: null, p50Ms: null, p95Ms: null },
  benchmarks: null,
  benchmarksError: null,
};

let timerHandle = null;
let openingRigCtrl = null;
const BANK_BY_ID = new Map(MESSAGE_BANK.map((m) => [m.id, m]));

function getCurrentMission() {
  return getOrCreateMission(state.save, state.currentLevelId || 1, MESSAGE_BANK);
}

function destroyDeskRigs() {
  if (openingRigCtrl) {
    openingRigCtrl.destroy();
    openingRigCtrl = null;
  }
}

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

function getEffectiveSecondsPerMessage(level) {
  return level.speedSecondsOverride || level.secondsPerMessage;
}

function startTimer() {
  stopTimer();
  const level = getCurrentMission();
  const secLimit = getEffectiveSecondsPerMessage(level);
  state.secondsLeft = secLimit;
  state.timerExpired = false;
  if (
    !state.timerEnabled ||
    state.feedback ||
    state.deskOpeningActive ||
    state.screen !== 'play' ||
    state.casePhase !== 'inspecting'
  ) {
    return;
  }

  timerHandle = window.setInterval(() => {
    if (
      state.feedback ||
      state.deskOpeningActive ||
      state.screen !== 'play' ||
      state.casePhase !== 'inspecting' ||
      !state.timerEnabled ||
      state.showSettings ||
      state.showDossier ||
      state.showNotebook ||
      state.showKeyboardModal ||
      state.showPhoneModal ||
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
  const level = getCurrentMission();
  const secLimit = getEffectiveSecondsPerMessage(level);
  if (fill) {
    const pct = Math.max(0, Math.round((state.secondsLeft / secLimit) * 100));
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
  const level = getCurrentMission();
  let chosenMsg = null;
  let sampledDist = null;

  // Use persistent generated mission roster when present so refreshes/replays stay consistent
  if (Array.isArray(level.messageIds) && level.messageIds[state.messageIndex]) {
    const fixedMsg = BANK_BY_ID.get(level.messageIds[state.messageIndex]);
    if (fixedMsg) {
      chosenMsg = fixedMsg;
      state.usedIds.add(fixedMsg.id);
    }
  }

  if (!chosenMsg) {
    const picked = pickNextMessage({
      bank: MESSAGE_BANK,
      usedIds: state.usedIds,
      level,
      slotIndex: state.messageIndex,
      safeSlots: state.safeSlots,
      familyStats: state.familyStats,
    });
    chosenMsg = picked.message;
    sampledDist = picked.distribution;

    if (level.isBoss) {
      const stage = getBossStageForSlot(state.messageIndex);
      const channelMatch = MESSAGE_BANK.find(
        (m) =>
          m.family === picked.sampledFamily &&
          m.channel === stage.preferredChannel &&
          !state.usedIds.has(m.id),
      );
      if (channelMatch) {
        state.usedIds.add(channelMatch.id);
        chosenMsg = channelMatch;
      }
    }
  }

  state.currentMessage = chosenMsg;
  const mutated = mutateMessage(chosenMsg.text, state.mutationIntensity, {
    isScam: chosenMsg.is_scam,
  });
  state.currentDisplayText = mutated.text;
  state.currentMutations = mutated.applied;
  state.currentClues = extractMessageClues(chosenMsg, state.currentDisplayText);
  state.currentCluesFoundIds = [];
  state.casePhase = 'arriving';
  state.inspectorOpen = false;
  state.inspectedSender = false;
  state.inspectedLinks = false;
  state.identityCheckedBonusGiven = false;
  state.senderAuditedCurrentAlert = false;
  state.directoryCheckResult = null;
  state.pinnedInlineSpans = [];
  state.showKeyboardModal = false;
  state.showPhoneModal = false;
  state.samplerInfo = sampledDist;
  state.selectedFlags = [];
  state.scanOutput = null;
  state.scanning = false;
  state.feedback = null;
  state.lastHitShake = false;
  state.animateNewMsg = false;
  state.animateStamp = false;

  const isEmail = chosenMsg.channel === 'email';
  const targetObjHint = isEmail ? 'Laptop' : 'Laptop or Desk Phone';
  state.analystLine = `Alert ${state.messageIndex + 1}/${level.roundSize} arrived for ${level.personaName}. Click the ${targetObjHint} to inspect, or click the Lamp for Settings.`;

  stopTimer();
  if (playSound && !state.deskOpeningActive) {
    if (level.isBoss && (state.messageIndex === 0 || state.messageIndex === 3 || state.messageIndex === 7)) {
      playBossAlert();
    } else if (isEmail) {
      playPing();
    } else {
      playPhoneBuzz();
    }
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
  if (!state.inspectorOpen) {
    state.analystLine = `Laptop minimized — click the Laptop (or Resume banner) to finish Alert ${state.messageIndex + 1}, or click the Lamp for Settings.`;
  } else {
    state.analystLine =
      state.chosenStance === 'instinct'
        ? 'Check the sender and links closely—or click the blue mouse if you want an AI Scan.'
        : 'Inspect the message options below, or click the glowing blue mouse for an on-device AI Scan.';
  }
  playKeyTap();
  render();
}

let introStarting = false;

function openMainMenu() {
  stopCinematicLoop();
  stopTimer();
  destroyDeskRigs();
  state.deskOpeningActive = false;
  state.paused = false;
  state.showSettings = false;
  state.showDossier = false;
  state.showNotebook = false;
  state.showDirectory = false;
  state.showKeyboardModal = false;
  state.showPhoneModal = false;
  state.showProfileModal = false;
  state.confirmResetCampaign = false;
  state.screen = 'menu';
  render();
}

function openCampaignMap(focusLevelId = null) {
  stopCinematicLoop();
  stopTimer();
  destroyDeskRigs();
  state.deskOpeningActive = false;
  state.paused = false;
  state.showSettings = false;
  state.showDossier = false;
  state.showNotebook = false;
  state.showDirectory = false;
  state.showKeyboardModal = false;
  state.showPhoneModal = false;
  state.confirmResetCampaign = false;
  state.mapNotice = '';
  const targetLevel =
    focusLevelId || Math.max(1, state.save.unlockedLevel || 1);
  state.selectedWorldId = Math.ceil(targetLevel / LEVELS_PER_WORLD);
  state.selectedLevelId = targetLevel;
  state.screen = 'map';
  render();
}

function openMissionBriefing(levelId) {
  const numStr = levelId < 10 ? `0${levelId}` : `${levelId}`;
  const prevStr = levelId - 1 < 10 ? `0${levelId - 1}` : `${levelId - 1}`;
  if (!isLevelUnlocked(state.save, levelId)) {
    state.selectedLevelId = levelId;
    state.mapNotice = `Case ${numStr} is locked. Clear Case ${prevStr} with at least 1★ to unlock it.`;
    playWrong();
    render();
    return;
  }
  stopCinematicLoop();
  stopTimer();
  destroyDeskRigs();
  state.deskOpeningActive = false;
  state.mapNotice = '';
  state.selectedLevelId = levelId;
  state.currentLevelId = levelId;
  state.levelIndex = levelId - 1;
  state.showSettings = false;
  state.showDossier = false;
  state.showNotebook = false;
  state.showDirectory = false;
  state.showKeyboardModal = false;
  state.showPhoneModal = false;
  state.paused = false;
  state.screen = 'briefing';
  playPaper();
  render();
}

function launchCinematicIntro() {
  stopCinematicLoop();
  stopTimer();
  startAmbient();
  state.paused = false;
  state.showSettings = false;
  state.showDossier = false;
  state.showNotebook = false;
  state.showDirectory = false;
  state.showKeyboardModal = false;
  state.showPhoneModal = false;
  state.showProfileModal = false;
  state.screen = 'intro';
  const root = document.getElementById('app');
  if (!root) return;
  mountCinematicStage(root, {
    initialStance: state.chosenStance,
    reducedMotion: state.reducedMotion,
    getMuted: () => state.soundMuted,
    onMuteToggle: () => {
      state.soundMuted = !state.soundMuted;
      setMuted(state.soundMuted);
    },
    onStanceChosen: (stance) => {
      state.chosenStance = stance;
    },
    onComplete: () => {
      introStarting = false;
      openMainMenu();
    },
  });
}

function beginFromBlackScreen() {
  if (introStarting) return;
  introStarting = true;
  playIntroCue();
  startAmbient();

  const blackEl = document.getElementById('black-entry');
  if (blackEl) {
    blackEl.classList.add('leaving');
    window.setTimeout(() => {
      introStarting = false;
      launchCinematicIntro();
    }, 260);
  } else {
    introStarting = false;
    launchCinematicIntro();
  }
}

function finishDeskOpeningSequence() {
  if (!state.deskOpeningActive) return;
  if (openingRigCtrl) {
    openingRigCtrl.destroy();
    openingRigCtrl = null;
  }
  state.deskOpeningActive = false;
  const level = getCurrentMission();
  const isEmail = state.currentMessage?.channel === 'email';
  if (level.isBoss) playBossAlert();
  else if (isEmail) playPing();
  else playPhoneBuzz();
  render();
}

function startLevel(levelNumberOrZeroIdx) {
  const levelId = Math.max(1, Number(levelNumberOrZeroIdx) || 1);
  stopCinematicLoop();
  stopTimer();
  destroyDeskRigs();
  state.showSettings = false;
  state.showDossier = false;
  state.showNotebook = false;
  state.showDirectory = false;
  state.directoryFilter = '';
  state.directoryCheckResult = null;
  state.pinnedInlineSpans = [];
  state.showKeyboardModal = false;
  state.showPhoneModal = false;
  state.showProfileModal = false;
  state.paused = false;
  state.deskJustEntered = true;
  state.currentLevelId = levelId;
  state.levelIndex = levelId - 1;
  const level = getCurrentMission();
  state.selectedLevelId = level.id;
  state.selectedWorldId = level.worldId || Math.ceil(level.id / LEVELS_PER_WORLD);
  state.screen = 'play';
  const storyCallback = buildRecurringStoryCallback(state.save, level.id, level);
  state.activeStoryCallback = storyCallback;
  state.savings = level.startingSavings;
  state.scansLeft = Math.max(1, Math.min(4, level.scanBudget + (storyCallback.scanDelta || 0)));
  state.aiScansThisRound = 0;
  state.roundEvidenceLog = [];
  state.identityCheckedBonusGiven = false;
  state.senderAuditedCurrentAlert = false;
  state.senderAuditsThisRound = 0;
  state.networkLinkedCategories = [];
  state.lastRunResult = null;
  state.newlyUnlockedLevelId = null;
  state.messageIndex = 0;
  state.roundHistory = [];
  const rawBaseMut = Math.max(level.baseMutation, state.mutationIntensity * 0.85) + (storyCallback.mutationDelta || 0);
  state.mutationIntensity = Math.min(0.9, Math.max(0, Math.round(rawBaseMut * 100) / 100));
  state.peakMutation = Math.max(state.peakMutation, state.mutationIntensity);
  state.safeSlots = generateSafeSlots(level.roundSize, level.safeCount);
  state.deskOpeningActive = !state.reducedMotion;
  state.deskOpeningLine = 'Night desk empty. Standing by...';
  loadNextMessage(!state.deskOpeningActive);
  if (storyCallback.hasCallback) {
    state.analystLine = `${storyCallback.effectSummary}. Click the Laptop to inspect Alert 1/${level.roundSize}.`;
  }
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
  startLevel(1);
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

  const level = getCurrentMission();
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

function discoverEvidence(source) {
  if (state.screen !== 'play' || !state.currentMessage) return;
  const level = getCurrentMission();
  if (source === 'sender') {
    state.inspectedSender = true;
    if (!state.senderAuditedCurrentAlert && !state.feedback) {
      state.senderAuditedCurrentAlert = true;
      state.senderAuditsThisRound += 1;
    }
  }
  if (source === 'links') state.inspectedLinks = true;

  let identityBonus = 0;
  if (
    level.type === 'identity_verification' &&
    source === 'sender' &&
    !state.identityCheckedBonusGiven &&
    !state.feedback
  ) {
    state.identityCheckedBonusGiven = true;
    identityBonus = 20;
    state.score += identityBonus;
  }

  const newlyFound = discoverCluesForSource(
    state.currentClues,
    state.currentCluesFoundIds,
    source,
  );
  if (newlyFound.length > 0) {
    for (const c of newlyFound) {
      state.currentCluesFoundIds.push(c.id);
      state.roundEvidenceLog.push({ ...c, messageIndex: state.messageIndex + 1 });
      if (c.category && !state.networkLinkedCategories.includes(c.category)) {
        state.networkLinkedCategories.push(c.category);
      }
    }
    if (!state.feedback) {
      state.score += newlyFound.length * 15;
    }
    playEvidenceFound();
    const totalPts = newlyFound.length * 15 + identityBonus;
    state.analystLine = `Logged ${newlyFound.length} new forensic clue${newlyFound.length > 1 ? 's' : ''} in your Evidence Notebook (+${totalPts} pts${identityBonus ? ', incl. Identity Audit bonus' : ''}).`;
  } else if (identityBonus > 0) {
    playEvidenceFound();
    state.analystLine = 'Sender identity audited (+20 pts Identity Verification bonus).';
  } else {
    playKeyTap();
  }
  render();
}

function inspectInlineSpan(kind, spanText) {
  if (state.screen !== 'play' || !state.currentMessage) return;
  const cleanSpan = String(spanText || '').trim();
  const isNewPin = cleanSpan && !state.pinnedInlineSpans.includes(cleanSpan);
  if (isNewPin) {
    state.pinnedInlineSpans.push(cleanSpan);
  }

  if (kind === 'phone_tollfree') {
    const clueId = `${state.currentMessage.id}:inline_tollfree`;
    if (!state.currentCluesFoundIds.includes(clueId)) {
      state.currentCluesFoundIds.push(clueId);
      state.roundEvidenceLog.push({
        id: clueId,
        source: 'links',
        category: 'Official Helpline',
        label: 'Verified Toll-Free 1800 Helpline',
        detail: cleanSpan,
        whyItMatters:
          'Standard 1800-000-xxxx toll-free numbers match official institutional directories (unlike personal +91 mobile callbacks).',
        severity: 'safe',
        messageIndex: state.messageIndex + 1,
      });
      if (!state.feedback) state.score += 15;
      playEvidenceFound();
      state.analystLine = `Pinned "${cleanSpan}" — matches official 1800 toll-free helpline format (+15 pts).`;
    } else {
      playKeyTap();
    }
    state.inspectedLinks = true;
    render();
    return;
  }

  discoverEvidence('links');
  if (isNewPin) {
    const kindNote =
      kind === 'url'
        ? `Pinned suspicious link "${cleanSpan}" — compare against the Official Directory.`
        : kind === 'phone_mobile'
          ? `Pinned personal callback "${cleanSpan}" — official institutions do not use personal mobile helplines.`
          : kind === 'safety_cue'
            ? `Pinned safety advisory "${cleanSpan}" — legitimate alerts warn you never to disclose OTP/PIN.`
            : `Pinned "${cleanSpan}" in your forensic evidence trail.`;
    state.analystLine = kindNote;
    render();
  }
}

function runDirectoryCrossCheck(entryId) {
  if (state.screen !== 'play' || !state.currentMessage) return;
  const entry = OFFICIAL_DIRECTORY.find((e) => e.id === entryId);
  if (!entry) return;
  const res = crossCheckWithDirectory(
    state.currentMessage.sender,
    state.currentDisplayText,
    entry,
  );
  state.directoryCheckResult = { entryId, ...res };

  if (res.clue && !state.currentCluesFoundIds.includes(res.clue.id)) {
    state.currentCluesFoundIds.push(res.clue.id);
    state.roundEvidenceLog.push({
      ...res.clue,
      messageIndex: state.messageIndex + 1,
    });
    if (res.clue.category && !state.networkLinkedCategories.includes(res.clue.category)) {
      state.networkLinkedCategories.push(res.clue.category);
    }
    const pts = res.status === 'mismatch' ? 20 : 15;
    if (!state.feedback) state.score += pts;
    playEvidenceFound();
    state.analystLine =
      res.status === 'mismatch'
        ? `Directory Discrepancy caught against ${entry.name}! (+${pts} pts logged in Notebook).`
        : `Directory Match verified against ${entry.name}! (+${pts} pts logged in Notebook).`;
  } else {
    playKeyTap();
  }
  render();
}

function finalizeMissionRound() {
  const level = getCurrentMission();
  const totalCount = state.roundHistory.length;
  const correctCount = state.roundHistory.filter((r) => r.result.verdictCorrect).length;
  const missedScams = state.roundHistory.filter((r) => r.result.outcome === 'missed_scam').length;
  const falseAlarms = state.roundHistory.filter((r) => r.result.outcome === 'false_alarm').length;

  let truthFlagsTotal = 0;
  let matchedFlagsTotal = 0;
  for (const r of state.roundHistory) {
    if (r.message.is_scam) {
      truthFlagsTotal += Math.min(2, r.message.flags.length);
      matchedFlagsTotal += r.result.matchedFlags.length;
    }
  }
  const flagRecall = truthFlagsTotal > 0 ? matchedFlagsTotal / truthFlagsTotal : 1;
  const survived = state.savings > 0;
  const evidenceDiscovered = state.roundEvidenceLog.length;

  const starEval = computeMissionStars({
    survived,
    correctCount,
    totalCount,
    missedScams,
    evidenceDiscovered,
    flagRecall,
  });

  const secondaryEval = evaluateSecondaryObjective(level, {
    survived,
    accuracy: starEval.accuracy,
    missedScams,
    falseAlarms,
    evidenceDiscovered,
    senderAudits: state.senderAuditsThisRound,
    networkLinkedCount: state.networkLinkedCategories.length,
  });
  if (secondaryEval.bonusPoints > 0) {
    state.score += secondaryEval.bonusPoints;
  }

  const recoveredCitizenName =
    starEval.stars >= 1 ? state.activeStoryCallback?.recoveryTargetCitizen || null : null;

  const runSummary = {
    stars: starEval.stars,
    score: state.score,
    accuracy: starEval.accuracy,
    survived,
    correctCount,
    totalCount,
    missedScams,
    evidenceDiscovered,
    aiScansUsed: state.aiScansThisRound,
    peakMutation: state.peakMutation,
    roundHistory: state.roundHistory,
    citizenName: level.personaName,
    secondaryCitizenName: level.secondaryCitizenName || null,
    recoveredCitizenName,
  };

  const { newlyUnlockedLevelId, newAchievements } = recordMissionRun(
    state.save,
    level.id,
    runSummary,
  );
  const rankInfo = computeAnalystRank(getTotalStars(state.save));
  state.newlyUnlockedLevelId = newlyUnlockedLevelId;
  state.lastRunResult = {
    starEval,
    secondaryEval,
    recoveredCitizenName,
    newlyUnlockedLevelId,
    newAchievements,
    profile: level,
    rankInfo,
  };

  if (starEval.stars >= 1) {
    playLevelClear();
    for (let s = 1; s <= starEval.stars; s += 1) {
      window.setTimeout(() => playStarEarn(s), s * 160);
    }
    if (newlyUnlockedLevelId) {
      window.setTimeout(() => playLevelUnlock(), 680);
    }
  }
}

function advanceMessage() {
  if (!state.feedback) return;
  const level = getCurrentMission();
  if (state.savings <= 0 || state.messageIndex + 1 >= level.roundSize) {
    stopTimer();
    finalizeMissionRound();
    state.screen = 'level_end';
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
    state.aiScansThisRound += 1;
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
    const segments = tokenizeClickableMessage(text);
    return segments
      .map((seg) => {
        if (seg.type !== 'clue') return escapeHtml(seg.text);
        const pinned = state.pinnedInlineSpans.includes(seg.text.trim());
        return `<button type="button" class="inline-clue-btn kind-${seg.kind} ${pinned ? 'pinned' : ''}" data-inline-kind="${seg.kind}" data-inline-span="${escapeHtml(seg.text)}" title="Click to inspect & pin this clue">${pinned ? '📌 ' : ''}${escapeHtml(seg.text)}</button>`;
      })
      .join('');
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
  return renderBlackScreenHtml(hasSeenIntro(), state.soundMuted);
}

function renderSlimTopbar() {
  const level = getCurrentMission();
  const pct = Math.max(0, Math.round((state.savings / level.startingSavings) * 100));
  const mult = streakMultiplier(state.streak);
  const avatar = level.personaAvatar || PERSONA_AVATARS[(level.id - 1) % PERSONA_AVATARS.length] || '🛡️';
  const numLabel = level.id < 10 ? `0${level.id}` : `${level.id}`;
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
          <span>Case ${numLabel}: ${escapeHtml(level.personaName)}</span>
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
          <button type="button" id="hud-map-btn" class="btn-chip" title="Campaign Map">🗺️ Map</button>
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
  const level = getCurrentMission();
  const msg = state.currentMessage;
  if (!msg) return '';

  const isArriving = state.casePhase === 'arriving';
  const scanDisabled =
    state.scanning || state.scansLeft <= 0 || Boolean(state.feedback) || state.modelStatus === 'error';

  return `
    <div class="desk-stationery-dock" aria-label="Desk case folders">
      <button
        type="button"
        id="hit-notebook-btn"
        class="desk-prop-tab prop-notebook"
        aria-label="Evidence Notebook — View collected forensic clues"
        title="View discovered forensic evidence (${state.roundEvidenceLog.length})"
      >
        <span class="prop-tab-eyebrow">FIELD NOTES</span>
        <span class="prop-tab-main">📓 Notebook <em>${state.roundEvidenceLog.length}</em></span>
      </button>

      <button
        type="button"
        id="hit-directory-btn"
        class="desk-prop-tab prop-directory ${state.showDirectory ? 'active' : ''}"
        aria-label="Official Verified Directory — Cross-check senders and helplines"
        title="Open Official Verified Directory rulebook to cross-check senders & policies"
      >
        <span class="prop-tab-eyebrow">RULEBOOK</span>
        <span class="prop-tab-main">📖 Directory</span>
      </button>

      <button
        type="button"
        id="hit-dossier-btn"
        class="desk-prop-tab prop-dossier"
        aria-label="Case File — Open citizen dossier and safety guide"
        title="Open citizen dossier & safety guide"
      >
        <span class="prop-tab-eyebrow">CASE DOSSIER</span>
        <span class="prop-tab-main">📁 ${escapeHtml(level.personaName)}</span>
      </button>
    </div>

    <div class="desk-mobile-bar" aria-label="Desk controls">
      <button type="button" id="mob-lamp-btn" class="desk-mobile-pill">💡 Lamp</button>
      <button type="button" id="mob-laptop-btn" class="desk-mobile-pill ${isArriving ? 'hit-alert' : ''}">
        ${isArriving ? '💻 Open Alert' : state.inspectorOpen ? '💻 Hide Options' : '💻 Open Options'}
      </button>
      <button type="button" id="mob-mouse-btn" class="desk-mobile-pill" ${scanDisabled ? 'disabled' : ''}>
        🖱️ AI Scan (${state.scansLeft})
      </button>
      <button type="button" id="mob-phone-btn" class="desk-mobile-pill ${isArriving && msg.channel !== 'email' ? 'hit-alert' : ''}">
        📱 Phone
      </button>
      <button type="button" id="mob-keyboard-btn" class="desk-mobile-pill">
        ⌨️ Keys
      </button>
      <button type="button" id="mob-notebook-btn" class="desk-mobile-pill">
        📓 Notes (${state.roundEvidenceLog.length})
      </button>
      <button type="button" id="mob-directory-btn" class="desk-mobile-pill ${state.showDirectory ? 'hit-alert' : ''}">
        📖 Directory
      </button>
      <button type="button" id="mob-dossier-btn" class="desk-mobile-pill">
        📁 ${escapeHtml(level.personaName.split(' ')[0])}
      </button>
    </div>
  `;
}

function renderDeskBgHtml() {
  const deskUrl = resolveAssetUrl('assets/desk-workspace.jpg');
  return `<div class="desk-coord-plane"><img src="${deskUrl}" alt="" class="desk-photo-img" /></div>`;
}

function renderCoordPlaneHitsHtml() {
  if (state.screen !== 'play' || !state.currentMessage) return '';
  const msg = state.currentMessage;
  const ch = CHANNEL_META[msg.channel] || CHANNEL_META.sms;
  const isArriving = state.casePhase === 'arriving';
  const scanDisabled =
    state.scanning || state.scansLeft <= 0 || Boolean(state.feedback) || state.modelStatus === 'error';
  const laptopLabel = isArriving
    ? '● NEW ALERT · CLICK LAPTOP'
    : state.inspectorOpen
      ? '💻 LAPTOP ACTIVE · HIDE'
      : '💻 CLICK LAPTOP · OPEN OPTIONS';
  const phoneAlert = isArriving && msg.channel !== 'email';

  return `
    <div class="desk-hits-viewport">
      <div class="desk-coord-plane desk-hits-plane">
        <button
          type="button"
          id="hit-lamp-btn"
          class="desk-hit hit-lamp"
          aria-label="Desk Lamp — Open Settings and Under the Hood"
          title="Click the Desk Lamp to open Settings & Under the Hood"
        >
          <span class="hit-label"><span class="hit-dot amber"></span>💡 Lamp · Settings</span>
        </button>

        <button
          type="button"
          id="hit-laptop-btn"
          class="desk-hit hit-laptop ${isArriving ? 'hit-alert' : state.inspectorOpen ? 'hit-active' : ''}"
          aria-label="Laptop — Open or toggle message options"
          title="Click the Laptop to open or hide the message and options"
        >
          <span class="hit-label"><span class="hit-dot ${isArriving ? 'amber pulse' : 'cyan'}"></span>${laptopLabel}</span>
        </button>

        <button
          type="button"
          id="hit-keyboard-btn"
          class="desk-hit hit-keyboard ${state.showKeyboardModal ? 'hit-active' : ''}"
          aria-label="Wireless Keyboard — Open Triage Shortcut Console"
          title="Click the Keyboard for hotkeys, mutation telemetry & rapid forensic shortcuts"
        >
          <span class="hit-label"><span class="hit-dot slate"></span>⌨️ Shortcuts &amp; Telemetry</span>
        </button>

        <button
          type="button"
          id="hit-mouse-btn"
          class="desk-hit hit-mouse ${state.scanning ? 'hit-active' : ''}"
          ${scanDisabled ? 'disabled' : ''}
          aria-label="Glowing Blue Mouse — Run On-Device AI Co-pilot Scan"
          title="Click the Blue Mouse (or press A) to run On-Device AI Scan"
        >
          <span class="hit-label"><span class="hit-dot cyan"></span>🖱️ AI Scan (${state.scansLeft})</span>
        </button>

        <button
          type="button"
          id="hit-phone-btn"
          class="desk-phone-prop ${phoneAlert ? 'ringing' : ''} ${state.showPhoneModal ? 'active' : ''}"
          aria-label="Desk Smartphone — Inspect SMS and Chat Caller ID"
          title="Click the Desk Phone to inspect Caller-ID & intercept SMS/Chat"
        >
          <span class="phone-speaker" aria-hidden="true"></span>
          <span class="phone-screen">
            <span class="phone-status-bar">
              <span>${ch.icon} ${escapeHtml(ch.label.toUpperCase())}</span>
              <span class="phone-led ${phoneAlert ? 'alert' : ''}"></span>
            </span>
            <span class="phone-sender-preview">${escapeHtml(msg.sender)}</span>
            <span class="phone-cta">${phoneAlert ? 'INCOMING · TAP' : 'CALLER ID'}</span>
          </span>
        </button>
      </div>
    </div>
  `;
}

function renderDeskDispatchBeacon() {
  if (state.deskOpeningActive || state.inspectorOpen || !state.currentMessage) return '';
  const level = getCurrentMission();
  const msg = state.currentMessage;
  const ch = CHANNEL_META[msg.channel] || CHANNEL_META.sms;
  const isArriving = state.casePhase === 'arriving';
  const preview =
    state.currentDisplayText.length > 96
      ? `${state.currentDisplayText.slice(0, 94)}…`
      : state.currentDisplayText;

  return `
    <section class="desk-dispatch-card ${isArriving ? 'arriving' : 'minimized'}" aria-label="Incoming workstation dispatch">
      <div class="dispatch-top">
        <span class="dispatch-pill ${isArriving ? 'alert' : ''}">
          <span class="hit-dot ${isArriving ? 'amber pulse' : 'cyan'}"></span>
          ${isArriving ? `INCOMING ALERT ${state.messageIndex + 1}/${level.roundSize}` : `ACTIVE ALERT ${state.messageIndex + 1}/${level.roundSize} · MINIMIZED`}
        </span>
        <span class="latency-text">${ch.icon} ${escapeHtml(ch.label)} · ${escapeHtml(msg.sender)}</span>
      </div>
      <p class="dispatch-snippet">“${escapeHtml(preview)}”</p>
      <div class="dispatch-actions">
        <button type="button" id="dispatch-open-laptop-btn" class="btn-primary" style="margin-top:0;padding:0.5rem 0.95rem;font-size:0.84rem;">
          💻 ${isArriving ? 'Open on Laptop' : 'Resume on Laptop'} <span class="key-hint">Enter</span>
        </button>
        <button type="button" id="dispatch-phone-btn" class="btn-chip" style="padding:0.48rem 0.78rem;">
          📱 Caller-ID Check
        </button>
        <button type="button" id="dispatch-lamp-btn" class="btn-chip" style="padding:0.48rem 0.78rem;">
          💡 Lamp · Settings
        </button>
      </div>
    </section>
  `;
}

function renderDeskOpeningOverlay() {
  if (!state.deskOpeningActive) return '';
  const level = getCurrentMission();
  const charUrl = resolveAssetUrl('assets/character-analyst.jpg');
  return `
    <section class="desk-opening-overlay" id="desk-opening-overlay" aria-label="Cris workstation arrival sequence">
      <div class="desk-opening-card">
        <div class="uth-row-between">
          <div style="display:flex;align-items:center;gap:0.65rem;">
            <img src="${charUrl}" alt="Cris" class="campaign-cris-thumb" />
            <div>
              <span class="level-tag">CASE ${level.id < 10 ? `0${level.id}` : level.id} · STATION BOOT</span>
              <h3 style="margin:0.12rem 0 0;font-size:1rem;">${escapeHtml(level.title)} — ${escapeHtml(level.personaName)}</h3>
            </div>
          </div>
          <button type="button" id="skip-desk-entry-btn" class="btn-chip">Skip Entry ⏭</button>
        </div>
        <div class="desk-opening-viewport">
          ${renderAnalystRigSvg('desk-open-rig')}
        </div>
        <div class="desk-opening-footer">
          <span id="desk-opening-status" style="font-size:0.82rem;color:#bae6fd;">${escapeHtml(state.deskOpeningLine)}</span>
          <span class="pill">Seated Analyst Rig · Live</span>
        </div>
      </div>
    </section>
  `;
}

function renderInspectorWindow() {
  if (state.deskOpeningActive || !state.inspectorOpen || state.casePhase === 'arriving' || !state.currentMessage) return '';
  const level = getCurrentMission();
  const secLimit = getEffectiveSecondsPerMessage(level);
  const msg = state.currentMessage;
  const ch = CHANNEL_META[msg.channel] || CHANNEL_META.sms;
  const locked = Boolean(state.feedback);
  const scanDisabled =
    state.scanning || state.scansLeft <= 0 || locked || state.modelStatus === 'error';
  const indicators = analyzeMessageIndicators(msg, state.currentDisplayText);

  const missionRibbon = level.isBoss
    ? (() => {
        const st = getBossStageForSlot(state.messageIndex);
        return `<div class="boss-stage-banner"><strong>🔥 ${escapeHtml(st.label)}</strong><span>${escapeHtml(st.brief)}</span></div>`;
      })()
    : level.type === 'speed'
      ? `<div class="boss-stage-banner" style="background:rgba(30,27,75,0.72);border-color:rgba(125,211,252,0.55);color:#bae6fd;"><strong>⚡ TIME PRESSURE (${secLimit}s/alert)</strong><span>Triage fast before scams trap ${escapeHtml(level.personaName.split(' ')[0])}.</span></div>`
      : level.type === 'evidence'
        ? `<div class="boss-stage-banner" style="background:rgba(12,32,46,0.72);border-color:rgba(56,189,248,0.55);color:#bae6fd;"><strong>🔎 EVIDENCE HUNT</strong><span>Notebook Clues: ${state.roundEvidenceLog.length} / ${level.evidenceTarget || 4} target (+15 pts/clue)</span></div>`
        : level.type === 'multi_channel'
          ? `<div class="boss-stage-banner" style="background:rgba(28,16,52,0.72);border-color:rgba(167,139,250,0.55);color:#ddd6fe;"><strong>📡 MULTI-CHANNEL INVESTIGATION</strong><span>Cross-check SMS, Chat &amp; Email headers before deciding.</span></div>`
          : level.type === 'identity_verification'
            ? `<div class="boss-stage-banner" style="background:rgba(38,26,8,0.75);border-color:rgba(251,191,36,0.6);color:#fde68a;"><strong>🪪 IDENTITY VERIFICATION</strong><span>${state.identityCheckedBonusGiven ? '✓ Sender identity audited (+20 pts earned)' : 'Run Inspect Sender on each alert for +20 pts bonus'}</span></div>`
            : level.type === 'protection'
              ? `<div class="boss-stage-banner" style="background:rgba(8,36,30,0.75);border-color:rgba(52,211,153,0.55);color:#a7f3d0;"><strong>🛡️ MULTI-CITIZEN PROTECTION</strong><span>Guarding ${escapeHtml(level.personaName)}${level.secondaryCitizenName ? ` &amp; ${escapeHtml(level.secondaryCitizenName)}` : ''}</span></div>`
              : level.type === 'network_investigation'
                ? `<div class="boss-stage-banner" style="background:rgba(18,22,48,0.78);border-color:rgba(99,102,241,0.65);color:#c7d2fe;"><strong>🕸️ NETWORK INVESTIGATION</strong><span>Linked Threat Patterns: ${state.networkLinkedCategories.length} (${escapeHtml(state.networkLinkedCategories.slice(0, 3).join(', ') || 'Inspect to link')})</span></div>`
                : '';

  const timerTrack = state.timerEnabled
    ? `<div class="terminal-timer-track" aria-hidden="true">
        <div id="timer-fill" class="terminal-timer-fill ${state.secondsLeft <= 6 ? 'urgent' : ''}" style="width:${Math.round((state.secondsLeft / secLimit) * 100)}%"></div>
      </div>`
    : '';

  const flagButtons = RED_FLAGS.map((flag, i) => {
    const active = state.selectedFlags.includes(flag);
    return `
      <button
        type="button"
        class="flag-chip ${active ? 'is-tagged' : ''}"
        data-flag="${escapeHtml(flag)}"
        aria-pressed="${active ? 'true' : 'false'}"
        ${locked ? 'disabled' : ''}
      >
        <span class="flag-led" aria-hidden="true"></span>
        <span class="flag-label">${escapeHtml(flag)}</span>
        <span class="key-hint">${i + 1}</span>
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
    const discoveredCards = state.currentClues
      .filter((c) => state.currentCluesFoundIds.includes(c.id))
      .map(
        (c) => `
          <div class="evidence-clue-card ${c.severity}">
            <div><strong>${escapeHtml(c.label)}</strong> · <code>${escapeHtml(c.detail)}</code></div>
            <div class="evidence-clue-why">${escapeHtml(c.whyItMatters)}</div>
          </div>
        `,
      )
      .join('');

    forensicHtml = `<div class="forensic-drawer">${senderBlock}${linksBlock}${discoveredCards}</div>`;
  }

  let stampHtml = '';
  let feedbackHtml = '';
  const lastChoice = locked ? state.roundHistory[state.roundHistory.length - 1]?.choice : null;
  if (state.feedback) {
    const fb = state.feedback;
    const isLast = state.savings <= 0 || state.messageIndex + 1 >= level.roundSize;
    const truthFlags = msg.flags.length ? msg.flags.join(', ') : 'None (Legitimate)';
    const stampText =
      fb.outcome === 'correct'
        ? msg.is_scam
          ? 'BLOCKED · FRAUD'
          : 'CLEARED · SAFE'
        : fb.outcome === 'missed_scam'
          ? `BREACH · ${formatRupees(fb.savingsDelta)}`
          : 'FALSE ALARM';
    const stampTone = fb.verdictCorrect ? 'ok' : fb.outcome === 'false_alarm' ? 'warn' : 'bad';
    stampHtml = `<div class="stamp-row"><div class="verdict-stamp ${stampTone} ${state.animateStamp ? 'animate-stamp' : ''}" aria-hidden="true"><span>${stampText}</span></div></div>`;

    const happyQuote = HAPPY_QUOTES[state.messageIndex % HAPPY_QUOTES.length];
    const happyBlock = fb.verdictCorrect
      ? renderHappyCitizenSvg(level.personaName, happyQuote, false)
      : '';

    feedbackHtml = `
      <div class="feedback-card ${fb.outcome}" role="status" aria-live="polite">
        ${happyBlock}
        <div class="feedback-head">
          <div class="feedback-title-wrap">
            <span class="feedback-kicker">${fb.verdictCorrect ? 'CASE FILED · VERIFIED' : fb.outcome === 'missed_scam' ? 'CITIZEN BREACH' : 'DISPATCH DISRUPTION'}</span>
            <h3>${escapeHtml(fb.headline)}</h3>
          </div>
          <span class="feedback-pts ${fb.pointsDelta > 0 ? 'pos' : fb.pointsDelta < 0 ? 'neg' : ''}">${fb.pointsDelta >= 0 ? `+${fb.pointsDelta}` : fb.pointsDelta} PTS</span>
        </div>
        <p class="feedback-sub">${escapeHtml(fb.subtext)}</p>
        <div class="feedback-meta-grid">
          <div class="feedback-meta-cell">
            <span>CLASSIFICATION</span>
            <strong>${escapeHtml(FAMILY_LABELS[msg.family] || msg.family)}</strong>
          </div>
          <div class="feedback-meta-cell">
            <span>RED FLAGS</span>
            <strong>${escapeHtml(truthFlags)}</strong>
          </div>
        </div>
        <p class="feedback-reason">${escapeHtml(msg.reason)}</p>
        <button type="button" id="next-msg-btn" class="btn-next-dispatch">
          <span>${isLast ? 'CLOSE CASE FILE →' : 'NEXT INCOMING DISPATCH →'}</span>
          <span class="key-hint">Enter</span>
        </button>
      </div>
    `;
  }

  return `
    <section class="desk-inspector ${state.scanning ? 'scanning' : ''} ${state.animateNewMsg ? 'animate-in' : ''}" aria-label="Active message on workstation">
      ${missionRibbon}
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
          <button
            type="button"
            id="inline-sender-badge"
            class="sender-id sender-clickable ${state.inspectedSender ? 'pinned' : ''}"
            title="Click sender ID to inspect & pin header evidence"
          >
            ${state.inspectedSender ? '📌 ' : '🔎 '}${escapeHtml(msg.sender)}
          </button>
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
        <p class="inline-clue-hint">💡 Click the sender header or underlined links/numbers/phrases directly inside the message to pin clues, or open <strong>📖 Directory</strong> to cross-check.</p>
      </div>

      <div class="investigate-row">
        <button type="button" id="inspect-sender-btn" class="btn-investigate ${state.inspectedSender ? 'active' : ''}">
          🔎 Inspect Sender
        </button>
        <button type="button" id="inspect-links-btn" class="btn-investigate ${state.inspectedLinks ? 'active' : ''}">
          🔗 Inspect Links
        </button>
        <button type="button" id="toggle-directory-btn" class="btn-investigate ${state.showDirectory ? 'active' : ''}">
          📖 Verified Directory
        </button>
        <button type="button" id="scan-btn" class="btn-investigate" ${scanDisabled ? 'disabled' : ''}>
          🔍 AI Scan [A] (${state.scansLeft})
        </button>
      </div>

      ${forensicHtml}

      <div class="flags-section">
        <div class="flags-header-row">
          <span class="flags-title">EVIDENCE TAGS · OPTIONAL BONUS</span>
          <span class="flags-counter ${state.selectedFlags.length > 0 ? 'has-tags' : ''}">${state.selectedFlags.length} / 2 TAGGED</span>
        </div>
        <div class="flags-grid">${flagButtons}</div>
      </div>

      <div class="verdict-console" role="group" aria-label="Final clearance stamp decision">
        <div class="verdict-console-head">
          <span>CLEARANCE STAMP · CHOOSE VERDICT</span>
          <span class="verdict-console-keys">KEYS [S] / [F]</span>
        </div>
        <div class="verdict-row">
          <button
            type="button"
            id="btn-safe"
            class="btn-verdict btn-safe ${lastChoice === 'safe' ? 'is-stamped' : lastChoice ? 'is-dimmed' : ''}"
            ${locked ? 'disabled' : ''}
          >
            <span class="stamp-pad-frame">
              <span class="stamp-pad-top">
                <span class="stamp-seal safe" aria-hidden="true">✓</span>
                <span class="key-cap">S</span>
              </span>
              <span class="stamp-pad-title">CLEAR · SAFE</span>
              <span class="stamp-pad-sub">Release genuine alert</span>
            </span>
          </button>

          <button
            type="button"
            id="btn-scam"
            class="btn-verdict btn-scam ${lastChoice === 'scam' ? 'is-stamped' : lastChoice ? 'is-dimmed' : ''}"
            ${locked ? 'disabled' : ''}
          >
            <span class="stamp-pad-frame">
              <span class="stamp-pad-top">
                <span class="stamp-seal scam" aria-hidden="true">✕</span>
                <span class="key-cap">F</span>
              </span>
              <span class="stamp-pad-title">BLOCK · FRAUD</span>
              <span class="stamp-pad-sub">Quarantine &amp; warn citizen</span>
            </span>
          </button>
        </div>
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

  const isUncertain = (riskPct >= 35 && riskPct <= 68) || state.mutationIntensity >= 0.45;
  const uncertaintyBanner = isUncertain
    ? `<div class="ai-uncertainty-note">⚠️ <strong>AI Uncertainty:</strong> ${riskPct >= 35 && riskPct <= 68 ? 'Borderline model confidence' : `High obfuscation active (m=${state.mutationIntensity.toFixed(2)})`} — inspect sender &amp; links yourself.</div>`
    : '';

  return `
    <aside class="ai-holo-card" aria-live="polite" aria-label="On-device AI scan readout">
      <div class="scan-head">
        <span class="risk-badge ${riskClass}">${riskIcon} Model Estimate: ${riskPct}% Risk · ${escapeHtml(predLabel)}</span>
        <span class="latency-text">${out.latencyMs.toFixed(2)} ms · ${engineTag}</span>
      </div>
      <div class="word-pills">
        ${scamPills || '<span class="word-pill">No high-sensitivity scam tokens</span>'}
        ${safePills}
      </div>
      ${uncertaintyBanner}
      <p style="margin:0.4rem 0 0;font-size:0.71rem;color:var(--muted);">
        Token sensitivity via ${out.batchSize} leave-one-word-out runs on-device (approximate classifier shift, not causal proof). Use Rule-Based Forensics &amp; your judgment to decide.
      </p>
    </aside>
  `;
}

function renderDirectoryDrawer() {
  if (!state.showDirectory || state.deskOpeningActive || state.screen !== 'play') return '';
  const q = String(state.directoryFilter || '').trim().toLowerCase();
  const filtered = OFFICIAL_DIRECTORY.filter((entry) => {
    if (!q) return true;
    return (
      entry.name.toLowerCase().includes(q) ||
      entry.category.toLowerCase().includes(q) ||
      entry.smsHeaders.some((h) => h.toLowerCase().includes(q)) ||
      entry.officialEmails.some((e) => e.toLowerCase().includes(q))
    );
  });

  const check = state.directoryCheckResult;
  const checkBanner = check
    ? `<div class="dir-check-banner ${check.severity}" role="status" aria-live="polite">
        <strong>${check.status === 'mismatch' ? '⚠️ ' : check.status === 'verified' ? '✅ ' : 'ℹ️ '}${escapeHtml(check.headline)}</strong>
        <p>${escapeHtml(check.detail)}</p>
      </div>`
    : `<p class="dir-intro">Compare the active alert's sender, URLs &amp; phone numbers against official registered records below. Click <strong>⇄ Check</strong> on the claimed institution.</p>`;

  const rowsHtml = filtered
    .map((entry) => {
      const isChecked = check && check.entryId === entry.id;
      return `
        <div class="dir-entry ${isChecked ? `checked-${check.severity}` : ''}">
          <div class="dir-entry-head">
            <div>
              <strong>${escapeHtml(entry.name)}</strong>
              <span class="dir-cat">${escapeHtml(entry.category)}</span>
            </div>
            <button type="button" class="btn-chip dir-check-btn" data-dir-check="${entry.id}">
              ⇄ Check
            </button>
          </div>
          <div class="dir-meta">
            <span><strong>SMS:</strong> <code>${escapeHtml(entry.smsHeaders.join(', '))}</code></span>
            <span><strong>Helpline:</strong> <code>${escapeHtml(entry.officialHelplines.join(', '))}</code></span>
          </div>
          <div class="dir-meta">
            <span><strong>Email:</strong> <code>${escapeHtml(entry.officialEmails[0])}</code></span>
          </div>
          <p class="dir-policy">${escapeHtml(entry.policy)}</p>
        </div>
      `;
    })
    .join('');

  return `
    <aside class="directory-drawer" aria-label="Official verified institution directory">
      <div class="uth-row-between" style="margin-bottom:0.45rem;">
        <div>
          <span class="level-tag">CIPHER DESK · RULEBOOK</span>
          <h3 style="margin:0.1rem 0 0;font-size:0.96rem;">📖 Official Verified Directory</h3>
        </div>
        <button type="button" id="close-directory-btn" class="btn-chip" style="padding:0.2rem 0.5rem;">✕</button>
      </div>

      <input
        type="search"
        id="directory-search-input"
        class="dir-search"
        placeholder="Filter bank, UPI, courier, header..."
        value="${escapeHtml(state.directoryFilter)}"
        aria-label="Filter official directory"
      />

      ${checkBanner}

      <div class="dir-list">
        ${rowsHtml || '<p class="dir-intro">No matching institutions found.</p>'}
      </div>
    </aside>
  `;
}

function renderNotebookModal() {
  if (!state.showNotebook) return '';
  const cluesHtml = state.roundEvidenceLog.length
    ? state.roundEvidenceLog
        .slice()
        .reverse()
        .map(
          (c) => `
            <div class="evidence-clue-card ${c.severity}">
              <div style="display:flex;justify-content:space-between;gap:0.5rem;">
                <strong>[Alert ${c.messageIndex}] ${escapeHtml(c.label)}</strong>
                <span class="pill">${escapeHtml(c.category)}</span>
              </div>
              <div style="margin-top:0.16rem;"><code>${escapeHtml(c.detail)}</code></div>
              <div class="evidence-clue-why">${escapeHtml(c.whyItMatters)}</div>
            </div>
          `,
        )
        .join('')
    : '<p style="color:var(--muted);font-size:0.86rem;">No clues logged yet. Click <strong>🔎 Inspect Sender</strong> or <strong>🔗 Inspect Links &amp; Triggers</strong> inside the Laptop to collect forensic evidence.</p>';

  return `
    <div class="modal-backdrop" id="notebook-backdrop" role="dialog" aria-modal="true" aria-label="Evidence notebook">
      <div class="dossier-modal">
        <div class="uth-row-between">
          <div>
            <span class="level-tag">Cipher Desk · Case Notes</span>
            <h2 style="margin:0.15rem 0 0;font-size:1.15rem;">📓 Evidence Notebook (${state.roundEvidenceLog.length} Clues)</h2>
          </div>
          <button type="button" id="close-notebook-btn" class="btn-chip">✕ Close (Esc)</button>
        </div>
        <div style="margin-top:0.65rem;">${cluesHtml}</div>
      </div>
    </div>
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
    moodText = state.feedback.verdictCorrect ? 'SAVED!' : 'ALERT!';
  } else if (state.inspectorOpen) {
    moodText = 'ANALYZING';
  }

  return `
    <aside class="char-reaction-dock ${moodClass}" aria-label="Cris live analyst status">
      <div class="char-portrait-wrap">
        <img src="${charUrl}" alt="Cris at Cipher Desk" class="char-portrait-img" />
        <span class="char-scan-beam" aria-hidden="true"></span>
        <span class="char-status-chip">${moodText}</span>
      </div>
      <div style="min-width:0;flex:1;">
        <span class="char-dock-name">Cris · Cipher Desk</span>
        <p class="char-dock-line">${escapeHtml(state.analystLine)}</p>
      </div>
    </aside>
  `;
}

function renderPhoneModal() {
  if (!state.showPhoneModal || !state.currentMessage) return '';
  const msg = state.currentMessage;
  const ch = CHANNEL_META[msg.channel] || CHANNEL_META.sms;
  const ind = analyzeMessageIndicators(msg, state.currentDisplayText);
  const isPhoneChannel = msg.channel !== 'email';

  return `
    <div class="modal-backdrop" id="phone-backdrop" role="dialog" aria-modal="true" aria-label="Desk phone caller-ID interceptor">
      <div class="dossier-modal">
        <div class="uth-row-between">
          <div>
            <span class="level-tag">📱 Desk Phone · Caller-ID &amp; SMS/Chat Interceptor</span>
            <h2 style="margin:0.15rem 0 0;font-size:1.15rem;">${ch.icon} ${escapeHtml(ch.label)} Intercept — <code>${escapeHtml(msg.sender)}</code></h2>
          </div>
          <button type="button" id="close-phone-btn" class="btn-chip">✕ Close (Esc)</button>
        </div>

        <div class="settings-card" style="margin:0.75rem 0;">
          <p style="margin:0 0 0.45rem;font-size:0.84rem;">
            <strong>Carrier / Header Check:</strong> ${escapeHtml(ind.senderVerdict)}
          </p>
          <p style="margin:0 0 0.45rem;font-size:0.82rem;color:var(--muted);">
            ${isPhoneChannel ? 'Intercepted directly on citizen mobile channel.' : 'Mirrored from Email alert — check domain carefully.'}
            ${ind.phones.length ? ` · Callback numbers in body: <code>${escapeHtml(ind.phones.join(', '))}</code>` : ''}
          </p>
          <div class="msg-bubble" style="margin:0.5rem 0 0;">
            <p class="msg-body" style="font-size:0.88rem;">${escapeHtml(state.currentDisplayText)}</p>
          </div>
        </div>

        <div style="display:flex;gap:0.55rem;flex-wrap:wrap;">
          <button type="button" id="phone-sender-btn" class="btn-investigate ${state.inspectedSender ? 'active' : ''}">
            🔎 Run Sender Identity Check
          </button>
          <button type="button" id="phone-open-laptop-btn" class="btn-primary" style="margin-top:0;">
            💻 Open Full Laptop Inspector →
          </button>
        </div>
      </div>
    </div>
  `;
}

function renderKeyboardModal() {
  if (!state.showKeyboardModal || !state.currentMessage) return '';
  const locked = Boolean(state.feedback);
  const scanDisabled =
    state.scanning || state.scansLeft <= 0 || locked || state.modelStatus === 'error';

  return `
    <div class="modal-backdrop" id="keyboard-backdrop" role="dialog" aria-modal="true" aria-label="Wireless keyboard shortcut console">
      <div class="dossier-modal">
        <div class="uth-row-between">
          <div>
            <span class="level-tag">⌨️ Wireless Keyboard · Triage Shortcut Console</span>
            <h2 style="margin:0.15rem 0 0;font-size:1.15rem;">Rapid Analyst Hotkeys &amp; Telemetry</h2>
          </div>
          <button type="button" id="close-keyboard-btn" class="btn-chip">✕ Close (Esc)</button>
        </div>

        <div class="settings-grid" style="margin:0.75rem 0;">
          <div class="settings-card">
            <h4>Workstation Hotkeys</h4>
            <ul class="learn-list" style="font-size:0.82rem;">
              <li><span class="key-hint">S</span> — Approve message as <strong>SAFE</strong></li>
              <li><span class="key-hint">F</span> — Flag message as <strong>SCAM</strong></li>
              <li><span class="key-hint">1–6</span> — Toggle up to 2 Red Flag tags</li>
              <li><span class="key-hint">A</span> — Run On-Device AI Co-pilot Scan</li>
              <li><span class="key-hint">P</span> / <span class="key-hint">Esc</span> — Pause or close active panel</li>
            </ul>
          </div>
          <div class="settings-card">
            <h4>Adaptive Adversary Telemetry</h4>
            <p style="margin:0 0 0.45rem;font-size:0.82rem;color:var(--muted);">
              Mutation Intensity: <strong>m = ${state.mutationIntensity.toFixed(2)}</strong>
              (${state.currentMutations.length ? escapeHtml(state.currentMutations.join(', ')) : 'Clean text'})
            </p>
            <p style="margin:0;font-size:0.8rem;color:var(--muted);">
              Higher obfuscation lowers AI confidence so human inspection of sender headers and links remains decisive.
            </p>
          </div>
        </div>

        <div style="display:flex;gap:0.5rem;flex-wrap:wrap;">
          <button type="button" id="kbd-sender-btn" class="btn-investigate">🔎 Inspect Sender</button>
          <button type="button" id="kbd-links-btn" class="btn-investigate">🔗 Inspect Links</button>
          <button type="button" id="kbd-scan-btn" class="btn-investigate" ${scanDisabled ? 'disabled' : ''}>
            🔍 Run AI Scan (${state.scansLeft})
          </button>
        </div>
      </div>
    </div>
  `;
}

function renderDossierModal() {
  if (!state.showDossier) return '';
  const level = getCurrentMission();
  const avatar = level.personaAvatar || PERSONA_AVATARS[(level.id - 1) % PERSONA_AVATARS.length] || '🛡️';
  const pct = Math.max(0, Math.round((state.savings / level.startingSavings) * 100));

  return `
    <div class="modal-backdrop" id="dossier-backdrop" role="dialog" aria-modal="true" aria-label="Citizen case dossier">
      <div class="dossier-modal">
        <div class="uth-row-between">
          <div>
            <span class="level-tag">Case File ${level.id < 10 ? `0${level.id}` : level.id} · World ${level.worldId || 1}</span>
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
  const level = getCurrentMission();
  const total = state.roundHistory.length;
  const correct = state.roundHistory.filter((r) => r.result.verdictCorrect).length;
  const missedScams = state.roundHistory.filter((r) => r.result.outcome === 'missed_scam').length;
  const falseAlarms = state.roundHistory.filter((r) => r.result.outcome === 'false_alarm').length;
  const accPct = total > 0 ? Math.round((correct / total) * 100) : 0;
  const survived = state.savings > 0;
  const nextUnlocked = isLevelUnlocked(state.save, level.id + 1);
  const numLabel = level.id < 10 ? `0${level.id}` : `${level.id}`;
  const nextNumLabel = level.id + 1 < 10 ? `0${level.id + 1}` : `${level.id + 1}`;

  const run = state.lastRunResult;
  const starCount = run?.starEval?.stars ?? 0;
  const qualityLabel = run?.starEval?.qualityLabel || (survived ? 'Completed' : 'Savings Depleted');
  const starReasons = run?.starEval?.reasons || [];
  const starsHtml = [1, 2, 3]
    .map(
      (n) =>
        `<span class="result-star ${n <= starCount ? `earned s${n}` : ''}" aria-hidden="true">${n <= starCount ? '★' : '☆'}</span>`,
    )
    .join('');

  const celebrationHtml = survived
    ? renderHappyCitizenSvg(
        level.personaName,
        `Thank you! My ${formatRupees(state.savings)} savings are completely safe!`,
        true,
      )
    : '';

  const unlockNumStr = run?.newlyUnlockedLevelId
    ? run.newlyUnlockedLevelId < 10
      ? `0${run.newlyUnlockedLevelId}`
      : `${run.newlyUnlockedLevelId}`
    : '';
  const unlockBannerHtml = run?.newlyUnlockedLevelId
    ? `<div class="unlock-banner">🔓 <strong>Case ${unlockNumStr} Unlocked</strong> on your Campaign Map!</div>`
    : '';

  const achBannerHtml =
    run?.newAchievements && run.newAchievements.length > 0
      ? `<div class="unlock-banner" style="border-color:rgba(251,191,36,0.65);background:rgba(38,26,8,0.65);color:#fde68a;">🏆 <strong>Achievement${run.newAchievements.length > 1 ? 's' : ''} Unlocked:</strong> ${run.newAchievements.map((a) => `${a.icon} ${escapeHtml(a.title)}`).join(' · ')}</div>`
      : '';

  const secondaryHtml = run?.secondaryEval
    ? `<div class="consequence-box" style="border-color:${run.secondaryEval.achieved ? 'rgba(52,211,153,0.6)' : 'var(--border)'};background:${run.secondaryEval.achieved ? 'rgba(10,38,30,0.68)' : 'var(--surface-2)'};">
        <strong>${run.secondaryEval.achieved ? `✓ Bonus Objective Complete (+${run.secondaryEval.bonusPoints} pts)` : '○ Bonus Objective Not Met'}:</strong>
        ${escapeHtml(run.secondaryEval.label)} <span style="color:var(--muted);">(${escapeHtml(run.secondaryEval.detail)})</span>
      </div>`
    : '';

  const recoveryHtml = run?.recoveredCitizenName
    ? `<div class="unlock-banner" style="border-color:rgba(56,189,248,0.6);background:rgba(8,30,52,0.7);color:#bae6fd;">🤝 <strong>Trust Restored:</strong> Containing this ring recovered <strong>${escapeHtml(run.recoveredCitizenName)}</strong>’s confidence (+30% Citizen Trust).</div>`
    : '';

  return `
    <section class="summary-overlay" aria-label="Case results">
      <div class="uth-row-between">
        <div>
          <span class="level-tag">Case ${numLabel} Results · ${escapeHtml(qualityLabel)}</span>
          <h2 style="margin:0.18rem 0 0;">${survived ? `🎉 ${escapeHtml(level.personaName)} Protected!` : `💸 ${escapeHtml(level.personaName)}'s Savings Hit ₹0`}</h2>
        </div>
        ${
          run?.rankInfo
            ? `<span class="pill">${run.rankInfo.rank.badge} ${escapeHtml(run.rankInfo.rank.title)}</span>`
            : ''
        }
      </div>

      <div class="results-stars-row" aria-label="Earned ${starCount} of 3 stars">
        ${starsHtml}
        <span style="font-size:0.86rem;color:var(--muted);">${starReasons.map((r) => escapeHtml(r)).join(' ')}</span>
      </div>

      ${unlockBannerHtml}
      ${achBannerHtml}
      ${recoveryHtml}
      ${celebrationHtml}
      ${secondaryHtml}

      <div class="consequence-box">
        <strong>Citizen Story Consequence:</strong>
        ${escapeHtml(starCount >= 1 ? level.consequenceProtected : level.consequenceCompromised)}
      </div>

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
          <span class="val">${state.roundEvidenceLog.length}</span>
          <span class="lbl">Clues Discovered</span>
        </div>
        <div class="stat-box">
          <span class="val">${missedScams} / ${falseAlarms}</span>
          <span class="lbl">Missed / False Alarms</span>
        </div>
      </div>

      ${renderLearnCard(level)}

      <div style="display:flex;gap:0.65rem;flex-wrap:wrap;margin-top:1rem;">
        <button type="button" id="level-end-map-btn" class="btn-primary">🗺️ Campaign Map</button>
        ${
          nextUnlocked
            ? `<button type="button" id="next-level-btn" class="btn-primary">▶ Next Case: Briefing ${nextNumLabel}</button>`
            : ''
        }
        <button type="button" id="replay-level-btn" class="btn-chip" style="padding:0.65rem 1rem;font-size:0.86rem;">
          ↻ Replay Case ${numLabel}
        </button>
        <button type="button" id="view-report-btn" class="btn-chip" style="padding:0.65rem 1rem;font-size:0.86rem;">
          🏅 Skill Report
        </button>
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
          ← Return to Campaign Map
        </button>
      </div>
    </div>
  `;
}

function renderSettingsModal() {
  if (!state.showSettings) return '';
  const audio = getAudioSettings();
  const worldStart = (Math.max(1, state.selectedWorldId) - 1) * LEVELS_PER_WORLD + 1;
  const levelButtons = Array.from({ length: LEVELS_PER_WORLD }, (_, offset) => {
    const lvId = worldStart + offset;
    const lv = getLevelPreview(state.save, lvId);
    const unlocked = isLevelUnlocked(state.save, lvId);
    const numStr = lvId < 10 ? `0${lvId}` : `${lvId}`;
    return `
      <button type="button" class="btn-chip ${lvId === state.currentLevelId && state.screen === 'play' ? 'active' : ''}" data-level-id="${lvId}" ${unlocked ? '' : 'disabled title="Complete previous case to unlock"'}>
        ${unlocked ? 'Case' : '🔒'} ${numStr}: ${escapeHtml(lv.personaName.split(' ')[0])}
      </button>
    `;
  }).join('');

  const uthHtml = renderUnderTheHoodPanel({
    scorer,
    benchmarks: state.benchmarks,
    benchmarksError: state.benchmarksError,
    onCloseButton: false,
  });

  const resetControlHtml = state.confirmResetCampaign
    ? `
      <div style="display:flex;gap:0.4rem;flex-wrap:wrap;align-items:center;margin-top:0.55rem;">
        <span style="font-size:0.76rem;color:#fecdd3;">Erase stars &amp; unlocks?</span>
        <button type="button" id="reset-campaign-confirm-btn" class="btn-chip" style="border-color:var(--danger);color:#fecdd3;">Yes, Reset</button>
        <button type="button" id="reset-campaign-cancel-btn" class="btn-chip">Cancel</button>
      </div>
    `
    : `<button type="button" id="reset-campaign-ask-btn" class="btn-chip" style="border-color:rgba(251,113,133,0.45);color:#fecdd3;">🗑 Reset Campaign Progress</button>`;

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
            <h4>Audio, Timer &amp; Accessibility</h4>
            <label class="toggle-label" style="margin-bottom:0.42rem;">
              <span>🔊 Sound Effects (SFX)</span>
              <input type="checkbox" id="sfx-toggle" ${audio.sfxEnabled && !state.soundMuted ? 'checked' : ''} />
            </label>
            <label class="toggle-label" style="margin-bottom:0.42rem;">
              <span>🎧 Ambient Night Desk</span>
              <input type="checkbox" id="ambient-audio-toggle" ${audio.ambientEnabled && !state.soundMuted ? 'checked' : ''} />
            </label>
            <label class="toggle-label" style="margin-bottom:0.42rem;">
              <span>🎚 Master Volume (${Math.round(audio.volume * 100)}%)</span>
              <input type="range" id="volume-slider" class="range-slider" min="0" max="100" value="${Math.round(audio.volume * 100)}" />
            </label>
            <label class="toggle-label" style="margin-bottom:0.42rem;">
              <span>⏱ Per-Alert Timer</span>
              <input type="checkbox" id="timer-toggle" ${state.timerEnabled ? 'checked' : ''} />
            </label>
            <label class="toggle-label">
              <span>✨ Reduced Motion</span>
              <input type="checkbox" id="reduced-motion-toggle" ${state.reducedMotion ? 'checked' : ''} />
            </label>
          </div>

          <div class="settings-card">
            <h4>Campaign &amp; Navigation</h4>
            <div class="level-tabs">${levelButtons}</div>
            <div style="display:flex;gap:0.45rem;flex-wrap:wrap;margin-top:0.65rem;">
              <button type="button" id="settings-menu-btn" class="btn-chip">🏠 Main Menu</button>
              <button type="button" id="settings-map-btn" class="btn-chip">🗺️ Campaign Map</button>
              <button type="button" id="settings-intro-btn" class="btn-chip">🎬 Replay Story Intro</button>
              ${
                state.allHistory.length > 0
                  ? `<button type="button" id="settings-report-btn" class="btn-chip">🏅 Skill Report</button>`
                  : ''
              }
            </div>
            <div style="margin-top:0.5rem;">${resetControlHtml}</div>
          </div>
        </div>

        ${uthHtml}
      </div>
    </div>
  `;
}

function renderPauseModal() {
  if (
    !state.paused ||
    state.screen !== 'play' ||
    state.showSettings ||
    state.showDossier ||
    state.showNotebook ||
    state.showKeyboardModal ||
    state.showPhoneModal
  ) {
    return '';
  }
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
          <button type="button" id="pause-map-btn" class="btn-chip" style="padding:0.62rem;">🗺️ Return to Campaign Map</button>
          <button type="button" id="pause-settings-btn" class="btn-chip" style="padding:0.62rem;">⚙ Settings &amp; Intel Benchmarks</button>
          <button type="button" id="pause-restart-btn" class="btn-chip" style="padding:0.62rem;">↻ Restart Case ${state.currentLevelId < 10 ? `0${state.currentLevelId}` : state.currentLevelId}</button>
          <button type="button" id="pause-intro-btn" class="btn-chip" style="padding:0.62rem;">🎬 Replay Story Intro</button>
        </div>
      </div>
    </div>
  `;
}

function bindEvents() {
  // Black screen -> immediate cinematic intro (+ corner audio mute)
  document.getElementById('black-mute-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    state.soundMuted = !state.soundMuted;
    setMuted(state.soundMuted);
    render();
  });
  document.getElementById('black-entry')?.addEventListener('click', beginFromBlackScreen);

  // Desk Opening Skip
  document.getElementById('skip-desk-entry-btn')?.addEventListener('click', () => {
    playKeyTap();
    finishDeskOpeningSequence();
  });

  // Main Menu Hub events
  document.getElementById('menu-continue-btn')?.addEventListener('click', () => {
    playKeyTap();
    openMissionBriefing(Math.max(1, state.save.unlockedLevel || 1));
  });
  document.getElementById('menu-map-btn')?.addEventListener('click', () => {
    playKeyTap();
    openCampaignMap();
  });
  document.getElementById('menu-profile-btn')?.addEventListener('click', () => {
    playPaper();
    state.showProfileModal = true;
    render();
  });
  document.getElementById('menu-settings-btn')?.addEventListener('click', () => {
    playLampClick();
    state.showSettings = true;
    render();
  });
  document.getElementById('menu-intro-btn')?.addEventListener('click', launchCinematicIntro);
  document.getElementById('menu-report-btn')?.addEventListener('click', () => {
    state.screen = 'skill_report';
    render();
  });

  // Campaign Map & Mission Briefing events
  document.getElementById('map-menu-btn')?.addEventListener('click', () => {
    playKeyTap();
    openMainMenu();
  });
  document.querySelectorAll('[data-world]').forEach((btn) => {
    btn.addEventListener('click', () => {
      playKeyTap();
      const wid = Number(btn.getAttribute('data-world'));
      state.selectedWorldId = wid;
      state.selectedLevelId = (wid - 1) * LEVELS_PER_WORLD + 1;
      state.mapNotice = '';
      render();
    });
  });
  document.querySelectorAll('[data-map-level]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lvId = Number(btn.getAttribute('data-map-level'));
      state.selectedLevelId = lvId;
      const numStr = lvId < 10 ? `0${lvId}` : `${lvId}`;
      const prevStr = lvId - 1 < 10 ? `0${lvId - 1}` : `${lvId - 1}`;
      if (!isLevelUnlocked(state.save, lvId)) {
        state.mapNotice = `Case ${numStr} is locked. Clear Case ${prevStr} with at least 1★ to unlock it.`;
        playWrong();
      } else {
        state.mapNotice = '';
        playKeyTap();
      }
      render();
    });
  });
  document.getElementById('map-open-briefing-btn')?.addEventListener('click', () => {
    openMissionBriefing(state.selectedLevelId);
  });
  document.getElementById('map-return-w1-btn')?.addEventListener('click', () => {
    playKeyTap();
    state.selectedWorldId = 1;
    render();
  });
  document.getElementById('map-profile-btn')?.addEventListener('click', () => {
    playPaper();
    state.showProfileModal = true;
    render();
  });
  document.getElementById('close-profile-btn')?.addEventListener('click', () => {
    state.showProfileModal = false;
    render();
  });
  document.getElementById('profile-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'profile-backdrop') {
      state.showProfileModal = false;
      render();
    }
  });
  document.getElementById('map-settings-btn')?.addEventListener('click', () => {
    playLampClick();
    state.showSettings = true;
    render();
  });
  document.getElementById('map-intro-btn')?.addEventListener('click', launchCinematicIntro);
  document.getElementById('map-report-btn')?.addEventListener('click', () => {
    state.screen = 'skill_report';
    render();
  });

  // Mission Briefing
  document.getElementById('briefing-back-btn')?.addEventListener('click', () => {
    playKeyTap();
    openCampaignMap(state.selectedLevelId);
  });
  document.getElementById('briefing-start-btn')?.addEventListener('click', () => {
    playKeyTap();
    startLevel(state.selectedLevelId);
  });

  // Topbar controls
  document.getElementById('hud-map-btn')?.addEventListener('click', () => {
    playKeyTap();
    openCampaignMap(state.currentLevelId);
  });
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
  const openEvidenceNotebook = () => {
    playPaper();
    state.showNotebook = true;
    render();
  };
  const toggleDirectoryRulebook = () => {
    playPaper();
    state.showDirectory = !state.showDirectory;
    if (state.showDirectory && state.casePhase === 'arriving') {
      state.casePhase = 'inspecting';
      state.inspectorOpen = true;
      state.messageShownAt = performance.now();
      startTimer();
    }
    render();
  };
  const openDeskPhone = () => {
    playPhoneBuzz();
    if (state.casePhase === 'arriving') {
      state.casePhase = 'inspecting';
      state.messageShownAt = performance.now();
      startTimer();
    }
    state.showPhoneModal = true;
    render();
  };
  const openKeyboardConsole = () => {
    playKeyTap();
    state.showKeyboardModal = true;
    render();
  };
  document.getElementById('hit-lamp-btn')?.addEventListener('click', openLampSettings);
  document.getElementById('mob-lamp-btn')?.addEventListener('click', openLampSettings);
  document.getElementById('hit-laptop-btn')?.addEventListener('click', handleLaptopClick);
  document.getElementById('mob-laptop-btn')?.addEventListener('click', handleLaptopClick);
  document.getElementById('dispatch-open-laptop-btn')?.addEventListener('click', () => {
    if (state.casePhase === 'arriving') openIncomingAlert();
    else {
      state.inspectorOpen = true;
      playKeyTap();
      render();
    }
  });
  document.getElementById('dispatch-phone-btn')?.addEventListener('click', openDeskPhone);
  document.getElementById('dispatch-lamp-btn')?.addEventListener('click', openLampSettings);
  document.getElementById('hit-mouse-btn')?.addEventListener('click', runCoPilotScan);
  document.getElementById('mob-mouse-btn')?.addEventListener('click', runCoPilotScan);
  document.getElementById('scan-btn')?.addEventListener('click', runCoPilotScan);
  document.getElementById('hit-phone-btn')?.addEventListener('click', openDeskPhone);
  document.getElementById('mob-phone-btn')?.addEventListener('click', openDeskPhone);
  document.getElementById('hit-keyboard-btn')?.addEventListener('click', openKeyboardConsole);
  document.getElementById('mob-keyboard-btn')?.addEventListener('click', openKeyboardConsole);
  document.getElementById('hit-dossier-btn')?.addEventListener('click', openCitizenDossier);
  document.getElementById('mob-dossier-btn')?.addEventListener('click', openCitizenDossier);
  document.getElementById('hit-notebook-btn')?.addEventListener('click', openEvidenceNotebook);
  document.getElementById('mob-notebook-btn')?.addEventListener('click', openEvidenceNotebook);
  document.getElementById('hit-directory-btn')?.addEventListener('click', toggleDirectoryRulebook);
  document.getElementById('mob-directory-btn')?.addEventListener('click', toggleDirectoryRulebook);
  document.getElementById('toggle-directory-btn')?.addEventListener('click', toggleDirectoryRulebook);
  document.getElementById('close-directory-btn')?.addEventListener('click', () => {
    state.showDirectory = false;
    render();
  });
  document.getElementById('directory-search-input')?.addEventListener('input', (e) => {
    const pos = e.target.selectionStart;
    state.directoryFilter = e.target.value;
    render();
    const nextInput = document.getElementById('directory-search-input');
    if (nextInput) {
      nextInput.focus();
      if (typeof pos === 'number') nextInput.setSelectionRange(pos, pos);
    }
  });
  document.querySelectorAll('[data-dir-check]').forEach((btn) => {
    btn.addEventListener('click', () => {
      runDirectoryCrossCheck(btn.getAttribute('data-dir-check'));
    });
  });

  // Clickable inline evidence directly inside sender header & message body
  document.getElementById('inline-sender-badge')?.addEventListener('click', () => {
    discoverEvidence('sender');
  });
  document.querySelectorAll('[data-inline-span]').forEach((btn) => {
    btn.addEventListener('click', () => {
      inspectInlineSpan(
        btn.getAttribute('data-inline-kind'),
        btn.getAttribute('data-inline-span'),
      );
    });
  });

  // Desk Phone & Wireless Keyboard modals
  document.getElementById('close-phone-btn')?.addEventListener('click', () => {
    state.showPhoneModal = false;
    render();
  });
  document.getElementById('phone-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'phone-backdrop') {
      state.showPhoneModal = false;
      render();
    }
  });
  document.getElementById('phone-sender-btn')?.addEventListener('click', () => {
    state.showPhoneModal = false;
    state.inspectorOpen = true;
    discoverEvidence('sender');
  });
  document.getElementById('phone-open-laptop-btn')?.addEventListener('click', () => {
    state.showPhoneModal = false;
    state.inspectorOpen = true;
    playKeyTap();
    render();
  });
  document.getElementById('close-keyboard-btn')?.addEventListener('click', () => {
    state.showKeyboardModal = false;
    render();
  });
  document.getElementById('keyboard-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'keyboard-backdrop') {
      state.showKeyboardModal = false;
      render();
    }
  });
  document.getElementById('kbd-sender-btn')?.addEventListener('click', () => {
    state.showKeyboardModal = false;
    if (state.casePhase === 'arriving') {
      state.casePhase = 'inspecting';
      state.messageShownAt = performance.now();
      startTimer();
    }
    state.inspectorOpen = true;
    discoverEvidence('sender');
  });
  document.getElementById('kbd-links-btn')?.addEventListener('click', () => {
    state.showKeyboardModal = false;
    if (state.casePhase === 'arriving') {
      state.casePhase = 'inspecting';
      state.messageShownAt = performance.now();
      startTimer();
    }
    state.inspectorOpen = true;
    discoverEvidence('links');
  });
  document.getElementById('kbd-scan-btn')?.addEventListener('click', () => {
    state.showKeyboardModal = false;
    runCoPilotScan();
  });

  document.getElementById('minimize-inspector-btn')?.addEventListener('click', () => {
    playKeyTap();
    state.inspectorOpen = false;
    state.analystLine = `Laptop minimized — click the Laptop (or Resume banner) to finish Alert ${state.messageIndex + 1}, or click the Lamp for Settings.`;
    render();
  });

  // Active Evidence Discovery
  document.getElementById('inspect-sender-btn')?.addEventListener('click', () => {
    discoverEvidence('sender');
  });
  document.getElementById('inspect-links-btn')?.addEventListener('click', () => {
    discoverEvidence('links');
  });

  // Dossier & Notebook modals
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
  document.getElementById('close-notebook-btn')?.addEventListener('click', () => {
    state.showNotebook = false;
    render();
  });
  document.getElementById('notebook-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'notebook-backdrop') {
      state.showNotebook = false;
      render();
    }
  });

  // Pause modal
  document.getElementById('resume-btn')?.addEventListener('click', () => {
    state.paused = false;
    render();
  });
  document.getElementById('pause-map-btn')?.addEventListener('click', () => {
    openCampaignMap(state.currentLevelId);
  });
  document.getElementById('pause-settings-btn')?.addEventListener('click', () => {
    state.paused = false;
    state.showSettings = true;
    render();
  });
  document.getElementById('pause-restart-btn')?.addEventListener('click', () => {
    startLevel(state.currentLevelId);
  });
  document.getElementById('pause-intro-btn')?.addEventListener('click', launchCinematicIntro);

  // Settings modal
  document.getElementById('close-settings-btn')?.addEventListener('click', () => {
    state.showSettings = false;
    state.confirmResetCampaign = false;
    render();
  });
  document.getElementById('settings-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'settings-backdrop') {
      state.showSettings = false;
      state.confirmResetCampaign = false;
      render();
    }
  });
  document.getElementById('sfx-toggle')?.addEventListener('change', (e) => {
    const sfxEnabled = e.target.checked;
    if (sfxEnabled) state.soundMuted = false;
    state.save.settings.sfxEnabled = sfxEnabled;
    setAudioSettings({ sfxEnabled });
    saveProgress(state.save);
    render();
  });
  document.getElementById('ambient-audio-toggle')?.addEventListener('change', (e) => {
    const ambientEnabled = e.target.checked;
    if (ambientEnabled) state.soundMuted = false;
    state.save.settings.ambientEnabled = ambientEnabled;
    setAudioSettings({ ambientEnabled });
    saveProgress(state.save);
    render();
  });
  document.getElementById('volume-slider')?.addEventListener('input', (e) => {
    const volume = Number(e.target.value) / 100;
    state.save.settings.volume = volume;
    setAudioSettings({ volume });
    saveProgress(state.save);
  });
  document.getElementById('timer-toggle')?.addEventListener('change', (e) => {
    state.timerEnabled = e.target.checked;
    state.save.settings.timerEnabled = state.timerEnabled;
    saveProgress(state.save);
    if (state.timerEnabled && state.screen === 'play' && state.casePhase === 'inspecting') {
      startTimer();
    } else {
      stopTimer();
    }
    render();
  });
  document.getElementById('reduced-motion-toggle')?.addEventListener('change', (e) => {
    state.reducedMotion = e.target.checked;
    state.save.settings.reducedMotion = state.reducedMotion;
    document.documentElement.classList.toggle('reduced-motion', state.reducedMotion);
    saveProgress(state.save);
    render();
  });
  document.getElementById('settings-menu-btn')?.addEventListener('click', () => {
    openMainMenu();
  });
  document.getElementById('settings-map-btn')?.addEventListener('click', () => {
    openCampaignMap(state.selectedLevelId);
  });
  document.getElementById('settings-report-btn')?.addEventListener('click', () => {
    stopTimer();
    state.showSettings = false;
    state.screen = 'skill_report';
    render();
  });
  document.getElementById('settings-intro-btn')?.addEventListener('click', launchCinematicIntro);
  document.getElementById('reset-campaign-ask-btn')?.addEventListener('click', () => {
    state.confirmResetCampaign = true;
    render();
  });
  document.getElementById('reset-campaign-cancel-btn')?.addEventListener('click', () => {
    state.confirmResetCampaign = false;
    render();
  });
  document.getElementById('reset-campaign-confirm-btn')?.addEventListener('click', () => {
    state.save = resetCampaignData(state.save);
    state.confirmResetCampaign = false;
    state.showSettings = false;
    openCampaignMap(1);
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

  document.querySelectorAll('[data-level-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lvId = Number(btn.getAttribute('data-level-id'));
      if (isLevelUnlocked(state.save, lvId)) {
        startLevel(lvId);
      }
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
  document.getElementById('level-end-map-btn')?.addEventListener('click', () => {
    openCampaignMap(state.newlyUnlockedLevelId || state.currentLevelId);
  });
  document.getElementById('next-level-btn')?.addEventListener('click', () => {
    openMissionBriefing(state.currentLevelId + 1);
  });
  document.getElementById('replay-level-btn')?.addEventListener('click', () => startLevel(state.currentLevelId));
  document.getElementById('view-report-btn')?.addEventListener('click', () => {
    state.screen = 'skill_report';
    render();
  });
  document.getElementById('replay-all-btn')?.addEventListener('click', resetShiftAndStart);
  document.getElementById('back-to-desk-btn')?.addEventListener('click', () => openCampaignMap());
}

function render() {
  const root = document.getElementById('app');

  if (state.screen === 'black') {
    destroyDeskRigs();
    root.innerHTML = renderBlackScreen();
    bindEvents();
    return;
  }

  if (state.screen === 'intro') {
    destroyDeskRigs();
    if (!document.getElementById('cine-stage')) {
      launchCinematicIntro();
    }
    return;
  }

  const settingsHtml = renderSettingsModal();

  if (state.screen === 'menu') {
    destroyDeskRigs();
    const activeEngineLabel =
      scorer.engine === 'openvino' && scorer.localServer.available
        ? 'Local OpenVINO CPU'
        : 'On-Device Browser WASM';
    root.innerHTML = `
      ${renderMainMenuHtml({
        save: state.save,
        hasSessionHistory: state.allHistory.length > 0,
        activeEngineLabel,
        showProfileModal: state.showProfileModal,
        profileModalHtml: renderProfileModalHtml(state.save),
      })}
      ${settingsHtml}
    `;
    bindEvents();
    return;
  }

  if (state.screen === 'map') {
    destroyDeskRigs();
    root.innerHTML = `
      ${renderCampaignMapHtml({
        save: state.save,
        bank: MESSAGE_BANK,
        selectedWorldId: state.selectedWorldId,
        selectedLevelId: state.selectedLevelId,
        newlyUnlockedLevelId: state.newlyUnlockedLevelId,
        mapNotice: state.mapNotice,
        showProfileModal: state.showProfileModal,
        hasSessionHistory: state.allHistory.length > 0,
      })}
      ${settingsHtml}
    `;
    bindEvents();
    const activeNode =
      document.querySelector('#map-scroll-viewport .map-node.selected') ||
      document.querySelector('#map-scroll-viewport .map-node.frontier');
    if (activeNode && typeof activeNode.scrollIntoView === 'function') {
      activeNode.scrollIntoView({
        behavior: state.reducedMotion ? 'auto' : 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
    return;
  }

  if (state.screen === 'briefing') {
    destroyDeskRigs();
    const mission = getOrCreateMission(state.save, state.selectedLevelId || 1, MESSAGE_BANK);
    root.innerHTML = `
      ${renderMissionBriefingHtml({
        mission,
        save: state.save,
        chosenStance: state.chosenStance,
      })}
      ${settingsHtml}
    `;
    bindEvents();
    return;
  }

  const dossierHtml = renderDossierModal();
  const notebookHtml = renderNotebookModal();
  const phoneHtml = renderPhoneModal();
  const keyboardHtml = renderKeyboardModal();
  const pauseHtml = renderPauseModal();

  let stageBody = '';
  let openingOverlayHtml = '';
  if (state.screen === 'play') {
    stageBody = `
      ${renderCoordPlaneHitsHtml()}
      ${renderDeskHotspots()}
      ${renderDeskDispatchBeacon()}
      ${renderDirectoryDrawer()}
      ${renderInspectorWindow()}
      ${renderAiHoloReadout()}
      ${renderCharacterReactionDock()}
    `;
    openingOverlayHtml = renderDeskOpeningOverlay();
  } else if (state.screen === 'level_end') {
    stageBody = renderLevelEndOverlay();
  } else {
    stageBody = renderSkillReportOverlay();
  }

  root.innerHTML = `
    <div class="desk-world ${state.deskJustEntered ? 'desk-enter' : ''}">
      <div class="desk-world-bg" aria-hidden="true">
        ${renderDeskBgHtml()}
      </div>
      <div class="desk-light-overlay" aria-hidden="true"></div>
      <a class="skip-link" href="#desk-stage">Skip to Desk</a>
      ${renderSlimTopbar()}
      <main id="desk-stage" class="desk-stage-area">${stageBody}</main>
      ${openingOverlayHtml}
      ${dossierHtml}
      ${notebookHtml}
      ${phoneHtml}
      ${keyboardHtml}
      ${pauseHtml}
      ${settingsHtml}
    </div>
  `;

  if (state.screen === 'play') {
    if (state.deskOpeningActive && document.getElementById('desk-open-rig-svg')) {
      if (!openingRigCtrl || openingRigCtrl.destroyed) {
        openingRigCtrl = new AnalystRigController('desk-open-rig', {
          reducedMotion: state.reducedMotion,
        });
        openingRigCtrl.playOpeningSequence(
          () => finishDeskOpeningSequence(),
          (line) => {
            state.deskOpeningLine = line;
            const statusEl = document.getElementById('desk-opening-status');
            if (statusEl) statusEl.textContent = line;
          },
        );
      }
    }
  } else {
    destroyDeskRigs();
  }

  bindEvents();
  state.deskJustEntered = false;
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
      state.confirmResetCampaign = false;
      render();
      return;
    }
    if (state.showProfileModal) {
      e.preventDefault();
      state.showProfileModal = false;
      render();
      return;
    }
    if (state.showDossier) {
      e.preventDefault();
      state.showDossier = false;
      render();
      return;
    }
    if (state.showNotebook) {
      e.preventDefault();
      state.showNotebook = false;
      render();
      return;
    }
    if (state.showDirectory) {
      e.preventDefault();
      state.showDirectory = false;
      render();
      return;
    }
    if (state.showPhoneModal) {
      e.preventDefault();
      state.showPhoneModal = false;
      render();
      return;
    }
    if (state.showKeyboardModal) {
      e.preventDefault();
      state.showKeyboardModal = false;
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
  if (
    state.showSettings ||
    state.showDossier ||
    state.showNotebook ||
    state.showPhoneModal ||
    state.showKeyboardModal ||
    state.showProfileModal
  ) {
    return;
  }

  if (state.screen === 'menu') {
    if (e.key === 'Enter') {
      e.preventDefault();
      openMissionBriefing(Math.max(1, state.save.unlockedLevel || 1));
    }
    return;
  }

  if (state.screen === 'black') {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      beginFromBlackScreen();
    } else if (e.key.toLowerCase() === 'm') {
      e.preventDefault();
      state.soundMuted = !state.soundMuted;
      setMuted(state.soundMuted);
      render();
    }
    return;
  }

  // Persistent cinematic stage manages its own keydown listener while active
  if (state.screen === 'intro') return;

  if (state.screen === 'map' && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    openMissionBriefing(state.selectedLevelId);
    return;
  }

  if (state.screen === 'briefing') {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      startLevel(state.selectedLevelId);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      openCampaignMap(state.selectedLevelId);
    }
    return;
  }

  if (state.screen === 'play' && state.deskOpeningActive) {
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
      e.preventDefault();
      finishDeskOpeningSequence();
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
  const s = state.save.settings;
  setAudioSettings({
    sfxEnabled: s.sfxEnabled,
    ambientEnabled: s.ambientEnabled,
    volume: s.volume,
  });
  document.documentElement.classList.toggle('reduced-motion', Boolean(s.reducedMotion));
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
    } catch (err) {
      console.warn('OpenVINO warmup failed; keeping engine telemetry:', err);
      state.latencyStats = scorer.getLatencyStats('openvino');
    }
    if (state.screen !== 'black' && state.screen !== 'intro') render();
    scorer.init().catch((err) => {
      console.warn('Background WASM init note:', err);
    });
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
  if (state.screen !== 'black' && state.screen !== 'intro') render();
}

boot();
