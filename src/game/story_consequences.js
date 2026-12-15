/**
 * Recurring Citizen Consequence & Story Continuity Engine.
 * Tracks citizen trust and injects follow-up narrative callbacks when earlier
 * citizens were compromised or protected.
 */

export function buildRecurringStoryCallback(save, levelNumber, mission) {
  const trustMap = save?.citizenTrust || {};
  const entries = Object.entries(trustMap)
    .map(([name, info]) => ({ name, ...info }))
    .filter((e) => Number(e.lastLevelId || 0) < levelNumber);

  // Highest priority: an earlier compromised citizen returns as a follow-up threat echo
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
      headline: `Recurring Consequence · ${victim.name} (Case ${lvStr})`,
      text: `After ${victim.name}'s account was compromised in Case ${lvStr}, the same ring reused stolen contact info to target ${mission.personaName}. Inspect sender origins closely to contain the fallout.`,
    };
  }

  // Otherwise highlight high-trust protected allies sharing safety tips
  const allies = entries
    .filter((e) => e.status === 'protected' && (e.trust || 0) >= 75)
    .sort((a, b) => (b.trust || 0) - (a.trust || 0));

  if (allies.length > 0) {
    const ally = allies[0];
    return {
      hasCallback: true,
      tone: 'ally',
      affectedCitizen: ally.name,
      headline: `Trusted Ally · ${ally.name} (Trust ${ally.trust}%)`,
      text: `${ally.name} forwarded Cipher Desk warnings to their local network, giving ${mission.personaName} early heads-up on suspicious senders.`,
    };
  }

  return {
    hasCallback: false,
    tone: 'neutral',
    affectedCitizen: null,
    headline: 'Fresh Night Shift',
    text: 'Every citizen you protect strengthens citywide trust across upcoming districts.',
  };
}
