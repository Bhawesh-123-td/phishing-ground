/**
 * Offline Constrained Procedural Mission Generator.
 *
 * Distinct from the ONNX phishing detector: deterministically builds and validates
 * new campaign missions for Levels 6+ (Worlds 2–5 and Endless Districts) using
 * curated fictional personas, world threat archetypes, and MESSAGE_BANK rosters.
 */

import { FAMILY_LABELS } from './levels.js';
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
    avatar: '👩🏽‍💻',
    role: 'Freelance Designer',
    bio: 'Handles client invoices and payment links late at night between project sprints.',
    vulnerability: 'Pressed by fake late-invoice notices and urgent tax portal links.',
  },
  {
    name: 'Kabir Mehta',
    avatar: '👨🏽‍🔧',
    role: 'EV Fleet Supervisor',
    bio: 'Manages daily driver payouts and vendor delivery alerts across two shifts.',
    vulnerability: 'Cannot afford sudden courier freezes or vendor UPI payment holds.',
  },
  {
    name: 'Ananya Nair',
    avatar: '👩🏽‍⚕️',
    role: 'Night Clinic Nurse',
    bio: 'Checks family messages on short ward breaks where rushed taps happen easily.',
    vulnerability: 'Targeted by urgent family-impersonation and fake overtime benefit offers.',
  },
  {
    name: 'Devansh Kulkarni',
    avatar: '🧑🏽‍🔬',
    role: 'Graduate Researcher',
    bio: 'Applies for stipends and receives daily lab shipment tracking dispatches.',
    vulnerability: 'Confuses real stipend notices with fake zero-fee loan & grant traps.',
  },
  {
    name: 'Farah Siddiqui',
    avatar: '👩🏽‍💼',
    role: 'Cloud Kitchen Founder',
    bio: 'Splits bulk supply bills and receives customer cashback dispute messages.',
    vulnerability: 'Spoofed support reps push QR refund traps during peak dinner orders.',
  },
  {
    name: 'Harish Nair',
    avatar: '👴🏽',
    role: 'Retired Rail Engineer',
    bio: 'Relies on clear SMS alerts for pension updates and utility autopay bills.',
    vulnerability: 'Coerced by fake KYC cutoff threats and authority helpline callbacks.',
  },
  {
    name: 'Ira Chatterjee',
    avatar: '🧑🏽‍🎨',
    role: 'Campus Radio Lead',
    bio: 'Buys secondhand audio gear online and coordinates event sponsor payouts.',
    vulnerability: 'Escrow link shorteners and prize-sponsor impersonation emails.',
  },
  {
    name: 'Siddharth Rao',
    avatar: '🚚',
    role: 'Logistics Coordinator',
    bio: 'Tracks dozens of interstate parcels and SIM fleet recharges every shift.',
    vulnerability: 'Fake customs bond fees and telecom suspension threats.',
  },
];

