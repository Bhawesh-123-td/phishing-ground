/**
 * Deterministic unit tests for Campaign, Endless Generator, Validator, Stars,
 * Persistence, Evidence, and external-URL security audit.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BOSS_STAGES, WORLDS, getBossStageForSlot, getMissionProfile } from '../src/game/campaign.js';
import { ANALYST_RANKS, computeAnalystRank, computeMissionStars } from '../src/game/stars.js';
import {
  createDefaultSave,
  getCompletedCount,
  getTotalStars,
  isLevelUnlocked,
  loadSave,
  recordMissionRun,
  resetCampaignData,
} from '../src/game/persistence.js';
import { discoverCluesForSource, extractMessageClues } from '../src/game/evidence.js';
import { validateMission } from '../src/game/mission_validator.js';
import { generateValidatedMission } from '../src/game/mission_generator.js';
import { getOrCreateMission, getVisibleWorlds } from '../src/game/campaign_manager.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

const bank = JSON.parse(fs.readFileSync(path.join(root, 'src', 'data', 'game_messages.json'), 'utf-8'));
const bankById = new Map(bank.map((m) => [m.id, m]));

// 1. Campaign structure & Worlds 1-5
assert(WORLDS.length === 5, `Expected 5 campaign worlds, got ${WORLDS.length}`);
assert(WORLDS.every((w) => w.playable === true), 'All 5 campaign worlds should be playable when unlocked');
for (const id of [1, 2, 3, 4, 5]) {
  const p = getMissionProfile(id);
  assert(p.objectives.length === 3, `Mission ${id} missing 3 objectives`);
}
assert(BOSS_STAGES.length === 3, 'Expected 3 boss stages');
assert(getBossStageForSlot(0).preferredChannel === 'sms', 'Boss stage 1 should start on SMS');
assert(getBossStageForSlot(4).preferredChannel === 'whatsapp', 'Boss stage 2 should escalate to Chat');
assert(getBossStageForSlot(8).preferredChannel === 'email', 'Boss stage 3 should strike via Email');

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
assert(computeAnalystRank(15).rank.title === 'Chief Security Officer', '15 stars should be Chief Security Officer');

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

// Persistent generation across Worlds 2..6
for (const lvNum of [6, 10, 15, 21, 26]) {
  const m1 = getOrCreateMission(save, lvNum, bank, mockStorage);
  assert(m1.levelNumber === lvNum && m1.messageIds.length === 10, `Generated level ${lvNum} invalid`);
  if (lvNum % 5 === 0) assert(m1.isBoss === true, `Level ${lvNum} must be Boss`);
}
const reloaded = loadSave(mockStorage);
const m6AfterReload = getOrCreateMission(reloaded, 6, bank, mockStorage);
assert(
  JSON.stringify(m6AfterReload.messageIds) === JSON.stringify(save.generatedMissions[6].messageIds),
  'Generated mission roster must survive reload identically',
);
reloaded.unlockedLevel = 26;
assert(getVisibleWorlds(reloaded).length === 6, 'Endless World 6 must appear once unlocked beyond Level 25');

const afterReset = resetCampaignData(reloaded, mockStorage);
assert(
  afterReset.unlockedLevel === 1 &&
    Object.keys(afterReset.generatedMissions).length === 0 &&
    afterReset.settings.timerEnabled === false,
  'Reset keeps user settings while clearing progression and generated missions',
);

// 5. Evidence clue extraction on real game messages
const scamSample = bank.find((m) => m.is_scam);
const safeSample = bank.find((m) => !m.is_scam);
const scamClues = extractMessageClues(scamSample, scamSample.text);
const safeClues = extractMessageClues(safeSample, safeSample.text);
assert(scamClues.length >= 2, 'Scam message should yield >= 2 inspectable forensic clues');
assert(safeClues.length >= 1, 'Legit message should yield >= 1 safety/sender clue');
const senderDiscover = discoverCluesForSource(scamClues, [], 'sender');
const linkDiscover = discoverCluesForSource(scamClues, [], 'links');
assert(senderDiscover.length >= 1 && linkDiscover.length >= 1, 'Both sender and links sources should uncover clues');

// 6. Audit all modular frontend files for zero external CDN URLs
const auditFiles = [
  'src/game/campaign.js',
  'src/game/campaign_manager.js',
  'src/game/mission_generator.js',
  'src/game/mission_validator.js',
  'src/game/stars.js',
  'src/game/persistence.js',
  'src/game/evidence.js',
  'src/game/sfx.js',
  'src/ui/analyst_rig.js',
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
  `Campaign & Endless Pipeline tests PASS (validator, procedural generator W2-W6, replay/reload persistence, 7 ranks, 0 external URLs)`,
);
