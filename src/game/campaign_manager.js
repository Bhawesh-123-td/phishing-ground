/**
 * Campaign Manager (10 Levels Per World + Endless Sectors):
 * Combines handcrafted Levels 1–5 with persistent validated procedural missions
 * for Levels 6–10 (rest of World 1), Worlds 2–5 (11–50), and Endless Sectors (51+).
 */

import { LEVELS } from './levels.js';
import {
  getMissionProfile,
  LEVELS_PER_WORLD,
  WORLD_NODE_POSITIONS_10,
  WORLDS,
} from './campaign.js';
import { generateValidatedMission } from './mission_generator.js';
import { computeMissionSignature, validateMission } from './mission_validator.js';
import { isLevelUnlocked, saveProgress } from './persistence.js';

const PERSONA_AVATARS = ['👵🏽', '🧑🏽‍🎓', '👨🏽‍💼', '🛵', '👩🏽‍🏫'];

export function getWorldMeta(worldId) {
  const fixed = WORLDS.find((w) => w.id === worldId);
  if (fixed) return fixed;

  const start = (worldId - 1) * LEVELS_PER_WORLD + 1;
  const end = worldId * LEVELS_PER_WORLD;
  return {
    id: worldId,
    name: `WORLD ${worldId} · ENDLESS SECTOR ${worldId - 5}`,
    shortName: `World ${worldId}: Endless ${worldId - 5}`,
    subtitle: 'Adaptive Syndicate Frontier',
    intro: `Procedurally generated 10-case investigation sector adapting to your weakest scam categories.`,
    completionReward: `🏆 Sector ${worldId - 5} Mastery Seal`,
    levelRange: [start, end],
    playable: true,
    isEndless: true,
    themeClass: 'world-theme-endless',
    theme: 'Validated Procedural Multi-Threat Campaigns',
    topics: ['Adaptive Mutation', 'Multi-Channel', 'Identity Audit', 'Network Correlation', 'Syndicate Boss'],
    accent: '#38bdf8',
  };
}

export function getVisibleWorlds(save) {
  const maxUnlockedWorld = Math.ceil((save?.unlockedLevel || 1) / LEVELS_PER_WORLD);
  const count = Math.max(5, maxUnlockedWorld);
  const list = [];
  for (let w = 1; w <= count; w += 1) {
    const meta = getWorldMeta(w);
    const unlocked = (save?.unlockedLevel || 1) >= meta.levelRange[0];
    list.push({ ...meta, worldUnlocked: unlocked });
  }
  return list;
}

export function getHandcraftedMission(levelNumber) {
  const lv = LEVELS[levelNumber - 1];
  if (!lv) return null;
  const profile = getMissionProfile(lv.id);
  return {
    ...lv,
    ...profile,
    levelNumber: lv.id,
    worldId: 1,
    posInWorld: lv.id,
    personaAvatar: PERSONA_AVATARS[lv.id - 1] || '🛡️',
    source: 'handcrafted',
  };
}

export function collectExistingSignatures(save) {
  const sigs = new Set();
  for (const id of Object.keys(save?.generatedMissions || {})) {
    sigs.add(computeMissionSignature(save.generatedMissions[id]));
  }
  return sigs;
}

export function getOrCreateMission(save, levelNumber, bank, storage = null) {
  if (levelNumber <= LEVELS.length) {
    return getHandcraftedMission(levelNumber);
  }

  const bankById = new Map(bank.map((m) => [m.id, m]));
  const existing = save?.generatedMissions?.[levelNumber];
  if (existing) {
    const check = validateMission(existing, null, bankById);
    if (check.valid) {
      return existing;
    }
  }

  const recs = Object.values(save?.levels || {}).filter(
    (r) => typeof r.bestAccuracy === 'number' && r.attempts > 0,
  );
  const avgAcc = recs.length
    ? recs.reduce((acc, r) => acc + r.bestAccuracy / 100, 0) / recs.length
    : 0.75;

  const existingSignatures = collectExistingSignatures(save);
  const { mission } = generateValidatedMission({
    levelNumber,
    bank,
    existingSignatures,
    playerAccuracyHint: avgAcc,
    playerPerformance: save?.playerPerformance || null,
  });

  if (save) {
    if (!save.generatedMissions || typeof save.generatedMissions !== 'object') {
      save.generatedMissions = {};
    }
    save.generatedMissions[levelNumber] = mission;
    saveProgress(save, storage);
  }
  return mission;
}

export function getWorldLevels(save, worldId, bank, storage = null) {
  const start = (worldId - 1) * LEVELS_PER_WORLD + 1;
  const result = [];
  for (let i = 0; i < LEVELS_PER_WORLD; i += 1) {
    const levelNumber = start + i;
    const mission = getOrCreateMission(save, levelNumber, bank, storage);
    const mapPos = WORLD_NODE_POSITIONS_10[i];
    result.push({
      mission: { ...mission, mapPos },
      unlocked: isLevelUnlocked(save, levelNumber),
      rec: save?.levels?.[levelNumber] || {},
    });
  }
  return result;
}