const WORLD_THEMES = {
  2: {
    prefix: 'Digital Streets',
    families: ['upi_otp', 'prize_loan_job', 'impersonation_urgent'],
    titles: [
      'Hostel Refund Bait',
      'Fake Support Relay',
      'Side-Hustle Recharge Trap',
      'QR Buyer Hustle',
      'Street Syndicate Surge',
    ],
    learnTitle: 'Learn Card — Defeating Everyday Street & Messaging Scams',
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
      'Phantom Card Limit Notice',
      'Escrow PIN Hijack',
      'Midnight Clearing Rush',
      'Clearinghouse Boss Threat',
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
      'Executive Rush Demand',
      'SIM Cutoff Coercion',
      'Phantom Warrant Dispatch',
      'Identity Syndicate Lock',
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
      'Cross-Channel Relay',
      'Evidence Under Fire',
      'Relay Storm Triage',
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

const SLOT_TYPES = [
  { type: 'investigation', typeLabel: 'Investigation', difficulty: 2, difficultyLabel: 'Tactical' },
  { type: 'multi_channel', typeLabel: 'Multi-Channel Probe', difficulty: 2, difficultyLabel: 'Tactical' },
  { type: 'evidence', typeLabel: 'Evidence Collection', difficulty: 2, difficultyLabel: 'Forensic' },
  { type: 'speed', typeLabel: 'Speed Challenge', difficulty: 3, difficultyLabel: 'High Pressure' },
  { type: 'boss', typeLabel: 'Boss Campaign', difficulty: 3, difficultyLabel: 'BOSS' },
];

export function generateValidatedMission({
  levelNumber,
  bank,
  existingSignatures = new Set(),
  playerAccuracyHint = 0.75,
}) {
  const worldId = Math.ceil(levelNumber / 5);
  const posInWorld = ((levelNumber - 1) % 5) + 1; // 1..5
  const themeKey = worldId <= 5 ? worldId : ((worldId - 1) % 4) + 2;
  const worldTheme = WORLD_THEMES[themeKey];
  const slotSpec = SLOT_TYPES[posInWorld - 1];
  const isBoss = posInWorld === 5;

  const bankById = new Map(bank.map((m) => [m.id, m]));
  const safePool = bank.filter((m) => !m.is_scam);
  const preferredFamilies = worldTheme.families;

  for (let attempt = 0; attempt < 12; attempt += 1) {
    const rng = mulberry32(levelNumber * 7919 + attempt * 104729 + 2026);
    const persona = PERSONA_POOL[(levelNumber + attempt - 1) % PERSONA_POOL.length];
    const primaryFamily = preferredFamilies[(levelNumber + attempt) % preferredFamilies.length];

    // Pick 3 safe messages + 7 scam messages without duplicates
    const safeShuffled = [...safePool].sort(() => rng() - 0.5);
    const scamPreferred = bank.filter((m) => m.is_scam && preferredFamilies.includes(m.family));
    const scamRest = bank.filter((m) => m.is_scam && !preferredFamilies.includes(m.family));
    const scamCombined = [
      ...[...scamPreferred].sort(() => rng() - 0.5),
      ...[...scamRest].sort(() => rng() - 0.5),
    ];

    const pickedSafe = safeShuffled.slice(0, 3);
    const pickedScam = scamCombined.slice(0, 7);
    const roster = [...pickedSafe, ...pickedScam].sort(() => rng() - 0.5);

    const baseSec = Math.max(14, 23 - Math.min(6, Math.floor(worldId * 1.2)));
    const adaptiveOffset = playerAccuracyHint >= 0.85 ? 0.08 : playerAccuracyHint < 0.6 ? -0.08 : 0;
    const rawMutation = Math.min(0.85, Math.max(0.15, 0.14 * worldId + 0.04 * posInWorld + adaptiveOffset));
    const baseMutation = Math.round(rawMutation * 100) / 100;

    const missionTitle =
      worldId <= 5
        ? worldTheme.titles[posInWorld - 1]
        : `Sector ${worldId} · Case ${levelNumber}: ${FAMILY_LABELS[primaryFamily]}`;

    const candidate = {
      id: levelNumber,
      levelNumber,
      worldId,
      posInWorld,
      source: 'procedural_generator',
      title: missionTitle,
      personaName: persona.name,
      personaAvatar: persona.avatar,
      personaRole: persona.role,
      personaBio: persona.bio,
      storyHook: `${persona.bio} ${FAMILY_LABELS[primaryFamily]} lures are targeting ${persona.name.split(' ')[0]} across ${isBoss ? 'SMS, Chat & Email simultaneously' : 'incoming alerts'}.`,
      vulnerability: persona.vulnerability,
      type: slotSpec.type,
      typeLabel: slotSpec.typeLabel,
      difficulty: Math.min(3, slotSpec.difficulty + (worldId >= 4 ? 1 : 0)),
      difficultyLabel: worldId >= 5 && !isBoss ? 'Veteran' : slotSpec.difficultyLabel,
      isBoss,
      evidenceTarget: isBoss ? 5 : slotSpec.type === 'evidence' ? 4 : 3,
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
      messageIds: roster.map((m) => m.id),
      objectives: [
        slotSpec.type === 'evidence'
          ? 'Inspect Sender & Links to log at least 4 clues in your Evidence Notebook.'
          : slotSpec.type === 'speed'
            ? `Keep triage sharp inside the tighter ${Math.max(13, baseSec - 4)}s dispatch timer.`
            : 'Verify sender headers, URLs & intent across all 10 incoming messages.',
        `Protect ${persona.name.split(' ')[0]} from ${FAMILY_LABELS[primaryFamily]} traps without false-flagging real alerts.`,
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
