/**
 * Persistent localStorage save/load engine for Phishing Ground campaign.
 * Survives browser refreshes cleanly and degrades gracefully if storage is restricted.
 */

import { evaluateNewAchievements } from './stars.js';

export const SAVE_STORAGE_KEY = 'pg_campaign_save_v1';

export function createDefaultSave() {
  return {
    version: 2,
    unlockedLevel: 1,
    totalEvidenceFound: 0,
    totalAiScans: 0,
    achievements: [],
    levels: {},
    generatedMissions: {},
    settings: {
      sfxEnabled: true,
      ambientEnabled: true,
      volume: 0.8,
      timerEnabled: true,
      reducedMotion: false,
    },
  };
}

export function loadSave(storage = null) {
  const store = storage || (typeof window !== 'undefined' ? window.localStorage : null);
  const base = createDefaultSave();
  if (!store) return base;
  try {
    const raw = store.getItem(SAVE_STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return base;
    return {
      ...base,
      ...parsed,
      unlockedLevel: Math.max(1, Number(parsed.unlockedLevel) || 1),
      totalEvidenceFound: Number(parsed.totalEvidenceFound) || 0,
      totalAiScans: Number(parsed.totalAiScans) || 0,
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
      levels: parsed.levels && typeof parsed.levels === 'object' ? parsed.levels : {},
      generatedMissions:
        parsed.generatedMissions && typeof parsed.generatedMissions === 'object'
          ? parsed.generatedMissions
          : {},
      settings: {
        ...base.settings,
        ...(parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {}),
      },
    };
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
