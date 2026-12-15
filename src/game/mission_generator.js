/**
 * Offline Constrained Procedural Mission Generator (10 levels/world + Endless Sectors).
 *
 * Distinct from the ONNX phishing detector: deterministically builds and validates
 * new campaign missions across all 8 distinct mission types, adapting scam-family mix
 * toward the player's measured weak spots while preserving fair legitimate ratios.
 */

import { FAMILY_LABELS } from './levels.js';
import { LEVELS_PER_WORLD } from './campaign.js';
import { computeMissionSignature, validateMission } from './mission_validator.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PERSONA_POOL = [
  {
    name: 'Neha Verma',
    partner: 'Riya (Studio Co-Founder)',
    avatar: '👩🏽‍💻',
    role: 'Freelance Designer',
    bio: 'Handles client invoices and payment links late at night between project sprints.',
    vulnerability: 'Pressed by fake late-invoice notices and urgent tax portal links.',
  },
  {
    name: 'Kabir Mehta',
    partner: 'Tariq (Shift Dispatcher)',
    avatar: '👨🏽‍🔧',
    role: 'EV Fleet Supervisor',
    bio: 'Manages daily driver payouts and vendor delivery alerts across two shifts.',
    vulnerability: 'Cannot afford sudden courier freezes or vendor UPI payment holds.',
  },
  {
    name: 'Ananya Nair',
    partner: 'Dr. Menon (Clinic Lead)',
    avatar: '👩🏽‍⚕️',
    role: 'Night Clinic Nurse',
    bio: 'Checks family messages on short ward breaks where rushed taps happen easily.',
    vulnerability: 'Targeted by urgent family-impersonation and fake overtime benefit offers.',
  },
  {
    name: 'Devansh Kulkarni',
    partner: 'Pooja (Lab Partner)',
    avatar: '🧑🏽‍🔬',
    role: 'Graduate Researcher',
    bio: 'Applies for stipends and receives daily lab shipment tracking dispatches.',
    vulnerability: 'Confuses real stipend notices with fake zero-fee loan & grant traps.',
  },
  {
    name: 'Farah Siddiqui',
    partner: 'Imran (Supply Manager)',
    avatar: '👩🏽‍💼',
    role: 'Cloud Kitchen Founder',
    bio: 'Splits bulk supply bills and receives customer cashback dispute messages.',
    vulnerability: 'Spoofed support reps push QR refund traps during peak dinner orders.',
  },
  {
    name: 'Harish Nair',
    partner: 'Meena (Spouse)',
    avatar: '👴🏽',
    role: 'Retired Rail Engineer',
    bio: 'Relies on clear SMS alerts for pension updates and utility autopay bills.',
    vulnerability: 'Coerced by fake KYC cutoff threats and authority helpline callbacks.',
  },
  {
    name: 'Ira Chatterjee',
    partner: 'Samir (Sound Tech)',
    avatar: '🧑🏽‍🎨',
    role: 'Campus Radio Lead',
    bio: 'Buys secondhand audio gear online and coordinates event sponsor payouts.',
    vulnerability: 'Escrow link shorteners and prize-sponsor impersonation emails.',
  },
  {
    name: 'Siddharth Rao',
    partner: 'Deepak (Route Lead)',
    avatar: '🚚',
    role: 'Logistics Coordinator',
    bio: 'Tracks dozens of interstate parcels and SIM fleet recharges every shift.',
    vulnerability: 'Fake customs bond fees and telecom suspension threats.',
  },
];

