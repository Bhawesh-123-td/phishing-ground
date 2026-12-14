/**
 * Campaign structure, 5-World roadmap, and rich mission metadata extending LEVELS.
 * Zero external URLs; keeps levels.js intact for backward compatibility.
 */

export const WORLD_NODE_POSITIONS = [
  { x: 14, y: 70 },
  { x: 32, y: 38 },
  { x: 51, y: 72 },
  { x: 69, y: 34 },
  { x: 87, y: 58 },
];

export const WORLDS = [
  {
    id: 1,
    name: 'WORLD 1 · THE FIRST SHIFT',
    shortName: 'World 1: First Shift',
    subtitle: 'Night Watch at Cipher Desk',
    levelRange: [1, 5],
    playable: true,
    theme: 'Core Phishing & Everyday Cyber Defense',
    topics: ['Suspicious KYC Links', 'UPI Collect Traps', 'Loan & Job Fees', 'Speed Triage', 'Multi-Stage Boss'],
    accent: '#38bdf8',
  },
  {
    id: 2,
    name: 'WORLD 2 · THE DIGITAL STREETS',
    shortName: 'World 2: Digital Streets',
    subtitle: 'Messaging & Social Engineering',
    levelRange: [6, 10],
    playable: true,
    theme: 'Marketplace, WhatsApp Hijacks & Fake Support',
    topics: ['SMS Spoofing', 'WhatsApp Impersonation', 'Fake Customer Care', 'Social Scams', 'Street Boss'],
    accent: '#a78bfa',
  },
  {
    id: 3,
    name: 'WORLD 3 · THE BANK DISTRICT',
    shortName: 'World 3: Bank District',
    subtitle: 'Financial Fraud Defense',
    levelRange: [11, 15],
    playable: true,
    theme: 'High-Value Ledger & Payment Interception',
    topics: ['Corporate Invoices', 'Fake Refund Escrow', 'Card Limit Traps', 'UPI Mandate Scams', 'Ledger Boss'],
    accent: '#34d399',
  },
  {
    id: 4,
    name: 'WORLD 4 · THE IDENTITY CRISIS',
    shortName: 'World 4: Identity Crisis',
    subtitle: 'Impersonation & Account Takeover',
    levelRange: [16, 20],
    playable: true,
    theme: 'SIM Swaps, Credential Harvesting & Authority Pressure',
    topics: ['Executive BEC', 'SIM Cutoff Frauds', 'Authority Threats', '2FA Fatigue', 'Identity Boss'],
    accent: '#fbbf24',
  },
  {
    id: 5,
    name: 'WORLD 5 · THE DARK NETWORK',
    shortName: 'World 5: Dark Network',
    subtitle: 'Coordinated Multi-Stage Campaigns',
    levelRange: [21, 25],
    playable: true,
    theme: 'Adaptive Obfuscation, Multi-Channel & Syndicate Ops',
    topics: ['High-Mutation Attacks', 'Spear Phishing', 'Multi-Channel Chains', 'Poisoned Links', 'Syndicate Boss'],
    accent: '#fb7185',
  },
];

export const BOSS_STAGES = [
  {
    stage: 1,
    slotEnd: 2,
    preferredChannel: 'sms',
    label: 'STAGE I · SMS LURE',
    brief: 'Attackers open with urgent bank & delivery SMS bait to lower guard.',
  },
  {
    stage: 2,
    slotEnd: 6,
    preferredChannel: 'whatsapp',
    label: 'STAGE II · CHAT ESCALATION',
    brief: 'Impersonators follow up on chat with QR/PIN links and fake support reps.',
  },
  {
    stage: 3,
    slotEnd: 9,
    preferredChannel: 'email',
    label: 'STAGE III · FULL MULTI-CHANNEL STRIKE',
    brief: 'Coordinated authority emails, mutated links & high-pressure demands hit at once.',
  },
];

