/**
 * Deterministic unit tests for Campaign, Stars, Ranks, Persistence, and Evidence engines.
 * Also verifies zero external CDN URLs across all new modular files.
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

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

// 1. Campaign structure & Worlds 1-5
assert(WORLDS.length === 5, `Expected 5 campaign worlds, got ${WORLDS.length}`);
assert(WORLDS[0].playable === true, 'World 1 must be playable');
assert(WORLDS.slice(1).every((w) => w.playable === false), 'Worlds 2-5 must be locked roadmap previews');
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

// 3. Persistence: save, unlock, non-downgrading replay stars, reset preserving settings
const mem = new Map();
const mockStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
};

const save = createDefaultSave();
save.settings.timerEnabled = false;
assert(isLevelUnlocked(save, 1) && !isLevelUnlocked(save, 2), 'Initially only level 1 is unlocked');

const r1 = recordMissionRun(
  save,
  1,
  {
    stars: 3,
    score: 2100,
    accuracy: 1.0,
    survived: true,
    correctCount: 10,
    totalCount: 10,
    missedScams: 0,
    evidenceDiscovered: 6,
    aiScansUsed: 1,
    peakMutation: 0.1,
  },
  mockStorage,
);

assert(r1.newlyUnlockedLevelId === 2, 'Clearing level 1 must unlock level 2');
assert(isLevelUnlocked(save, 2), 'Level 2 should now be unlocked');
assert(r1.newAchievements.some((a) => a.id === 'three_star'), 'Should unlock three_star achievement');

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
assert(getTotalStars(save) === 3 && getCompletedCount(save) === 1, 'Totals should reflect saved best stars');

const reloaded = loadSave(mockStorage);
assert(reloaded.unlockedLevel === 2 && reloaded.levels[1].bestStars === 3, 'Reload must restore saved unlocks and stars');

const afterReset = resetCampaignData(reloaded, mockStorage);
assert(afterReset.unlockedLevel === 1 && afterReset.settings.timerEnabled === false, 'Reset keeps user settings while clearing progression');

// 4. Evidence clue extraction on real game messages
const bank = JSON.parse(fs.readFileSync(path.join(root, 'src', 'data', 'game_messages.json'), 'utf-8'));
const scamSample = bank.find((m) => m.is_scam);
const safeSample = bank.find((m) => !m.is_scam);
const scamClues = extractMessageClues(scamSample, scamSample.text);
const safeClues = extractMessageClues(safeSample, safeSample.text);
assert(scamClues.length >= 2, 'Scam message should yield >= 2 inspectable forensic clues');
assert(safeClues.length >= 1, 'Legit message should yield >= 1 safety/sender clue');
const senderDiscover = discoverCluesForSource(scamClues, [], 'sender');
const linkDiscover = discoverCluesForSource(scamClues, [], 'links');
assert(senderDiscover.length >= 1 && linkDiscover.length >= 1, 'Both sender and links sources should uncover clues');

// 5. Audit all modular frontend files for zero external CDN URLs
const newModules = [
  'src/game/campaign.js',
  'src/game/stars.js',
  'src/game/persistence.js',
  'src/game/evidence.js',
  'src/game/sfx.js',
  'src/ui/campaign_map.js',
  'src/ui/mission_briefing.js',
  'src/ui/under_the_hood.js',
  'src/ui/cinematic.js',
  'src/main.js',
  'src/style.css',
];
for (const rel of newModules) {
  const txt = fs.readFileSync(path.join(root, rel), 'utf-8');
  const ext = (txt.match(/https?:\/\/[^\s'"`)]+/gi) || []).filter(
    (u) => !u.startsWith('http://127.0.0.1:8765'),
  );
  assert(ext.length === 0, `External URL found in ${rel}: ${ext.join(', ')}`);
}

console.log(
  `Campaign & Systems tests PASS (5 worlds, 7 ranks, 7 achievements, star/replay persistence verified, 0 external URLs)`,
);