const WORLD_THEMES = {
  1: {
    prefix: 'First Contact',
    families: ['kyc_bank', 'upi_otp', 'prize_loan_job', 'courier_authority', 'impersonation_urgent'],
    titles: [
      'Fake KYC & Bank Alerts',
      'UPI Collect & OTP Traps',
      'Prize, Loan & Job-Task Scams',
      'Courier, Customs & Authority',
      'Mid-Shift Mixed Surge',
      'Spoofed Support Audit',
      'Neighborhood Alert Relay',
      'Evidence Trail Sweep',
      'Cross-Channel Escalation',
      'First Contact Final Boss',
    ],
    learnTitle: 'Learn Card — Mastering Everyday Cyber Defense Habits',
    tips: [
      'Never share OTP, UPI PIN, ATM PIN, or CVV—legitimate services never request them to verify or refund.',
      'Check the actual sender domain and verify suspicious alerts only through the official app or saved helpline.',
      'Report suspected financial fraud promptly at cybercrime.gov.in or call national helpline 1930.',
    ],
  },
  2: {
    prefix: 'Digital Streets',
    families: ['upi_otp', 'prize_loan_job', 'impersonation_urgent'],
    titles: [
      'Hostel Refund Bait',
      'Fake Support Clue Hunt',
      'Rush-Hour QR Dispatch',
      'Cross-App Chat Relay',
      'Caller-ID Identity Check',
      'Dual-Shopkeeper Defense',
      'Linked Recruiter Ring',
      'Street Forensics Sweep',
      'Marketplace Escalation',
      'Digital Streets Final Boss',
    ],
    learnTitle: 'Learn Card — Defeating Street & Messaging Scams',
    tips: [
      'Verify marketplace buyers, recruiters, and customer care strictly inside the official app—never via forwarded chat links.',
      'No buyer or support team needs your UPI PIN or an upfront "verification transfer" to pay you.',
      'Pause when a message mixes Hinglish urgency with shortened links; report fraud via cybercrime.gov.in or helpline 1930.',
    ],
  },
  3: {
    prefix: 'Bank District',
    families: ['kyc_bank', 'upi_otp', 'impersonation_urgent'],
    titles: [
      'Ledger Freeze Spoof',
      'Branch Notice Forensics',
      'Midnight Clearing Rush',
      'Multi-Channel Bank Relay',
      'Executive Sign-Off Check',
      'Joint Account Defense',
      'Syndicate Link Trace',
      'Card Limit Evidence Sweep',
      'Escrow Hijack Escalation',
      'Bank District Final Boss',
    ],
    learnTitle: 'Learn Card — Guarding High-Value Banking & UPI Channels',
    tips: [
      'Check the exact sender domain—lookalike banking addresses fail official verification checks.',
      'Real transaction alerts remind you NEVER to share OTP or PIN and never require clicking random links.',
      'When stakes involve urgent transfers or freezes, call your bank from the official card helpline or report to 1930.',
    ],
  },
  4: {
    prefix: 'Identity Crisis',
    families: ['courier_authority', 'impersonation_urgent', 'kyc_bank'],
    titles: [
      'Aadhaar & KYC Spoof',
      'Impersonation Clue Hunt',
      'SIM Cutoff Speed Triage',
      'Authority Multi-Channel',
      'Caller Identity Audit',
      'Family Circle Protection',
      'Compromised Ring Trace',
      'Document Forgery Sweep',
      'Phantom Warrant Wave',
      'Identity Crisis Final Boss',
    ],
    learnTitle: 'Learn Card — Resisting Impersonation & Authority Coercion',
    tips: [
      'Officials and couriers do not threaten "digital arrest", parcel seizure, or instant SIM termination over personal mobile chats.',
      'Always call back managers or relatives on a number already saved in your contacts before acting on an emergency plea.',
      'Collect sender & callback evidence and escalate impersonation attempts at cybercrime.gov.in or helpline 1930.',
    ],
  },
  5: {
    prefix: 'Dark Network',
    families: ['kyc_bank', 'upi_otp', 'prize_loan_job', 'courier_authority', 'impersonation_urgent'],
    titles: [
      'Obfuscated Wave One',
      'Deep Forensic Hunt',
      'Relay Storm Dispatch',
      'Cross-Channel Syndicate',
      'Zero-Trust Identity Audit',
      'Citywide Dual Protection',
      'Dark Network Correlation',
      'Adaptive Evidence Sweep',
      'Pre-Dawn Surge',
      'Dark Network Final Boss',
    ],
    learnTitle: 'Learn Card — Outsmarting Adaptive High-Mutation Phishing',
    tips: [
      'Attack syndicates use leetspeak, letter spacing, and shorteners to evade automated word filters—always inspect manually.',
      'Even when an on-device AI flags uncertain risk, sender origin + money/OTP intent give away the trap.',
      'Protect every channel (SMS, Chat, Email) by keeping verification outside untrusted links and reporting on 1930.',
    ],
  },
};