export const MISSION_PROFILES = {
  1: {
    levelId: 1,
    worldId: 1,
    type: 'investigation',
    typeLabel: 'Guided Investigation',
    difficulty: 1,
    difficultyLabel: 'Rookie',
    mapPos: { x: 14, y: 70 },
    isBoss: false,
    evidenceTarget: 2,
    storyHook:
      'Elena Rao just retired and uses digital banking to check her pension. Tonight her inbox is getting hit with fake freeze notices.',
    vulnerability: 'Worries that an account freeze will stop next week’s pension deposit.',
    objectives: [
      'Inspect sender IDs & links on the Laptop before stamping a verdict.',
      'Spot real bank reminders ("Never share OTP") so Elena keeps critical alerts.',
      'Protect Elena’s ₹50,000 pension savings across 10 incoming messages.',
    ],
    consequenceProtected:
      'Elena’s pension arrived safely this morning—she blocked the spoofed bank caller and warned her neighbors.',
    consequenceCompromised:
      'Elena panicked at an unverified freeze link and her pension account took a heavy hit. She’s shaken and waiting for a rematch.',
  },
  2: {
    levelId: 2,
    worldId: 1,
    type: 'protection',
    typeLabel: 'Protection Mission',
    difficulty: 1,
    difficultyLabel: 'Moderate',
    mapPos: { x: 32, y: 38 },
    isBoss: false,
    evidenceTarget: 3,
    storyHook:
      'Zayn Kapoor is selling his semester textbooks before hostel checkout. Scammers pretending to be buyers are sending QR & UPI Collect prompts.',
    vulnerability: 'In a rush to split rent and offload books before leaving campus.',
    objectives: [
      'Catch "enter UPI PIN to receive refund/money" traps immediately.',
      'Distinguish genuine hostel & campus updates from spoofed buyer chats.',
      'Use AI Scan thoughtfully when wording shifts into Hinglish.',
    ],
    consequenceProtected:
      'Zayn sold his books cleanly without tapping a single fake QR code and kept his ₹15,000 rent fund intact.',
    consequenceCompromised:
      'A fake buyer tricked Zayn into authorizing a UPI collect prompt, draining his semester rent savings.',
  },
  3: {
    levelId: 3,
    worldId: 1,
    type: 'evidence',
    typeLabel: 'Evidence Collection',
    difficulty: 2,
    difficultyLabel: 'Tactical',
    mapPos: { x: 51, y: 72 },
    isBoss: false,
    evidenceTarget: 4,
    requireEvidenceHint: true,
    storyHook:
      'Vikram Shah needs stock financing for his corner shop. Fraudulent instant-loan APKs and part-time "task recharge" recruiters are circling.',
    vulnerability: 'Tempted by "zero-paperwork loan" and "guaranteed daily return" promises.',
    objectives: [
      'Use Inspect Sender & Inspect Links to log at least 4 forensic clues in the Notebook.',
      'Identify upfront fee, APK install, and fake prize demands (+15 bonus pts per clue).',
      'Guard Vikram’s ₹30,000 working capital from escalated scams.',
    ],
    consequenceProtected:
      'With full evidence logged, Vikram refused every bogus loan APK and submitted clean reports to 1930.',
    consequenceCompromised:
      'Vikram paid an upfront "loan processing fee" to an unverified recruiter and lost shop inventory cash.',
  },
  4: {
    levelId: 4,
    worldId: 1,
    type: 'speed',
    typeLabel: 'Speed Challenge',
    difficulty: 2,
    difficultyLabel: 'High Pressure',
    mapPos: { x: 69, y: 34 },
    isBoss: false,
    evidenceTarget: 3,
    speedSecondsOverride: 15,
    storyHook:
      'Rohan Das rides 10 hours a day delivering parcels—customs impersonators and fake SIM-disconnect threats flood him during peak traffic.',
    vulnerability: 'Cannot afford a blocked phone line or missed delivery bonus while on the road.',
    objectives: [
      'Triage high-pressure messages within the tighter 15-second dispatch window.',
      'Separate genuine SwiftPost delivery dispatches from fake customs bond demands.',
      'Notice when Scammer AI mutates keywords to dodge basic filters.',
    ],
    consequenceProtected:
      'Rohan stayed calm under pressure, kept his phone active, and dodged every fake customs fine.',
    consequenceCompromised:
      'Threats of imminent SIM cutoff pushed Rohan into an unverified transfer during his shift.',
  },
  5: {
    levelId: 5,
    worldId: 1,
    type: 'boss',
    typeLabel: 'Boss Campaign',
    difficulty: 3,
    difficultyLabel: 'BOSS',
    mapPos: { x: 87, y: 58 },
    isBoss: true,
    evidenceTarget: 5,
    storyHook:
      'Final Shift Threat: A coordinated syndicate is hitting first-time UPI user Maya Sen across SMS, Chat, and Email while the adaptive mutator scrambles text.',
    vulnerability: 'Unfamiliar with subtle sender domain spoofs and mutating Hinglish urgency.',
    objectives: [
      'Survive all 3 coordinated attack stages (SMS Lure -> Chat Escalation -> Multi-Channel Strike).',
      'Spot AI uncertainty when obfuscated text lowers model confidence.',
      'Defend Maya’s ₹40,000 savings to complete World 1 and earn top rank.',
    ],
    consequenceProtected:
      'Syndicate wave broken! Maya protected every rupee and shared Cipher Desk habits with her entire family.',
    consequenceCompromised:
      'The multi-stage syndicate overwhelmed Maya’s defenses—regroup at Cipher Desk and try again to break the ring.',
  },
};

export function getMissionProfile(levelId) {
  return MISSION_PROFILES[levelId] || MISSION_PROFILES[1];
}

export function getBossStageForSlot(slotIndex) {
  for (const s of BOSS_STAGES) {
    if (slotIndex <= s.slotEnd) return s;
  }
  return BOSS_STAGES[BOSS_STAGES.length - 1];
}
