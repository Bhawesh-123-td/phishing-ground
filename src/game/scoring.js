/**
 * Pure scoring and round-evaluation helpers for Suraksha Desk.
 */

export function streakMultiplier(streak) {
  if (streak <= 0) return 1.0;
  return Math.min(2.5, 1.0 + Math.floor(streak / 2) * 0.25);
}

export function evaluateAnswer({ message, choice, selectedFlags, level, streak, timedBonusOk }) {
  const choseScam = choice === 'scam';
  const verdictCorrect = choseScam === message.is_scam;

  const truthFlags = new Set(message.flags || []);
  const matchedFlags = selectedFlags.filter((f) => truthFlags.has(f));

  if (verdictCorrect) {
    const nextStreak = streak + 1;
    const mult = streakMultiplier(nextStreak);
    let flagBonus = 0;
    if (message.is_scam) {
      flagBonus = matchedFlags.length * 30;
    } else if (selectedFlags.length === 0) {
      flagBonus = 30;
    }
    const speedBonus = timedBonusOk ? 20 : 0;
    const points = Math.round((100 + flagBonus + speedBonus) * mult);

    return {
      outcome: 'correct',
      verdictCorrect: true,
      pointsDelta: points,
      savingsDelta: 0,
      nextStreak,
      multiplier: mult,
      matchedFlags,
      headline: message.is_scam ? 'Scam Blocked!' : 'Legitimate Message Verified!',
      subtext:
        message.is_scam && truthFlags.size > 0
          ? `Matched ${matchedFlags.length}/${Math.min(2, truthFlags.size)} key red flags (+${flagBonus} flag bonus).`
          : 'Clean call—streak intact.',
    };
  }

  if (message.is_scam && !choseScam) {
    return {
      outcome: 'missed_scam',
      verdictCorrect: false,
      pointsDelta: 0,
      savingsDelta: -level.scamPenalty,
      nextStreak: 0,
      multiplier: 1.0,
      matchedFlags: [],
      headline: 'Missed Scam — Citizen Lost Savings!',
      subtext: `Marking this scam SAFE cost ${formatRupees(level.scamPenalty)} from ${level.personaName}'s savings.`,
    };
  }

  // !message.is_scam && choseScam
  return {
    outcome: 'false_alarm',
    verdictCorrect: false,
    pointsDelta: -50,
    savingsDelta: -level.falseAlarmPenalty,
    nextStreak: 0,
    multiplier: 1.0,
    matchedFlags: [],
    headline: 'Important Message Missed!',
    subtext: `Flagging a legitimate alert disrupted ${level.personaName} (-${formatRupees(level.falseAlarmPenalty)} penalty).`,
  };
}

export function formatRupees(amount) {
  const abs = Math.abs(Math.round(amount));
  const formatted = abs.toLocaleString('en-IN');
  return amount < 0 ? `-₹${formatted}` : `₹${formatted}`;
}
