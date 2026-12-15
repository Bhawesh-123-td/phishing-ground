/**
 * Persistent localStorage save/load & migration engine (v3) for Phishing Ground.
 * Migrates v1/v2 saves seamlessly without losing stars, unlocks, or generated missions.
 */

import { evaluateNewAchievements } from './stars.js';

export const SAVE_STORAGE_KEY = 'pg_campaign_save_v1';
export const CURRENT_SAVE_VERSION = 3;

export function createDefaultSave() {
  return {
    version: CURRENT_SAVE_VERSION,
    unlockedLevel: 1,
    totalEvidenceFound: 0,
    totalAiScans: 0,
    achievements: [],
    levels: {},
    generatedMissions: {},
    playerPerformance: {
      familyAttempts: {},
      familyErrors: {},
    },
    citizenTrust: {},
    settings: {
      sfxEnabled: true,
      ambientEnabled: true,
      volume: 0.8,
      timerEnabled: true,
      reducedMotion: false,
    },
  };
}

export function migrateSave(parsed) {
  const base = createDefaultSave();
  if (!parsed || typeof parsed !== 'object') return base;

  const migrated = {
    ...base,
    ...parsed,
    version: CURRENT_SAVE_VERSION,
    unlockedLevel: Math.max(1, Number(parsed.unlockedLevel) || 1),
    totalEvidenceFound: Math.max(0, Number(parsed.totalEvidenceFound) || 0),
    totalAiScans: Math.max(0, Number(parsed.totalAiScans) || 0),
    achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
    levels: parsed.levels && typeof parsed.levels === 'object' ? parsed.levels : {},
    generatedMissions:
      parsed.generatedMissions && typeof parsed.generatedMissions === 'object'
        ? parsed.generatedMissions
        : {},
    playerPerformance: {
      familyAttempts:
        parsed.playerPerformance?.familyAttempts &&
        typeof parsed.playerPerformance.familyAttempts === 'object'
          ? { ...parsed.playerPerformance.familyAttempts }
          : {},
      familyErrors:
        parsed.playerPerformance?.familyErrors &&
        typeof parsed.playerPerformance.familyErrors === 'object'
          ? { ...parsed.playerPerformance.familyErrors }
          : {},
    },
    citizenTrust:
      parsed.citizenTrust && typeof parsed.citizenTrust === 'object'
        ? { ...parsed.citizenTrust }
        : {},
    settings: {
      ...base.settings,
      ...(parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {}),
    },
  };

  // v2 -> v3 migration: align valid generated missions to 10-levels-per-world & prune malformed entries
  const sanitizedGenerated = {};
  for (const key of Object.keys(migrated.generatedMissions)) {
    const m = migrated.generatedMissions[key];
    if (
      m &&
      typeof m === 'object' &&
      Number.isInteger(m.levelNumber) &&
      m.levelNumber >= 1 &&
      typeof m.title === 'string' &&
      m.title.trim() &&
      typeof m.personaName === 'string' &&
      m.personaName.trim() &&
      Array.isArray(m.messageIds) &&
      m.messageIds.length >= 10
    ) {
      m.worldId = Math.ceil(m.levelNumber / 10);
      m.posInWorld = ((m.levelNumber - 1) % 10) + 1;
      m.isBoss = m.posInWorld === 10;
      sanitizedGenerated[key] = m;
    }
  }
  migrated.generatedMissions = sanitizedGenerated;

  return migrated;
}

