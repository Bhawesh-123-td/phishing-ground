/**
 * Deterministic unit tests for Campaign, Endless Generator, Validator, Stars,
 * Persistence, Evidence, and external-URL security audit.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BOSS_STAGES,
  LEVELS_PER_WORLD,
  WORLDS,
  getBossStageForSlot,
  getMissionProfile,
} from '../src/game/campaign.js';
import { ANALYST_RANKS, computeAnalystRank, computeMissionStars } from '../src/game/stars.js';
import {
  CURRENT_SAVE_VERSION,
  SAVE_STORAGE_KEY,
  createDefaultSave,
  getCompletedCount,
  getTotalStars,
  isLevelUnlocked,
  loadSave,
  migrateSave,
  recordMissionRun,
  resetCampaignData,
} from '../src/game/persistence.js';
import { discoverCluesForSource, extractMessageClues } from '../src/game/evidence.js';
import { computeMissionSignature, validateMission } from '../src/game/mission_validator.js';
import {
  SLOT_TYPES_10,
  detectWeakestFamily,
  generateValidatedMission,
} from '../src/game/mission_generator.js';
import { getLevelPreview, getOrCreateMission, getVisibleWorlds, getWorldLevels } from '../src/game/campaign_manager.js';
import { buildRecurringStoryCallback } from '../src/game/story_consequences.js';
import { evaluateSecondaryObjective } from '../src/game/scoring.js';
import { OnDeviceScorer } from '../src/ai/scorer.js';
import {
  OFFICIAL_DIRECTORY,
  crossCheckWithDirectory,
  tokenizeClickableMessage,
} from '../src/game/directory.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

const bank = JSON.parse(fs.readFileSync(path.join(root, 'src', 'data', 'game_messages.json'), 'utf-8'));
const bankById = new Map(bank.map((m) => [m.id, m]));

// 1. Campaign structure & Worlds 1-5 (10 levels per world = 50 + endless)
assert(LEVELS_PER_WORLD === 10, `Expected 10 levels per world, got ${LEVELS_PER_WORLD}`);
assert(WORLDS.length === 5, `Expected 5 campaign worlds, got ${WORLDS.length}`);
assert(WORLDS.every((w) => w.playable === true), 'All 5 campaign worlds should be playable when unlocked');
assert(WORLDS[0].levelRange[0] === 1 && WORLDS[0].levelRange[1] === 10, 'World 1 must span 1..10');
assert(WORLDS[4].levelRange[0] === 41 && WORLDS[4].levelRange[1] === 50, 'World 5 must span 41..50');
assert(
  WORLDS.every((w) => w.themeClass && w.intro && w.completionReward),
  'Every world must define themeClass, intro, and completionReward',
);
for (const id of [1, 2, 3, 4, 5]) {
  const p = getMissionProfile(id);
  assert(p.objectives.length === 3, `Mission ${id} missing 3 objectives`);
  assert(Boolean(p.secondaryObjective), `Mission ${id} missing secondaryObjective`);
}
assert(BOSS_STAGES.length === 3, 'Expected 3 boss stages');
assert(getBossStageForSlot(0).preferredChannel === 'sms', 'Boss stage 1 should start on SMS');
assert(getBossStageForSlot(4).preferredChannel === 'whatsapp', 'Boss stage 2 should escalate to Chat');
assert(getBossStageForSlot(8).preferredChannel === 'email', 'Boss stage 3 should strike via Email');

// Verify all 8 distinct mission types exist in the 10-level slot blueprint
const expectedTypes = [
  'investigation',
  'evidence',
  'speed',
  'multi_channel',
  'identity_verification',
  'protection',
  'network_investigation',
  'boss',
];
const actualTypes = new Set(SLOT_TYPES_10.map((s) => s.type));
for (const t of expectedTypes) {
  assert(actualTypes.has(t), `Missing distinct mission type "${t}" in SLOT_TYPES_10`);
}

// 2. Three-star rubric & Analyst ranks
assert(
  computeMissionStars({
    survived: false,
    correctCount: 9,
    totalCount: 10,
    missedScams: 1,
    evidenceDiscovered: 5,
    flagRecall: 0.9,
  }).stars === 0,
  'Depleted savings must award 0 stars',
);
assert(
  computeMissionStars({
    survived: true,
    correctCount: 6,
    totalCount: 10,
    missedScams: 2,
    evidenceDiscovered: 0,
    flagRecall: 0,
  }).stars === 1,
  '60% survived must award 1 star',
);
assert(
  computeMissionStars({
    survived: true,
    correctCount: 8,
    totalCount: 10,
    missedScams: 1,
    evidenceDiscovered: 2,
    flagRecall: 0.2,
  }).stars === 2,
  '80% with 2 evidence clues must award 2 stars',
);
assert(
  computeMissionStars({
    survived: true,
    correctCount: 9,
    totalCount: 10,
    missedScams: 0,
    evidenceDiscovered: 4,
    flagRecall: 0.5,
  }).stars === 3,
  '90%+ 0 missed scams + >=4 clues must award 3 stars',
);
assert(ANALYST_RANKS.length === 7, 'Expected 7 analyst ranks');
assert(computeAnalystRank(0).rank.title === 'Trainee', '0 stars should be Trainee');
assert(computeAnalystRank(30).rank.title === 'Threat Hunter', '30 stars should be Threat Hunter');
assert(computeAnalystRank(90).rank.title === 'Chief Security Officer', '90 stars should be Chief Security Officer');

// 2b. Lazy campaign generation: browsing Worlds 1-5 must NOT eagerly generate/save missions
const lazySave = createDefaultSave();
for (let w = 1; w <= 5; w += 1) {
  const items = getWorldLevels(lazySave, w);
  assert(items.length === 10, `World ${w} must preview 10 nodes`);
}
assert(
  Object.keys(lazySave.generatedMissions).length === 0,
  'Browsing Worlds 1-5 on Campaign Map must not eagerly generate or persist any missions',
);
const preview6 = getLevelPreview(lazySave, 6);
assert(preview6.source === 'procedural_preview' && preview6.levelNumber === 6, 'Unopened level 6 returns lightweight preview');
assert(Object.keys(lazySave.generatedMissions).length === 0, 'getLevelPreview must never mutate generatedMissions');

// 3. Persistence & Unlimited Progression beyond Level 5
const mem = new Map();
const mockStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
};

const save = createDefaultSave();
save.settings.timerEnabled = false;
assert(isLevelUnlocked(save, 1) && !isLevelUnlocked(save, 2), 'Initially only level 1 is unlocked');

for (let lv = 1; lv <= 5; lv += 1) {
  const res = recordMissionRun(
    save,
    lv,
    {
      stars: 3,
      score: 2100,
      accuracy: 1.0,
      survived: true,
      correctCount: 10,
      totalCount: 10,
      missedScams: 0,
      evidenceDiscovered: 5,
      aiScansUsed: 1,
      peakMutation: 0.35,
    },
    mockStorage,
  );
  assert(res.newlyUnlockedLevelId === lv + 1, `Completing level ${lv} must unlock level ${lv + 1}`);
}
assert(isLevelUnlocked(save, 6), 'Clearing Level 5 must unlock Level 6 (World 2)');

// Replay with lower star count must NOT downgrade bestStars or bestScore
recordMissionRun(
  save,
  1,
  {
    stars: 1,
    score: 900,
    accuracy: 0.6,
    survived: true,
    correctCount: 6,
    totalCount: 10,
    missedScams: 2,
    evidenceDiscovered: 1,
    aiScansUsed: 0,
    peakMutation: 0.1,
  },
  mockStorage,
);
assert(save.levels[1].bestStars === 3, 'Replay must never downgrade bestStars');
assert(save.levels[1].bestScore === 2100, 'Replay must never downgrade bestScore');
assert(getTotalStars(save) === 15 && getCompletedCount(save) === 5, 'Totals should sum dynamically');

// 4. Validator rejection & Endless Generator + Persistent Generated Missions
const badContradiction = {
  id: 99,
  levelNumber: 99,
  worldId: 20,
  title: 'Broken Test',
  personaName: 'Test User',
  personaRole: 'Tester',
  storyHook: 'Testing validator.',
  vulnerability: 'None.',
  type: 'investigation',
  typeLabel: 'Investigation',
  startingSavings: 10000,
  scamPenalty: 2000,
  falseAlarmPenalty: 500,
  objectives: ['a', 'b', 'c'],
  consequenceProtected: 'ok',
  consequenceCompromised: 'bad',
  learnCard: { title: 'Tips', tips: ['1', '2', '3'] },
  messages: [
    {
      id: 'bad_safe',
      is_scam: false,
      sender: 'APNA',
      text: 'Do not share OTP.',
      flags: ['Urgency'], // Contradiction: safe message with scam flags
      reason: 'Contradictory.',
    },
  ],
};
const badRes = validateMission(badContradiction, new Set(), bankById);
assert(!badRes.valid && badRes.errors.length >= 2, 'Validator must reject contradictory / undersized mission');

const badUrlMission = generateValidatedMission({ levelNumber: 6, bank }).mission;
const firstScam = bank.find((m) => m.is_scam);
const spoofMsg = { ...firstScam, id: 'evil_url', text: 'Click https://not-example-phish.com/steal now' };
const urlCheck = validateMission(
  {
    ...badUrlMission,
    messageIds: undefined,
    messages: [spoofMsg, ...badUrlMission.messageIds.slice(1).map((id) => bankById.get(id))],
  },
  new Set(),
  bankById,
);
assert(!urlCheck.valid, 'Validator must reject non-fictional URLs');

// Validator must reject duplicate mission signatures
const dupSig = computeMissionSignature(badUrlMission);
const dupCheck = validateMission(badUrlMission, new Set([dupSig]), bankById);
assert(!dupCheck.valid, 'Validator must reject duplicate mission signature');

// Validator must reject safe message carrying observable danger clues (contradictory)
const badSafeDanger = {
  id: 'contradictory_safe',
  is_scam: false,
  channel: 'sms',
  sender: '+91-90000-00111',
  text: 'Account will be blocked within 2 hours! Click https://tiny-go.example.invalid/fix immediately.',
  flags: [],
  reason: 'Mislabelled safe.',
};
const contraSafeCheck = validateMission(
  {
    ...badUrlMission,
    messageIds: undefined,
    messages: [badSafeDanger, ...badUrlMission.messageIds.slice(1).map((id) => bankById.get(id))],
  },
  new Set(),
  bankById,
);
assert(!contraSafeCheck.valid, 'Validator must reject safe message triggering danger clues');

// Validator must reject Boss mission missing 3-stage SMS -> Chat -> Email wave escalation
const smsOnly = bank.filter((m) => m.channel === 'sms');
const badBossRoster = [
  ...smsOnly.filter((m) => !m.is_scam).slice(0, 3),
  ...smsOnly.filter((m) => m.is_scam).slice(0, 7),
];
const badBoss = {
  ...generateValidatedMission({ levelNumber: 10, bank }).mission,
  isBoss: true,
  messageIds: badBossRoster.map((m) => m.id),
};
assert(!validateMission(badBoss, new Set(), bankById).valid, 'Validator must reject Boss missing Chat/Email waves');

// Generator safe fallback when all randomized attempts collide with existing signatures
const blockingSignatures = { has: () => true };
const fallbackRes = generateValidatedMission({
  levelNumber: 12,
  bank,
  existingSignatures: blockingSignatures,
});
assert(
  fallbackRes.usedFallback === true &&
    fallbackRes.validationReport.valid === true &&
    fallbackRes.mission.messageIds.length === 10,
  'Generator must return a validated safe fallback instead of crashing under total signature collision',
);

// 3b. v2 -> v3 save migration, malformed generated mission pruning & corrupt JSON resilience
const validSeedIds = badUrlMission.messageIds;
const v2Payload = {
  version: 2,
  unlockedLevel: 8,
  totalEvidenceFound: 14,
  levels: { 1: { attempts: 1, bestStars: 3, bestScore: 2200, bestAccuracy: 100, lastOutcome: 'protected' } },
  generatedMissions: {
    6: { id: 6, levelNumber: 6, worldId: 2, posInWorld: 1, isBoss: false, title: 'Valid Saved', personaName: 'Neha Verma', messageIds: validSeedIds },
    7: { id: 7, levelNumber: 7, worldId: 2, posInWorld: 2, isBoss: false, title: 'Broken Entry', messageIds: [] },
  },
  settings: { timerEnabled: false, volume: 0.5 },
};
const mig = migrateSave(v2Payload);
assert(mig.version === CURRENT_SAVE_VERSION, 'Migrated save must be version 3');
assert(mig.unlockedLevel === 8 && mig.levels[1].bestStars === 3, 'Migration must preserve unlocks and stars');
assert(mig.generatedMissions[6].worldId === 1 && mig.generatedMissions[6].posInWorld === 6, 'v3 migration aligns valid level 6 to World 1 slot 6');
assert(mig.generatedMissions[7] === undefined, 'v3 migration must prune malformed generated mission without dropping stars/unlocks');
assert(mig.settings.timerEnabled === false && mig.settings.volume === 0.5, 'Migration preserves settings');

const corruptStore = {
  getItem: () => '{BROKEN_JSON!!!',
  setItem: () => {},
};
const recovered = loadSave(corruptStore);
assert(recovered.version === CURRENT_SAVE_VERSION && recovered.unlockedLevel === 1, 'Corrupt localStorage must recover safely to default v3 save');

const v2Mem = new Map([[SAVE_STORAGE_KEY, JSON.stringify(v2Payload)]]);
const v2Store = {
  getItem: (k) => (v2Mem.has(k) ? v2Mem.get(k) : null),
  setItem: (k, v) => v2Mem.set(k, String(v)),
};
const loadedV2 = loadSave(v2Store);
assert(loadedV2.version === CURRENT_SAVE_VERSION && loadedV2.unlockedLevel === 8, 'loadSave auto-migrates v2 storage');

// 3c. Recurring Citizen Story Consequences & Weakness Targeting
const consequenceSave = createDefaultSave();
recordMissionRun(
  consequenceSave,
  1,
  {
    stars: 0,
    score: 200,
    accuracy: 0.3,
    survived: false,
    correctCount: 3,
    totalCount: 10,
    missedScams: 4,
    evidenceDiscovered: 1,
    aiScansUsed: 0,
    peakMutation: 0.1,
    citizenName: 'Elena Rao',
    roundHistory: [
      { message: { family: 'upi_otp' }, result: { verdictCorrect: false } },
      { message: { family: 'upi_otp' }, result: { verdictCorrect: false } },
      { message: { family: 'kyc_bank' }, result: { verdictCorrect: true } },
    ],
  },
  mockStorage,
);
assert(consequenceSave.citizenTrust['Elena Rao'].status === 'compromised', 'Failed run must mark citizen compromised');
const cbRecovery = buildRecurringStoryCallback(consequenceSave, 2, { personaName: 'Zayn Kapoor' });
assert(
  cbRecovery.hasCallback &&
    cbRecovery.tone === 'recovery' &&
    cbRecovery.mutationDelta > 0 &&
    cbRecovery.recoveryTargetCitizen === 'Elena Rao',
  'Compromised earlier citizen must trigger recovery callback with mutation escalation and recovery target',
);

// Winning Case 02 with recoveredCitizenName must restore Elena Rao's trust & status and trigger ally bonus on Case 03
recordMissionRun(
  consequenceSave,
  2,
  {
    stars: 3,
    score: 2300,
    accuracy: 1.0,
    survived: true,
    correctCount: 10,
    totalCount: 10,
    missedScams: 0,
    evidenceDiscovered: 5,
    aiScansUsed: 1,
    peakMutation: 0.25,
    citizenName: 'Zayn Kapoor',
    secondaryCitizenName: 'Arav (Hostel Roommate)',
    recoveredCitizenName: 'Elena Rao',
  },
  mockStorage,
);
assert(
  consequenceSave.citizenTrust['Elena Rao'].status === 'protected' &&
    consequenceSave.citizenTrust['Elena Rao'].history.some((h) => h.outcome === 'recovered'),
  'Recovery victory must clear compromised state and log recovery history',
);
assert(
  consequenceSave.citizenTrust['Arav (Hostel Roommate)']?.status === 'protected',
  'Protection mission must also record secondary citizen trust',
);
const cbAlly = buildRecurringStoryCallback(consequenceSave, 3, { personaName: 'Vikram Shah' });
assert(
  cbAlly.hasCallback && cbAlly.tone === 'ally' && cbAlly.scanDelta === 1 && cbAlly.mutationDelta < 0,
  'High-trust protected ally must grant +1 AI Scan and lower starting mutation',
);

// 3d. Evaluated secondary objectives across mission types
assert(
  evaluateSecondaryObjective({ type: 'identity_verification' }, { survived: true, senderAudits: 3 }).bonusPoints === 150 &&
    evaluateSecondaryObjective({ type: 'identity_verification' }, { survived: true, senderAudits: 2 }).achieved === false,
  'Identity verification bonus requires >= 3 sender audits',
);
assert(
  evaluateSecondaryObjective({ type: 'network_investigation' }, { survived: true, networkLinkedCount: 3 }).achieved === true &&
    evaluateSecondaryObjective({ type: 'speed' }, { survived: true, accuracy: 0.85 }).achieved === true &&
    evaluateSecondaryObjective({ type: 'speed' }, { survived: true, accuracy: 0.7 }).achieved === false &&
    evaluateSecondaryObjective({ type: 'boss', isBoss: true }, { survived: true, missedScams: 0 }).achieved === true &&
    evaluateSecondaryObjective({ type: 'investigation' }, { survived: true, falseAlarms: 0 }).achieved === true &&
    evaluateSecondaryObjective({ type: 'investigation' }, { survived: true, falseAlarms: 1 }).achieved === false,
  'Secondary objective evaluation must accurately score every mission type',
);

// 3e. OnDeviceScorer probability validation (reject NaN, truncated, unnormalized outputs)
const testScorer = new OnDeviceScorer();
testScorer.meta = { classes: ['safe_legit', 'kyc_bank'], safe_class_index: 0 };
const okParsed = testScorer.parseProbRow(new Float32Array([0.2, 0.8]), 0, 2);
assert(Math.abs(okParsed.scamRisk - 0.8) < 1e-6 && okParsed.predictedClass === 'kyc_bank', 'Valid probs must parse cleanly');
let threwNan = false;
try {
  testScorer.parseProbRow(new Float32Array([Number.NaN, 0.5]), 0, 2);
} catch {
  threwNan = true;
}
let threwSum = false;
try {
  testScorer.parseProbRow(new Float32Array([0.1, 0.1]), 0, 2);
} catch {
  threwSum = true;
}
let threwTrunc = false;
try {
  testScorer.parseProbRow(new Float32Array([0.5]), 0, 2);
} catch {
  threwTrunc = true;
}
assert(threwNan && threwSum && threwTrunc, 'OnDeviceScorer.parseProbRow must reject NaN, unnormalized, and truncated tensors');

const weakFam = detectWeakestFamily(consequenceSave.playerPerformance, ['kyc_bank', 'upi_otp']);
assert(weakFam === 'upi_otp', `Expected weakest family upi_otp, got ${weakFam}`);
const targetedMission = generateValidatedMission({
  levelNumber: 11,
  bank,
  playerPerformance: consequenceSave.playerPerformance,
}).mission;
assert(targetedMission.targetedWeakFamily === 'upi_otp', 'Generator should record targetedWeakFamily when weak spot exists');

// Persistent generation across Worlds 1..6 (10 levels/world -> Boss on 10, 20, 50, 60; W6 starts at 51)
for (const lvNum of [6, 10, 11, 20, 50, 51, 60]) {
  const m1 = getOrCreateMission(save, lvNum, bank, mockStorage);
  assert(m1.levelNumber === lvNum && m1.messageIds.length === 10, `Generated level ${lvNum} invalid`);
  if (lvNum % LEVELS_PER_WORLD === 0) {
    assert(m1.isBoss === true, `Level ${lvNum} must be Boss`);
    const msgs = m1.messageIds.map((id) => bankById.get(id));
    assert(msgs.slice(0, 3).some((x) => x.channel === 'sms'), `Boss ${lvNum} Wave 1 must include SMS`);
    assert(msgs.slice(3, 7).some((x) => x.channel === 'whatsapp'), `Boss ${lvNum} Wave 2 must include Chat`);
    assert(msgs.slice(7, 10).some((x) => x.channel === 'email'), `Boss ${lvNum} Wave 3 must include Email`);
  }
}
assert(getWorldLevels(save, 1, bank, mockStorage).length === 10, 'World 1 must contain 10 playable levels');

// Corrupted cached mission in save.generatedMissions must recover safely without throwing
save.generatedMissions[14] = { id: 14, levelNumber: 14, worldId: 2, title: 'Broken', messageIds: ['nonexistent'] };
const healed14 = getOrCreateMission(save, 14, bank, mockStorage);
assert(healed14.levelNumber === 14 && healed14.messageIds.length === 10, 'Invalid saved mission must regenerate safely');

// Endless Pioneer achievement unlocked upon clearing Level 51
const endlessRes = recordMissionRun(
  save,
  51,
  {
    stars: 2,
    score: 1800,
    accuracy: 0.8,
    survived: true,
    correctCount: 8,
    totalCount: 10,
    missedScams: 1,
    evidenceDiscovered: 3,
    aiScansUsed: 1,
    peakMutation: 0.4,
  },
  mockStorage,
);
assert(
  save.achievements.includes('endless_pioneer') &&
    endlessRes.newAchievements.some((a) => a.id === 'endless_pioneer'),
  'Clearing Level 51 must unlock endless_pioneer achievement',
);

const reloaded = loadSave(mockStorage);
const m6AfterReload = getOrCreateMission(reloaded, 6, bank, mockStorage);
assert(
  JSON.stringify(m6AfterReload.messageIds) === JSON.stringify(save.generatedMissions[6].messageIds),
  'Generated mission roster must survive reload identically',
);
reloaded.unlockedLevel = 51;
assert(getVisibleWorlds(reloaded).length === 6, 'Endless World 6 must appear once unlocked beyond Level 50');

const afterReset = resetCampaignData(reloaded, mockStorage);
assert(
  afterReset.unlockedLevel === 1 &&
    Object.keys(afterReset.generatedMissions).length === 0 &&
    afterReset.settings.timerEnabled === false,
  'Reset keeps user settings while clearing progression and generated missions',
);

// 5. Leak-free forensic evidence extraction across ALL 204 messages
for (const m of bank) {
  const cTrue = extractMessageClues({ ...m, is_scam: true }, m.text);
  const cFalse = extractMessageClues({ ...m, is_scam: false }, m.text);
  assert(
    JSON.stringify(cTrue) === JSON.stringify(cFalse),
    `extractMessageClues must NEVER leak message.is_scam (${m.id})`,
  );
  const hasDanger = cTrue.some((c) => c.severity === 'danger');
  if (m.is_scam) {
    assert(hasDanger, `Scam message ${m.id} must yield >= 1 observable danger clue`);
  } else {
    assert(!hasDanger, `Safe message ${m.id} must not trigger contradictory danger clues`);
  }
}
const scamSample = bank.find((m) => m.is_scam);
const safeSample = bank.find((m) => !m.is_scam);
const scamClues = extractMessageClues(scamSample, scamSample.text);
const safeClues = extractMessageClues(safeSample, safeSample.text);
assert(scamClues.length >= 2, 'Scam message should yield >= 2 inspectable forensic clues');
assert(safeClues.length >= 1, 'Legit message should yield >= 1 safety/sender clue');
const senderDiscover = discoverCluesForSource(scamClues, [], 'sender');
const linkDiscover = discoverCluesForSource(scamClues, [], 'links');
assert(senderDiscover.length >= 1 && linkDiscover.length >= 1, 'Both sender and links sources should uncover clues');

// 5b. Papers, Please Official Verified Directory & Clickable Inline Evidence tests
assert(OFFICIAL_DIRECTORY.length >= 10, 'Expected >= 10 official fictional institutions in directory');
const apnaEntry = OFFICIAL_DIRECTORY.find((e) => e.id === 'apnabank');
const dirMismatch = crossCheckWithDirectory(
  'AX-APNA99',
  'ApnaBank: KYC expired! Verify at http://apna-rekyc.example.invalid/fix immediately.',
  apnaEntry,
);
assert(
  dirMismatch.status === 'mismatch' && dirMismatch.severity === 'danger' && dirMismatch.clue !== null,
  'Spoofed ApnaBank header + link must trigger Directory Discrepancy',
);
const dirVerified = crossCheckWithDirectory(
  'VD-APNABK-S',
  'ApnaBank: Rs.1,850 spent on debit card ending 3104. Never share OTP.',
  apnaEntry,
);
assert(
  dirVerified.status === 'verified' && dirVerified.severity === 'safe' && dirVerified.clue !== null,
  'Official ApnaBank header without links must verify cleanly against Directory',
);
const dirUnrelated = crossCheckWithDirectory(
  'VD-SWFPST-S',
  'SwiftPost: Parcel handed over to security desk.',
  apnaEntry,
);
assert(dirUnrelated.status === 'unrelated' && dirUnrelated.clue === null, 'Unrelated institution must return unrelated');

const inlineSegs = tokenizeClickableMessage(
  'ApnaBank: Share OTP or click http://apna-rekyc.example.invalid/fix or call +91-90000-00188 within 2 hours.',
);
const inlineKinds = new Set(inlineSegs.filter((s) => s.type === 'clue').map((s) => s.kind));
assert(
  inlineKinds.has('url') && inlineKinds.has('phone_mobile') && inlineKinds.has('credential') && inlineKinds.has('urgency'),
  'Clickable message tokenizer must expose url, phone_mobile, credential, and urgency spans',
);

// 6. Audit all modular frontend files for zero external CDN URLs
const auditFiles = [
  'src/game/campaign.js',
  'src/game/campaign_manager.js',
  'src/game/mission_generator.js',
  'src/game/mission_validator.js',
  'src/game/stars.js',
  'src/game/persistence.js',
  'src/game/story_consequences.js',
  'src/game/evidence.js',
  'src/game/directory.js',
  'src/game/sfx.js',
  'src/ui/analyst_rig.js',
  'src/ui/main_menu.js',
  'src/ui/campaign_map.js',
  'src/ui/mission_briefing.js',
  'src/ui/under_the_hood.js',
  'src/ui/cinematic.js',
  'src/main.js',
  'src/style.css',
];
for (const rel of auditFiles) {
  const txt = fs.readFileSync(path.join(root, rel), 'utf-8');
  const ext = (txt.match(/https?:\/\/[^\s'"`)]+/gi) || []).filter(
    (u) => !u.startsWith('http://127.0.0.1:8765'),
  );
  assert(ext.length === 0, `External URL found in ${rel}: ${ext.join(', ')}`);
}

console.log(
  `Campaign & Endless Pipeline tests PASS (lazy gen, leak-free 204-msg forensics, 3-stage Boss waves, safe fallback, v2->v3 sanitization, 8 types, W1-W6 persistence, 0 external URLs)`,
);