// All 8 distinct gameplay mission types across a 10-level world
export const SLOT_TYPES_10 = [
  { type: 'investigation', typeLabel: 'Standard Investigation', difficulty: 2, difficultyLabel: 'Standard' },
  { type: 'evidence', typeLabel: 'Evidence Hunt', difficulty: 2, difficultyLabel: 'Forensic' },
  { type: 'speed', typeLabel: 'Time Pressure', difficulty: 2, difficultyLabel: 'High Pressure' },
  { type: 'multi_channel', typeLabel: 'Multi-Channel Investigation', difficulty: 2, difficultyLabel: 'Tactical' },
  { type: 'identity_verification', typeLabel: 'Identity Verification', difficulty: 2, difficultyLabel: 'Identity' },
  { type: 'protection', typeLabel: 'Multi-Citizen Protection', difficulty: 2, difficultyLabel: 'Shield Ops' },
  { type: 'network_investigation', typeLabel: 'Network Investigation', difficulty: 3, difficultyLabel: 'Correlation' },
  { type: 'evidence', typeLabel: 'Forensic Sweep', difficulty: 3, difficultyLabel: 'Forensic' },
  { type: 'multi_channel', typeLabel: 'Coordinated Escalation', difficulty: 3, difficultyLabel: 'Veteran' },
  { type: 'boss', typeLabel: 'World Boss Investigation', difficulty: 3, difficultyLabel: 'BOSS' },
];

export function detectWeakestFamily(playerPerformance, allowedFamilies) {
  const attempts = playerPerformance?.familyAttempts || {};
  const errors = playerPerformance?.familyErrors || {};
  let weakest = null;
  let worstRate = 0.24; // Must have >= 25% error rate & >= 2 attempts to bias
  for (const fam of allowedFamilies) {
    const a = Number(attempts[fam] || 0);
    const e = Number(errors[fam] || 0);
    if (a >= 2) {
      const rate = e / a;
      if (rate > worstRate) {
        worstRate = rate;
        weakest = fam;
      }
    }
  }
  return weakest;
}

