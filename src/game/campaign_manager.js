/**
 * Campaign Manager: combines handcrafted World 1 missions (Levels 1-5) with
 * persistent procedurally generated & validated missions for Worlds 2+ (Levels 6+).
 */

import { LEVELS } from './levels.js';
import { getMissionProfile, WORLD_NODE_POSITIONS, WORLDS } from './campaign.js';
import { generateValidatedMission } from './mission_generator.js';
import { computeMissionSignature, validateMission } from './mission_validator.js';
import { isLevelUnlocked, saveProgress } from './persistence.js';

const PERSONA_AVATARS = ['👵🏽', '🧑🏽‍🎓', '👨🏽‍💼', '🛵', '👩🏽‍🏫'];

export function getWorldMeta(worldId) {
  const fixed = WORLDS.find((w) => w.id === worldId);
  if (fixed) return fixed;

  const start = (worldId - 1) * 5 + 1;
  const end = worldId * 5;
  return {
    id: worldId,
    name: `WORLD ${worldId} · ENDLESS SECTOR ${worldId - 5}`,
    shortName: `World ${worldId}: Endless ${worldId - 5}`,
    subtitle: 'Adaptive Syndicate Frontier',
    levelRange: [start, end],
    playable: true,
    isEndless: true,
    theme: 'Validated Procedural Multi-Threat Campaigns',
    topics: ['Adaptive Mutation', 'Multi-Channel', 'Evidence Triage', 'Speed Dispatch', 'Syndicate Boss'],
    accent: '#38bdf8',
  };
}

export function getVisibleWorlds(save) {
  const maxUnlockedWorld = Math.ceil((save?.unlockedLevel || 1) / 5);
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

  // Compute recent average accuracy hint across saved levels so difficulty adapts fairly
  const recs = Object.values(save?.levels || {}).filter((r) => typeof r.bestAccuracy === 'number' && r.attempts > 0);
  const avgAcc = recs.length
    ? recs.reduce((acc, r) => acc + r.bestAccuracy / 100, 0) / recs.length
    : 0.75;

  const existingSignatures = collectExistingSignatures(save);
  const { mission } = generateValidatedMission({
    levelNumber,
    bank,
    existingSignatures,
    playerAccuracyHint: avgAcc,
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
  const start = (worldId - 1) * 5 + 1;
  const result = [];
  for (let i = 0; i < 5; i += 1) {
    const levelNumber = start + i;
    const mission = getOrCreateMission(save, levelNumber, bank, storage);
    const mapPos = mission.mapPos || WORLD_NODE_POSITIONS[i];
    result.push({
      mission: { ...mission, mapPos },
      unlocked: isLevelUnlocked(save, levelNumber),
      rec: save?.levels?.[levelNumber] || {},
    });
  }
  return result;
}
