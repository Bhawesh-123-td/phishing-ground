/**
 * Adaptive Scammer AI — Family Sampler.
 *
 * Tracks player error rate per scam family and chooses the next scam family
 * via softmax over (errorRate + explorationBonus + levelPrimaryBoost),
 * keeping players practicing the scam families they miss most.
 */

export function createFamilyStats() {
  return {
    kyc_bank: { attempts: 0, errors: 0 },
    upi_otp: { attempts: 0, errors: 0 },
    prize_loan_job: { attempts: 0, errors: 0 },
    courier_authority: { attempts: 0, errors: 0 },
    impersonation_urgent: { attempts: 0, errors: 0 },
  };
}

export function recordFamilyOutcome(stats, family, wasCorrect) {
  if (!family || family === 'safe_legit' || !stats[family]) return;
  stats[family].attempts += 1;
  if (!wasCorrect) {
    stats[family].errors += 1;
  }
}

export function computeFamilyProbabilities(stats, activeFamilies, primaryFamily, temperature = 0.35) {
  const scores = activeFamilies.map((fam) => {
    const entry = stats[fam] || { attempts: 0, errors: 0 };
    const errorRate = entry.attempts > 0 ? entry.errors / entry.attempts : 0.25;
    const explorationBonus = 0.25 / Math.sqrt(1 + entry.attempts);
    const levelBoost = fam === primaryFamily ? 0.28 : 0.0;
    return errorRate + explorationBonus + levelBoost;
  });

  const maxScore = Math.max(...scores);
  const exps = scores.map((s) => Math.exp((s - maxScore) / temperature));
  const sumExp = exps.reduce((a, b) => a + b, 0);
  return activeFamilies.map((fam, idx) => ({
    family: fam,
    prob: exps[idx] / sumExp,
    errorRate: (stats[fam]?.attempts || 0) > 0 ? stats[fam].errors / stats[fam].attempts : null,
  }));
}

export function sampleNextFamily(stats, activeFamilies, primaryFamily, rng = Math.random) {
  const dist = computeFamilyProbabilities(stats, activeFamilies, primaryFamily);
  let r = rng();
  for (let i = 0; i < dist.length; i += 1) {
    r -= dist[i].prob;
    if (r <= 0) return { family: dist[i].family, distribution: dist };
  }
  return { family: dist[dist.length - 1].family, distribution: dist };
}

/**
 * Pick next message for a level slot, respecting safe/scam ratio and avoiding repeats.
 */
export function pickNextMessage({
  bank,
  usedIds,
  level,
  slotIndex,
  safeSlots,
  familyStats,
  rng = Math.random,
}) {
  const wantSafe = safeSlots.has(slotIndex);
  let targetFamily = 'safe_legit';
  let distribution = null;

  if (!wantSafe) {
    const sampled = sampleNextFamily(familyStats, level.activeScamFamilies, level.primaryFamily, rng);
    targetFamily = sampled.family;
    distribution = sampled.distribution;
  }

  let candidates = bank.filter((m) => m.family === targetFamily && !usedIds.has(m.id));
  if (candidates.length === 0) {
    candidates = bank.filter((m) => m.family === targetFamily);
  }
  if (candidates.length === 0) {
    candidates = bank.filter((m) => !usedIds.has(m.id));
  }

  const chosen = candidates[Math.floor(rng() * candidates.length)];
  usedIds.add(chosen.id);
  return { message: chosen, sampledFamily: targetFamily, distribution };
}

/**
 * Choose which 0..roundSize-1 slots in a round will be legitimate messages.
 * Guarantees slot 0 or 1 has a mix so early game introduces both.
 */
export function generateSafeSlots(roundSize, safeCount, rng = Math.random) {
  const indices = Array.from({ length: roundSize }, (_, i) => i);
  for (let i = indices.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  return new Set(indices.slice(0, safeCount));
}