export function generateValidatedMission({
  levelNumber,
  bank,
  existingSignatures = new Set(),
  playerAccuracyHint = 0.75,
  playerPerformance = null,
}) {
  const worldId = Math.ceil(levelNumber / LEVELS_PER_WORLD);
  const posInWorld = ((levelNumber - 1) % LEVELS_PER_WORLD) + 1; // 1..10
  const themeKey = worldId <= 5 ? worldId : ((worldId - 1) % 4) + 2;
  const worldTheme = WORLD_THEMES[themeKey];
  const slotSpec = SLOT_TYPES_10[posInWorld - 1];
  const isBoss = posInWorld === LEVELS_PER_WORLD;

  const bankById = new Map(bank.map((m) => [m.id, m]));
  const safePool = bank.filter((m) => !m.is_scam);
  const preferredFamilies = worldTheme.families;
  const weakFamily = detectWeakestFamily(playerPerformance, preferredFamilies);

  for (let attempt = 0; attempt < 12; attempt += 1) {
    const rng = mulberry32(levelNumber * 7919 + attempt * 104729 + 2026);
    const persona = PERSONA_POOL[(levelNumber + attempt - 1) % PERSONA_POOL.length];
    const primaryFamily =
      weakFamily || preferredFamilies[(levelNumber + attempt) % preferredFamilies.length];

    // Pick 3 safe messages + 7 scam messages (biasing 4 scams toward weakFamily if detected)
    const safeShuffled = [...safePool].sort(() => rng() - 0.5);
    const weakPool = weakFamily
      ? bank.filter((m) => m.is_scam && m.family === weakFamily).sort(() => rng() - 0.5)
      : [];
    const scamPreferred = bank
      .filter((m) => m.is_scam && preferredFamilies.includes(m.family) && m.family !== weakFamily)
      .sort(() => rng() - 0.5);
    const scamRest = bank
      .filter((m) => m.is_scam && !preferredFamilies.includes(m.family))
      .sort(() => rng() - 0.5);

    const scamOrdered = [...weakPool.slice(0, 4), ...scamPreferred, ...weakPool.slice(4), ...scamRest];
    const pickedScam = [];
    const seenIds = new Set();
    for (const m of scamOrdered) {
      if (!seenIds.has(m.id)) {
        seenIds.add(m.id);
        pickedScam.push(m);
      }
      if (pickedScam.length >= 7) break;
    }

    const pickedSafe = safeShuffled.slice(0, 3);
    const roster = [...pickedSafe, ...pickedScam].sort(() => rng() - 0.5);

    const baseSec = Math.max(14, 23 - Math.min(6, Math.floor(worldId * 1.1)));
    const adaptiveOffset = playerAccuracyHint >= 0.85 ? 0.08 : playerAccuracyHint < 0.6 ? -0.08 : 0;
    const rawMutation = Math.min(0.85, Math.max(0.12, 0.11 * worldId + 0.025 * posInWorld + adaptiveOffset));
    const baseMutation = Math.round(rawMutation * 100) / 100;

    const missionTitle =
      worldId <= 5
        ? worldTheme.titles[posInWorld - 1]
        : `Sector ${worldId} · Case ${levelNumber}: ${FAMILY_LABELS[primaryFamily]}`;

    const secondaryObjective =
      slotSpec.type === 'identity_verification'
        ? 'Use Inspect Sender on at least 3 suspicious alerts (+20 pts identity bonus).'
        : slotSpec.type === 'network_investigation'
          ? 'Link at least 3 distinct threat categories across the Notebook.'
          : slotSpec.type === 'protection'
            ? `Protect both ${persona.name.split(' ')[0]} and ${persona.partner} with 0 missed scams.`
            : 'Complete the shift with 0 false alarms against legitimate messages.';

    const candidate = {
      id: levelNumber,
      levelNumber,
      worldId,
      posInWorld,
      source: 'procedural_generator',
      targetedWeakFamily: weakFamily,
      title: missionTitle,
      personaName: persona.name,
      secondaryCitizenName: slotSpec.type === 'protection' ? persona.partner : null,
      personaAvatar: persona.avatar,
      personaRole: persona.role,
      personaBio: persona.bio,
      storyHook: `${persona.bio} ${FAMILY_LABELS[primaryFamily]} lures are targeting ${persona.name.split(' ')[0]}${slotSpec.type === 'protection' ? ` and ${persona.partner}` : ''} across ${isBoss ? 'SMS, Chat & Email simultaneously' : 'incoming alerts'}.`,
      vulnerability: persona.vulnerability,
      type: slotSpec.type,
      typeLabel: slotSpec.typeLabel,
      difficulty: Math.min(3, slotSpec.difficulty + (worldId >= 4 ? 1 : 0)),
      difficultyLabel: worldId >= 5 && !isBoss ? 'Veteran' : slotSpec.difficultyLabel,
      isBoss,
      evidenceTarget: isBoss ? 5 : slotSpec.type === 'evidence' || slotSpec.type === 'network_investigation' ? 4 : 3,
      requireEvidenceHint: slotSpec.type === 'evidence',
      speedSecondsOverride: slotSpec.type === 'speed' ? Math.max(13, baseSec - 4) : null,
      startingSavings: 25000 + (worldId % 4) * 7500,
      scamPenalty: 6000 + worldId * 750,
      falseAlarmPenalty: 1200 + worldId * 150,
      roundSize: 10,
      safeCount: 3,
      primaryFamily,
      activeScamFamilies: preferredFamilies,
      scanBudget: 3,
      secondsPerMessage: baseSec,
      baseMutation,
      secondaryObjective,
      messageIds: roster.map((m) => m.id),
      objectives: [
        slotSpec.type === 'evidence'
          ? 'Inspect Sender & Links to log at least 4 clues in your Evidence Notebook.'
          : slotSpec.type === 'speed'
            ? `Keep triage sharp inside the tighter ${Math.max(13, baseSec - 4)}s dispatch timer.`
            : slotSpec.type === 'identity_verification'
              ? 'Audit every sender header and domain using Inspect Sender (+20 pts identity check bonus).'
              : slotSpec.type === 'network_investigation'
                ? 'Cross-link recurring threat patterns across alerts in your Evidence Notebook.'
                : 'Verify sender headers, URLs & intent across all 10 incoming messages.',
        `Protect ${persona.name.split(' ')[0]}${slotSpec.type === 'protection' ? ` & ${persona.partner}` : ''} from ${FAMILY_LABELS[primaryFamily]} traps without false-flagging real alerts.`,
        'Treat on-device AI risk % as a second opinion—manual inspection catches mutated wording.',
      ],
      consequenceProtected: `${persona.name} stayed safe through ${missionTitle}—every rupee protected and local clues filed cleanly.`,
      consequenceCompromised: `${persona.name} suffered losses under ${missionTitle}. Review the clues and replay to recover.`,
      learnCard: {
        title: worldTheme.learnTitle,
        tips: worldTheme.tips,
      },
    };

    const validation = validateMission(candidate, existingSignatures, bankById);
    if (validation.valid) {
      return {
        mission: candidate,
        validationReport: validation,
        signature: computeMissionSignature(candidate),
      };
    }
  }

  throw new Error(`Procedural generator failed validation after 12 attempts for level ${levelNumber}`);
}
