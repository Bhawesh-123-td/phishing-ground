/**
 * Strict Mission Validator for generated Phishing Ground levels.
 * Rejects incomplete metadata, duplicate missions, non-fictional URLs,
 * ambiguous/contradictory verdicts, safe messages with danger indicators,
 * scam items lacking observable forensic clues, and malformed Boss stages.
 */

import { extractMessageClues } from './evidence.js';
import { RED_FLAGS } from './levels.js';

const VALID_CHANNELS = new Set(['sms', 'whatsapp', 'email']);

export function computeMissionSignature(mission) {
  if (!mission || typeof mission !== 'object') return '';
  const ids = Array.isArray(mission.messageIds)
    ? mission.messageIds.join(',')
    : Array.isArray(mission.messages)
      ? mission.messages.map((m) => m.id).join(',')
      : '';
  return [
    mission.worldId,
    mission.levelNumber,
    String(mission.title || '').trim().toLowerCase(),
    String(mission.personaName || '').trim().toLowerCase(),
    ids,
  ].join('|');
}

export function validateMission(mission, existingSignatures = new Set(), bankById = null) {
  const errors = [];
  if (!mission || typeof mission !== 'object') {
    return { valid: false, errors: ['Mission payload is not an object'] };
  }

  const requiredStrings = [
    'title',
    'personaName',
    'personaRole',
    'storyHook',
    'vulnerability',
    'consequenceProtected',
    'consequenceCompromised',
    'type',
    'typeLabel',
    'difficultyLabel',
  ];
  for (const field of requiredStrings) {
    if (!mission[field] || typeof mission[field] !== 'string' || !mission[field].trim()) {
      errors.push(`Missing required string field: ${field}`);
    }
  }

  if (!Number.isInteger(mission.id) || mission.id < 1) {
    errors.push('Invalid mission id');
  }
  if (!Number.isInteger(mission.worldId) || mission.worldId < 1) {
    errors.push('Invalid worldId');
  }
  if (!Number.isInteger(mission.levelNumber) || mission.levelNumber < 1) {
    errors.push('Invalid levelNumber');
  }
  if (!Number.isFinite(mission.difficulty) || mission.difficulty < 1 || mission.difficulty > 4) {
    errors.push('Invalid difficulty scale');
  }

  if (
    !Array.isArray(mission.objectives) ||
    mission.objectives.length < 3 ||
    mission.objectives.some((o) => typeof o !== 'string' || !o.trim())
  ) {
    errors.push('Mission must define at least 3 non-empty objectives');
  }

  if (
    !mission.learnCard ||
    !mission.learnCard.title ||
    !Array.isArray(mission.learnCard.tips) ||
    mission.learnCard.tips.length < 3 ||
    mission.learnCard.tips.some((t) => typeof t !== 'string' || !t.trim())
  ) {
    errors.push('Mission must define a 3-tip learnCard');
  }

  if (!(mission.startingSavings > 0) || !(mission.scamPenalty > 0) || !(mission.falseAlarmPenalty > 0)) {
    errors.push('Savings and penalties must be positive numbers');
  }
  if (!(mission.scanBudget >= 1) || !(mission.secondsPerMessage >= 10)) {
    errors.push('Scan budget and per-message timer must be valid positive numbers');
  }

  // Resolve message roster
  let messages = [];
  if (Array.isArray(mission.messages) && mission.messages.length > 0) {
    messages = mission.messages;
  } else if (Array.isArray(mission.messageIds) && bankById) {
    messages = mission.messageIds.map((id) => bankById.get(id)).filter(Boolean);
  }

  if (messages.length < 10) {
    errors.push(`Mission must resolve at least 10 valid messages (got ${messages.length})`);
  }

  let safeCount = 0;
  let scamCount = 0;
  const seenMsgIds = new Set();

  for (const msg of messages) {
    if (!msg || !msg.id) {
      errors.push('Message missing id');
      continue;
    }
    if (seenMsgIds.has(msg.id)) {
      errors.push(`Duplicate message id in mission: ${msg.id}`);
    }
    seenMsgIds.add(msg.id);

    if (typeof msg.is_scam !== 'boolean') {
      errors.push(`Message ${msg.id} missing boolean is_scam`);
    }
    if (!msg.reason || typeof msg.reason !== 'string' || !msg.reason.trim()) {
      errors.push(`Message ${msg.id} missing verdict explanation`);
    }
    if (!msg.sender || !msg.text) {
      errors.push(`Message ${msg.id} missing sender or text`);
    }
    if (msg.channel && !VALID_CHANNELS.has(msg.channel)) {
      errors.push(`Message ${msg.id} has invalid channel: ${msg.channel}`);
    }

    // Check fictional URL safety
    const urls = String(msg.text || '').match(/https?:\/\/[^\s,;]+/gi) || [];
    for (const u of urls) {
      if (!u.includes('.example.invalid') && !u.includes('.example.test')) {
        errors.push(`Non-fictional URL rejected in ${msg.id}: ${u}`);
      }
    }

    // Check flags consistency & leak-free observable forensic evidence
    const flags = Array.isArray(msg.flags) ? msg.flags : [];
    for (const f of flags) {
      if (!RED_FLAGS.includes(f)) {
        errors.push(`Unknown red flag ${f} in ${msg.id}`);
      }
    }

    const clues = extractMessageClues(msg, msg.text);
    const dangerClues = clues.filter((c) => c.severity === 'danger');

    if (msg.is_scam) {
      scamCount += 1;
      if (flags.length === 0) {
        errors.push(`Scam message ${msg.id} has no red flags (ambiguous)`);
      }
      if (dangerClues.length === 0) {
        errors.push(`Scam message ${msg.id} lacks observable forensic danger clues`);
      }
    } else {
      safeCount += 1;
      if (flags.length > 0) {
        errors.push(`Contradictory safe message ${msg.id} carries scam flags`);
      }
      if (dangerClues.length > 0) {
        errors.push(
          `Contradictory safe message ${msg.id} triggers danger clues (${dangerClues.map((c) => c.label).join(', ')})`,
        );
      }
    }
  }

  if (safeCount < 2) {
    errors.push(`Mission must include >= 2 legitimate messages (got ${safeCount})`);
  }
  if (scamCount < 5) {
    errors.push(`Mission must include >= 5 scam messages (got ${scamCount})`);
  }

  // Boss missions must genuinely stage SMS -> Chat -> Email waves when channel metadata is present
  if (mission.isBoss && messages.length >= 10 && messages.every((m) => m && m.channel)) {
    const wave1HasSms = messages.slice(0, 3).some((m) => m.channel === 'sms');
    const wave2HasChat = messages.slice(3, 7).some((m) => m.channel === 'whatsapp');
    const wave3HasEmail = messages.slice(7, 10).some((m) => m.channel === 'email');
    if (!wave1HasSms || !wave2HasChat || !wave3HasEmail) {
      errors.push('Boss mission roster does not cover 3-stage SMS -> Chat -> Email channel escalation');
    }
  }

  const sig = computeMissionSignature(mission);
  if (existingSignatures && existingSignatures.has(sig)) {
    errors.push(`Duplicate mission signature: ${sig}`);
  }

  return {
    valid: errors.length === 0,
    errors,
    signature: sig,
  };
}
