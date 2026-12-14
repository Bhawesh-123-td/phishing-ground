/**
 * Deterministic unit test for P2 Game Core:
 * - Validates game_messages.json integrity & fictional-only URLs
 * - Verifies adaptive softmax family sampler shifts weight toward weak families
 * - Verifies scoring, streak multipliers, missed-scam loss, and false-alarm penalty
 * - Verifies zero external CDN URLs in frontend source files
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LEVELS, RED_FLAGS } from '../src/game/levels.js';
import {
  computeFamilyProbabilities,
  createFamilyStats,
  generateSafeSlots,
  pickNextMessage,
  recordFamilyOutcome,
} from '../src/game/sampler.js';
import { evaluateAnswer } from '../src/game/scoring.js';
import { createSeededRng, mutateMessage, updateMutationIntensity } from '../src/game/mutator.js';
import { computeSkillMetrics } from '../src/ui/skill_report.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const bank = JSON.parse(fs.readFileSync(path.join(root, 'src', 'data', 'game_messages.json'), 'utf-8'));
if (bank.length < 150) {
  throw new Error(`Expected >= 150 curated game messages, got ${bank.length}`);
}

for (const msg of bank) {
  const urls = msg.text.match(/https?:\/\/[^\s,;]+/gi) || [];
  for (const u of urls) {
    if (!u.includes('.example.invalid') && !u.includes('.example.test')) {
      throw new Error(`Non-fictional URL in game bank (${msg.id}): ${u}`);
    }
  }
  for (const f of msg.flags) {
    if (!RED_FLAGS.includes(f)) {
      throw new Error(`Unknown red flag ${f} in ${msg.id}`);
    }
  }
}

// Adaptive sampler check: errors on upi_otp must raise upi_otp probability above kyc_bank in Level 3
const stats = createFamilyStats();
recordFamilyOutcome(stats, 'kyc_bank', true);
recordFamilyOutcome(stats, 'kyc_bank', true);
recordFamilyOutcome(stats, 'upi_otp', false);
recordFamilyOutcome(stats, 'upi_otp', false);

const lv3 = LEVELS[2];
const dist = computeFamilyProbabilities(stats, lv3.activeScamFamilies, lv3.primaryFamily);
const pUpi = dist.find((d) => d.family === 'upi_otp').prob;
const pKyc = dist.find((d) => d.family === 'kyc_bank').prob;
if (!(pUpi > pKyc)) {
  throw new Error(`Expected adaptive sampler p(upi_otp)=${pUpi} > p(kyc_bank)=${pKyc}`);
}

// Simulate a full 10-message Level 1 round
const lv1 = LEVELS[0];
const usedIds = new Set();
const safeSlots = generateSafeSlots(lv1.roundSize, lv1.safeCount);
if (safeSlots.size !== lv1.safeCount) {
  throw new Error(`Expected ${lv1.safeCount} safe slots, got ${safeSlots.size}`);
}

let score = 0;
let streak = 0;
let savings = lv1.startingSavings;
for (let i = 0; i < lv1.roundSize; i += 1) {
  const { message } = pickNextMessage({
    bank,
    usedIds,
    level: lv1,
    slotIndex: i,
    safeSlots,
    familyStats: stats,
  });
  const choice = message.is_scam ? 'scam' : 'safe';
  const res = evaluateAnswer({
    message,
    choice,
    selectedFlags: message.flags.slice(0, 2),
    level: lv1,
    streak,
    timedBonusOk: true,
  });
  if (!res.verdictCorrect || res.savingsDelta !== 0) {
    throw new Error(`Unexpected penalty on correct answer at slot ${i}`);
  }
  score += res.pointsDelta;
  streak = res.nextStreak;
}
if (usedIds.size !== lv1.roundSize || savings !== lv1.startingSavings || score <= 1000) {
  throw new Error(`Unexpected round totals: unique=${usedIds.size}, savings=${savings}, score=${score}`);
}

// Check missed scam & false alarm penalties
const sampleScam = bank.find((m) => m.is_scam);
const missed = evaluateAnswer({
  message: sampleScam,
  choice: 'safe',
  selectedFlags: [],
  level: lv1,
  streak: 4,
  timedBonusOk: true,
});
if (missed.outcome !== 'missed_scam' || missed.savingsDelta !== -lv1.scamPenalty || missed.nextStreak !== 0) {
  throw new Error(`Missed scam evaluation failed: ${JSON.stringify(missed)}`);
}

const sampleSafe = bank.find((m) => !m.is_scam);
const falseAlarm = evaluateAnswer({
  message: sampleSafe,
  choice: 'scam',
  selectedFlags: ['Urgency'],
  level: lv1,
  streak: 3,
  timedBonusOk: true,
});
if (falseAlarm.outcome !== 'false_alarm' || falseAlarm.savingsDelta !== -lv1.falseAlarmPenalty) {
  throw new Error(`False alarm evaluation failed: ${JSON.stringify(falseAlarm)}`);
}

// Verify all 5 levels and learn cards exist
if (LEVELS.length !== 5) {
  throw new Error(`Expected 5 levels, got ${LEVELS.length}`);
}
for (const lv of LEVELS) {
  if (!lv.learnCard || lv.learnCard.tips.length !== 3) {
    throw new Error(`Level ${lv.id} missing 3-tip learnCard`);
  }
}

// Verify mutation engine rises above 80% accuracy and falls below 50%
const mUp = updateMutationIntensity(0.2, [true, true, true, true, true], 5);
const mDown = updateMutationIntensity(0.5, [false, false, false, true, false], 5);
if (!(mUp > 0.2) || !(mDown < 0.5)) {
  throw new Error(`Unexpected mutation intensity updates: mUp=${mUp}, mDown=${mDown}`);
}

const mutSample = mutateMessage(
  'URGENT ApnaBank KYC expires today! Verify at http://verify-kyc.example.invalid/login',
  1.0,
  { isScam: true, rng: createSeededRng(123) },
);
if (mutSample.text === 'URGENT ApnaBank KYC expires today! Verify at http://verify-kyc.example.invalid/login') {
  throw new Error('Expected m=1.0 mutation to alter scam text');
}
const mutSafe = mutateMessage('Never share OTP with anyone.', 1.0, { isScam: false });
if (mutSafe.text !== 'Never share OTP with anyone.') {
  throw new Error('Safe messages must never be mutated');
}

// Verify Skill Report metrics computation
const skill = computeSkillMetrics([
  { message: sampleScam, decisionMs: 3000, result: { verdictCorrect: true, outcome: 'correct', matchedFlags: sampleScam.flags.slice(0, 1) } },
  { message: sampleSafe, decisionMs: 5000, result: { verdictCorrect: false, outcome: 'false_alarm', matchedFlags: [] } },
]);
if (skill.total !== 2 || skill.fpr !== 1 || Math.abs(skill.avgDecisionSec - 4) > 1e-6) {
  throw new Error(`Unexpected skill metrics: ${JSON.stringify(skill)}`);
}

// Verify reference environment & character image assets exist
const requiredAssets = [
  'public/assets/desk-workspace.jpg',
  'public/assets/character-analyst.jpg',
];
for (const rel of requiredAssets) {
  const full = path.join(root, rel);
  if (!fs.existsSync(full) || fs.statSync(full).size === 0) {
    throw new Error(`Missing required game visual asset: ${rel}`);
  }
}

// Check frontend source files for zero external http(s) CDN URLs (loopback 127.0.0.1 allowed for optional local OpenVINO)
const uiFiles = [
  'index.html',
  'src/style.css',
  'src/main.js',
  'src/ai/scorer.js',
  'src/ai/features.js',
  'src/ui/under_the_hood.js',
  'src/ui/skill_report.js',
  'src/ui/cinematic.js',
  'src/game/mutator.js',
  'src/game/levels.js',
];
for (const rel of uiFiles) {
  const content = fs.readFileSync(path.join(root, rel), 'utf-8');
  const extUrls = (content.match(/https?:\/\/[^\s'"`)]+/gi) || []).filter(
    (u) => !u.startsWith('http://127.0.0.1:8765'),
  );
  if (extUrls.length > 0) {
    throw new Error(`External URL found in ${rel}: ${extUrls.join(', ')}`);
  }
}

console.log(
  `P2 Game Core unit checks PASS (${bank.length} messages, p_upi=${pUpi.toFixed(3)} > p_kyc=${pKyc.toFixed(3)}, simulated L1 score=${score}, 0 external URLs)`,
);
