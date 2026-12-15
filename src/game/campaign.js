/**
 * Campaign structure: 5 10-Level Worlds (1–50) + Unlimited Endless Sectors (51+).
 * Preserves handcrafted MISSION_PROFILES[1..5] while scaling seamlessly to 10 levels/world.
 */

export const LEVELS_PER_WORLD = 10;

export const WORLD_NODE_POSITIONS_10 = [
  { x: 7, y: 70 },
  { x: 16.5, y: 34 },
  { x: 26, y: 68 },
  { x: 35.5, y: 32 },
  { x: 45, y: 66 },
  { x: 54.5, y: 34 },
  { x: 64, y: 70 },
  { x: 73.5, y: 32 },
  { x: 83, y: 64 },
  { x: 92.5, y: 46 },
];

export const WORLD_NODE_POSITIONS = WORLD_NODE_POSITIONS_10;

export const WORLDS = [
  {
    id: 1,
    name: 'WORLD 1 · FIRST CONTACT',
    shortName: 'World 1: First Contact',
    subtitle: 'Night Watch at Cipher Desk',
    intro: 'Your opening 10-case tour defending everyday citizens from fake bank freezes, UPI traps & impersonators.',
    completionReward: '🏅 First Contact Defender Crest (+Unlock World 2)',
    levelRange: [1, 10],
    playable: true,
    themeClass: 'world-theme-1',
    theme: 'Core Phishing & Everyday Cyber Defense',
    topics: ['Suspicious KYC Links', 'UPI Collect Traps', 'Evidence Hunt', 'Speed Triage', 'World 1 Boss'],
    accent: '#38bdf8',
  },
  {
    id: 2,
    name: 'WORLD 2 · DIGITAL STREETS',
    shortName: 'World 2: Digital Streets',
    subtitle: 'Messaging & Social Engineering',
    intro: 'Street-level SMS spoofers, WhatsApp hijacks, fake customer support & recruitment traps.',
    completionReward: '🏅 Street Shield Commendation (+Unlock World 3)',
    levelRange: [11, 20],
    playable: true,
    themeClass: 'world-theme-2',
    theme: 'Marketplace, WhatsApp Hijacks & Fake Support',
    topics: ['SMS Spoofing', 'WhatsApp Impersonation', 'Fake Customer Care', 'Multi-Citizen Defense', 'Street Boss'],
    accent: '#a78bfa',
  },
  {
    id: 3,
    name: 'WORLD 3 · BANK DISTRICT',
    shortName: 'World 3: Bank District',
    subtitle: 'Financial Fraud Defense',
    intro: 'High-stakes payment interceptions, fake refund escrows, spoofed banking portals & ledger fraud.',
    completionReward: '🏅 Vault Guardian Seal (+Unlock World 4)',
    levelRange: [21, 30],
    playable: true,
    themeClass: 'world-theme-3',
    theme: 'High-Value Ledger & Payment Interception',
    topics: ['Corporate Invoices', 'Fake Refund Escrow', 'Card Limit Traps', 'Network Correlation', 'Ledger Boss'],
    accent: '#34d399',
  },
  {
    id: 4,
    name: 'WORLD 4 · IDENTITY CRISIS',
    shortName: 'World 4: Identity Crisis',
    subtitle: 'Impersonation & Account Takeover',
    intro: 'Executive impersonation, SIM cutoff coercion, credential harvesting & compromised-account fallouts.',
    completionReward: '🏅 Identity Sentinel Badge (+Unlock World 5)',
    levelRange: [31, 40],
    playable: true,
    themeClass: 'world-theme-4',
    theme: 'SIM Swaps, Credential Harvesting & Authority Pressure',
    topics: ['Executive BEC', 'SIM Cutoff Frauds', 'Identity Verification', '2FA Fatigue', 'Identity Boss'],
    accent: '#fbbf24',
  },
  {
    id: 5,
    name: 'WORLD 5 · DARK NETWORK',
    shortName: 'World 5: Dark Network',
    subtitle: 'Coordinated Multi-Stage Campaigns',
    intro: 'Adaptive obfuscated syndicates striking across SMS, Chat, and Email simultaneously.',
    completionReward: '👑 Dark Network Vanquisher (+Unlock Endless Frontier)',
    levelRange: [41, 50],
    playable: true,
    themeClass: 'world-theme-5',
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
    typeLabel: 'Standard Investigation',
    difficulty: 1,
    difficultyLabel: 'Rookie',
    mapPos: WORLD_NODE_POSITIONS_10[0],
    isBoss: false,
    evidenceTarget: 2,
    secondaryObjective: 'Finish with 0 false alarms against real bank reminders.',
    storyHook:
      'Elena Rao just retired and uses digital banking to check her pension. Tonight her inbox is getting hit with fake freeze notices.',
    vulnerability: 'Worries that an account freeze will stop next week’s pension deposit.',
    objectives: [
      'Inspect sender IDs & links on the Laptop or Phone before stamping a verdict.',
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
    secondaryCitizenName: 'Arav (Hostel Roommate)',
    difficulty: 1,
    difficultyLabel: 'Moderate',
    mapPos: WORLD_NODE_POSITIONS_10[1],
    isBoss: false,
    evidenceTarget: 3,
    secondaryObjective: 'Keep both Zayn and roommate Arav free of UPI PIN traps.',
    storyHook:
      'Zayn Kapoor is selling his semester textbooks while splitting rent with roommate Arav. Fake buyers are pushing QR & UPI Collect prompts.',
    vulnerability: 'In a rush to split rent and offload books before leaving campus.',
    objectives: [
      'Catch "enter UPI PIN to receive refund/money" traps immediately.',
      'Distinguish genuine campus & delivery updates from spoofed buyer chats.',
      'Use AI Scan thoughtfully when wording shifts into Hinglish.',
    ],
    consequenceProtected:
      'Zayn & Arav sold the books cleanly without tapping a single fake QR code and kept their ₹15,000 rent fund intact.',
    consequenceCompromised:
      'A fake buyer tricked Zayn into authorizing a UPI collect prompt, draining his semester rent savings.',
  },
  3: {
    levelId: 3,
    worldId: 1,
    type: 'evidence',
    typeLabel: 'Evidence Hunt',
    difficulty: 2,
    difficultyLabel: 'Tactical',
    mapPos: WORLD_NODE_POSITIONS_10[2],
    isBoss: false,
    evidenceTarget: 4,
    requireEvidenceHint: true,
    secondaryObjective: 'Log 4+ distinct forensic clues into your Evidence Notebook.',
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
    typeLabel: 'Time Pressure',
    difficulty: 2,
    difficultyLabel: 'High Pressure',
    mapPos: WORLD_NODE_POSITIONS_10[3],
    isBoss: false,
    evidenceTarget: 3,
    speedSecondsOverride: 15,
    secondaryObjective: 'Maintain ≥ 80% accuracy under the 15-second dispatch clock.',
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
    typeLabel: 'Mid-Shift Boss',
    difficulty: 3,
    difficultyLabel: 'BOSS',
    mapPos: WORLD_NODE_POSITIONS_10[4],
    isBoss: true,
    evidenceTarget: 5,
    secondaryObjective: 'Survive all 3 multi-channel waves with 0 missed scams.',
    storyHook:
      'Mid-Shift Surge: A coordinated crew is targeting first-time UPI user Maya Sen across SMS, Chat, and Email while the adaptive mutator scrambles text.',
    vulnerability: 'Unfamiliar with subtle sender domain spoofs and mutating Hinglish urgency.',
    objectives: [
      'Survive all 3 coordinated attack stages (SMS Lure -> Chat Escalation -> Multi-Channel Strike).',
      'Spot AI uncertainty when obfuscated text lowers model confidence.',
      'Defend Maya’s ₹40,000 savings to advance deeper into World 1.',
    ],
    consequenceProtected:
      'Mid-shift wave broken! Maya protected every rupee and shared Cipher Desk habits with her entire family.',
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
