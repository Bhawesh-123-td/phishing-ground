/**
 * Three-star evaluation rubric, 7 Analyst Ranks, and Achievements engine.
 * Careful investigation is rewarded; speed is never required for 3 stars.
 */

export const ANALYST_RANKS = [
  { id: 1, title: 'Trainee', minStars: 0, badge: '🪪' },
  { id: 2, title: 'Junior Analyst', minStars: 2, badge: '🛡️' },
  { id: 3, title: 'Security Analyst', minStars: 5, badge: '🔎' },
  { id: 4, title: 'Senior Analyst', minStars: 8, badge: '⚡' },
  { id: 5, title: 'Threat Hunter', minStars: 11, badge: '🎯' },
  { id: 6, title: 'Cybersecurity Specialist', minStars: 13, badge: '🧠' },
  { id: 7, title: 'Chief Security Officer', minStars: 15, badge: '👑' },
];

export const ACHIEVEMENTS = [
  {
    id: 'first_case',
    icon: '🪪',
    title: 'First Shift Cleared',
    desc: 'Complete any Cipher Desk mission with at least 1 star.',
  },
  {
    id: 'evidence_hunter',
    icon: '🔎',
    title: 'Evidence Collector',
    desc: 'Discover 10 or more forensic clues through sender & link inspection.',
  },
  {
    id: 'three_star',
    icon: '⭐',
    title: 'Three-Star Analyst',
    desc: 'Earn a 3-star rating through high accuracy and thorough evidence.',
  },
  {
    id: 'citizen_protector',
    icon: '🛡️',
    title: 'Zero Scams Slipped',
    desc: 'Finish a mission with 0 missed scams.',
  },
  {
    id: 'ai_skeptic',
    icon: '🧠',
    title: 'Critical Thinker',
    desc: 'Win a level while mutated scams are active (m >= 0.30).',
  },
  {
    id: 'perfect_shift',
    icon: '💎',
    title: 'Flawless Triage',
    desc: 'Achieve 100% decision accuracy across a full 10-alert shift.',
  },
  {
    id: 'world1_clear',
    icon: '🏆',
    title: 'First Contact Victor',
    desc: 'Complete all 10 cases in World 1: First Contact.',
  },
];

export function computeMissionStars({
  survived,
  correctCount,
  totalCount,
  missedScams,
  evidenceDiscovered = 0,
  flagRecall = 0,
}) {
  const accuracy = totalCount > 0 ? correctCount / totalCount : 0;

  if (!survived || accuracy < 0.6) {
    return {
      stars: 0,
      accuracy,
      qualityLabel: !survived ? 'Savings Depleted' : 'Needs Review',
      reasons: [
        !survived
          ? 'Citizen savings dropped to zero—replay case to protect them.'
          : `Reach at least 60% accuracy (scored ${Math.round(accuracy * 100)}%) to earn 1★ and unlock the next case.`,
      ],
    };
  }

  let stars = 1;
  const reasons = ['1★ Correct triage threshold met and citizen protected.'];

  const goodEvidence = evidenceDiscovered >= 2 || flagRecall >= 0.35;
  if (accuracy >= 0.75 && goodEvidence) {
    stars = 2;
    reasons.push(
      `2★ Strong accuracy (${Math.round(accuracy * 100)}%) with solid evidence & flag detection.`,
    );
  }

  const thoroughEvidence = evidenceDiscovered >= 4 || flagRecall >= 0.6;
  if (accuracy >= 0.9 && missedScams === 0 && thoroughEvidence) {
    stars = 3;
    reasons.push(
      `3★ Mastery: ${Math.round(accuracy * 100)}% accuracy, 0 missed scams, and thorough forensic inspection.`,
    );
  }

  const qualityLabel =
    stars === 3
      ? 'Excellent Investigation'
      : stars === 2
        ? 'Good Investigation'
        : 'Passable Defense';

  return { stars, accuracy, qualityLabel, reasons };
}

export function computeAnalystRank(totalStars) {
  let current = ANALYST_RANKS[0];
  let idx = 0;
  for (let i = 0; i < ANALYST_RANKS.length; i += 1) {
    if (totalStars >= ANALYST_RANKS[i].minStars) {
      current = ANALYST_RANKS[i];
      idx = i;
    }
  }
  const nextRank = idx + 1 < ANALYST_RANKS.length ? ANALYST_RANKS[idx + 1] : null;
  const starsToNext = nextRank ? Math.max(0, nextRank.minStars - totalStars) : 0;
  return {
    rank: current,
    rankIndex: idx,
    nextRank,
    starsToNext,
  };
}

export function evaluateNewAchievements(save, runSummary) {
  const already = new Set(save.achievements || []);
  const unlockedNow = [];
  const unlock = (id) => {
    if (already.has(id)) return;
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    if (def) {
      already.add(id);
      unlockedNow.push(def);
    }
  };

  if (runSummary.stars >= 1) {
    unlock('first_case');
  }
  if ((save.totalEvidenceFound || 0) >= 10) {
    unlock('evidence_hunter');
  }
  if (runSummary.stars === 3) {
    unlock('three_star');
  }
  if (runSummary.survived && runSummary.missedScams === 0) {
    unlock('citizen_protector');
  }
  if (runSummary.stars >= 1 && (runSummary.peakMutation || 0) >= 0.3) {
    unlock('ai_skeptic');
  }
  if (runSummary.totalCount >= 10 && runSummary.correctCount === runSummary.totalCount) {
    unlock('perfect_shift');
  }

  const completedAllWorld1 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].every(
    (id) => (save.levels?.[id]?.bestStars || 0) >= 1,
  );
  if (completedAllWorld1) {
    unlock('world1_clear');
  }

  return unlockedNow;
}
