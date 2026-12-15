/**
 * Recurring Citizen Consequence & Story Continuity Engine.
 * Tracks citizen trust and applies BOTH narrative callbacks AND concrete
 * gameplay modifiers when earlier citizens were compromised or protected.
 */

export function buildRecurringStoryCallback(save, levelNumber, mission) {
  const trustMap = save?.citizenTrust || {};
  const entries = Object.entries(trustMap)
    .map(([name, info]) => ({ name, ...info }))
    .filter((e) => Number(e.lastLevelId || 0) < levelNumber);

  // Highest priority: an earlier compromised citizen returns as a follow-up escalation
  const compromised = entries
    .filter((e) => e.status === 'compromised')
    .sort((a, b) => (b.lastLevelId || 0) - (a.lastLevelId || 0));

  if (compromised.length > 0) {
    const victim = compromised[0];
    const lvStr = victim.lastLevelId < 10 ? `0${victim.lastLevelId}` : `${victim.lastLevelId}`;
    return {
      hasCallback: true,
      tone: 'recovery',
      affectedCitizen: victim.name,
      recoveryTargetCitizen: victim.name,
      scanDelta: 0,
      mutationDelta: 0.08,
      effectSummary: `Syndicate Escalation: +0.08 obfuscation · Win to recover ${victim.name}'s trust (+30%)`,
      headline: `Recurring Consequence · ${victim.name} (Case ${lvStr})`,
      text: `After ${victim.name}'s account was compromised in Case ${lvStr}, the same ring reused stolen contact info to target ${mission.personaName}. Inspect sender origins closely to contain the fallout and restore trust.`,
    };
  }

  // High-trust protected allies forward early scam intel -> +1 AI Scan & clearer intercepts
  const allies = entries
    .filter((e) => e.status === 'protected' && (e.trust || 0) >= 75)
    .sort((a, b) => (b.trust || 0) - (a.trust || 0));

  if (allies.length > 0) {
    const ally = allies[0];
    return {
      hasCallback: true,
      tone: 'ally',
      affectedCitizen: ally.name,
      recoveryTargetCitizen: null,
      scanDelta: 1,
      mutationDelta: -0.04,
      effectSummary: 'Ally Intel Bonus: +1 AI Scan & -0.04 starting obfuscation',
      headline: `Trusted Ally · ${ally.name} (Trust ${ally.trust}%)`,
      text: `${ally.name} forwarded Cipher Desk warnings to their local network, giving ${mission.personaName} early heads-up and unlocking an extra on-device AI Scan for this shift.`,
    };
  }

  return {
    hasCallback: false,
    tone: 'neutral',
    affectedCitizen: null,
    recoveryTargetCitizen: null,
    scanDelta: 0,
    mutationDelta: 0,
    effectSummary: 'Standard shift baseline',
    headline: 'Fresh Night Shift',
    text: 'Every citizen you protect strengthens citywide trust and earns early-warning bonuses in upcoming districts.',
  };
}