export function loadSave(storage = null) {
  const store = storage || (typeof window !== 'undefined' ? window.localStorage : null);
  const base = createDefaultSave();
  if (!store) return base;
  try {
    const raw = store.getItem(SAVE_STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    const migrated = migrateSave(parsed);
    if ((parsed?.version || 1) < CURRENT_SAVE_VERSION) {
      saveProgress(migrated, store);
    }
    return migrated;
  } catch (err) {
    console.warn('Could not load saved campaign progress; using default save:', err);
    return base;
  }
}

export function saveProgress(save, storage = null) {
  const store = storage || (typeof window !== 'undefined' ? window.localStorage : null);
  if (!store || !save) return false;
  try {
    store.setItem(SAVE_STORAGE_KEY, JSON.stringify(save));
    return true;
  } catch (err) {
    console.warn('Could not persist campaign progress:', err);
    return false;
  }
}

export function isLevelUnlocked(save, levelId) {
  return levelId >= 1 && levelId <= (save?.unlockedLevel || 1);
}

export function getTotalStars(save) {
  let total = 0;
  for (const id of Object.keys(save?.levels || {})) {
    total += Number(save.levels[id]?.bestStars || 0);
  }
  return total;
}

export function getCompletedCount(save) {
  let count = 0;
  for (const id of Object.keys(save?.levels || {})) {
    if ((save.levels[id]?.bestStars || 0) >= 1) count += 1;
  }
  return count;
}

export function recordFamilyPerformance(save, roundHistory = []) {
  if (!save.playerPerformance) {
    save.playerPerformance = { familyAttempts: {}, familyErrors: {} };
  }
  for (const entry of roundHistory) {
    const fam = entry?.message?.family;
    if (!fam || fam === 'safe_legit') continue;
    save.playerPerformance.familyAttempts[fam] =
      (save.playerPerformance.familyAttempts[fam] || 0) + 1;
    if (!entry?.result?.verdictCorrect) {
      save.playerPerformance.familyErrors[fam] =
        (save.playerPerformance.familyErrors[fam] || 0) + 1;
    }
  }
}

export function recordMissionRun(save, levelId, runSummary, storage = null) {
  const prev = save.levels[levelId] || {
    attempts: 0,
    bestStars: 0,
    bestScore: 0,
    bestAccuracy: 0,
    lastOutcome: 'unplayed',
  };

  const prevUnlocked = save.unlockedLevel || 1;
  const accuracyPct = Math.round((runSummary.accuracy || 0) * 100);
  const newOutcome =
    runSummary.stars >= 1 ? 'protected' : prev.bestStars >= 1 ? 'protected' : 'compromised';

  save.levels[levelId] = {
    attempts: prev.attempts + 1,
    bestStars: Math.max(prev.bestStars, runSummary.stars || 0),
    bestScore: Math.max(prev.bestScore, runSummary.score || 0),
    bestAccuracy: Math.max(prev.bestAccuracy, accuracyPct),
    lastOutcome: newOutcome,
  };

  save.totalEvidenceFound = (save.totalEvidenceFound || 0) + (runSummary.evidenceDiscovered || 0);
  save.totalAiScans = (save.totalAiScans || 0) + (runSummary.aiScansUsed || 0);

  if (Array.isArray(runSummary.roundHistory) && runSummary.roundHistory.length > 0) {
    recordFamilyPerformance(save, runSummary.roundHistory);
  }

  // Update recurring citizen trust, secondary partner trust & recovery ledger
  const updateCitizenTrust = (name, { won, stars, lvId, outcomeTag = null, trustBonus = null }) => {
    if (!name) return;
    if (!save.citizenTrust) save.citizenTrust = {};
    const prevRec = save.citizenTrust[name] || {};
    const prevTrust = typeof prevRec.trust === 'number' ? prevRec.trust : 65;
    const prevHistory = Array.isArray(prevRec.history) ? prevRec.history.slice(-7) : [];
    const delta =
      typeof trustBonus === 'number' ? trustBonus : won ? 15 + (stars || 0) * 5 : -25;
    const nextStatus = won ? 'protected' : 'compromised';
    save.citizenTrust[name] = {
      trust: Math.max(10, Math.min(100, prevTrust + delta)),
      status: nextStatus,
      lastLevelId: Math.max(Number(prevRec.lastLevelId || 0), lvId),
      history: [
        ...prevHistory,
        { levelId: lvId, outcome: outcomeTag || nextStatus, stars: stars || 0 },
      ],
    };
  };

  if (runSummary.citizenName) {
    updateCitizenTrust(runSummary.citizenName, {
      won: runSummary.stars >= 1,
      stars: runSummary.stars,
      lvId: levelId,
    });
  }
  if (runSummary.secondaryCitizenName) {
    updateCitizenTrust(runSummary.secondaryCitizenName, {
      won: runSummary.stars >= 1 && (runSummary.missedScams || 0) === 0,
      stars: runSummary.stars,
      lvId: levelId,
    });
  }
  if (
    runSummary.stars >= 1 &&
    runSummary.recoveredCitizenName &&
    save.citizenTrust?.[runSummary.recoveredCitizenName]?.status === 'compromised'
  ) {
    updateCitizenTrust(runSummary.recoveredCitizenName, {
      won: true,
      stars: runSummary.stars,
      lvId: levelId,
      outcomeTag: 'recovered',
      trustBonus: 30,
    });
  }

  let newlyUnlockedLevelId = null;
  if (runSummary.stars >= 1 && levelId >= prevUnlocked) {
    save.unlockedLevel = levelId + 1;
    newlyUnlockedLevelId = levelId + 1;
  }

  const newAchievements = evaluateNewAchievements(save, runSummary);
  if (newAchievements.length > 0) {
    const set = new Set(save.achievements || []);
    for (const a of newAchievements) set.add(a.id);
    save.achievements = [...set];
  }

  saveProgress(save, storage);
  return { newlyUnlockedLevelId, newAchievements };
}

export function resetCampaignData(save, storage = null) {
  const fresh = createDefaultSave();
  fresh.settings = { ...(save?.settings || fresh.settings) };
  saveProgress(fresh, storage);
  return fresh;
}
