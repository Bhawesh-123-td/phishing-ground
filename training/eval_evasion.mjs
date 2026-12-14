/**
 * Measure model evasion rate (share of scam messages misclassified as safe_legit)
 * at mutation intensities m = 0.0, 0.5, 1.0 using the exact game mutator + JS features + ONNX model.
 * Updates eval/results.json in place.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as ort from 'onnxruntime-web';
import { featurizeBatch } from '../src/ai/features.js';
import { createSeededRng, mutateMessage } from '../src/game/mutator.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const meta = JSON.parse(fs.readFileSync(path.join(root, 'public', 'models', 'model_meta.json'), 'utf-8'));
const modelBytes = fs.readFileSync(path.join(root, 'public', 'models', meta.model_file));
const resultsPath = path.join(root, 'eval', 'results.json');
const results = JSON.parse(fs.readFileSync(resultsPath, 'utf-8'));

const testScams = fs
  .readFileSync(path.join(root, 'data', 'test.jsonl'), 'utf-8')
  .split(/\r?\n/)
  .filter(Boolean)
  .map((line) => JSON.parse(line))
  .filter((r) => r.label !== 'safe_legit');

const wildScams = JSON.parse(fs.readFileSync(path.join(root, 'data', 'wild_eval.json'), 'utf-8')).filter(
  (r) => r.label !== 'safe_legit',
);

ort.env.wasm.numThreads = 1;
const session = await ort.InferenceSession.create(modelBytes, { executionProviders: ['wasm'] });
const safeIdx = meta.safe_class_index ?? 0;
const numClasses = meta.classes.length;

async function evalAtIntensity(rows, m, seedOffset) {
  const rng = createSeededRng(20260401 + seedOffset);
  const mutatedTexts = rows.map((r) => mutateMessage(r.text, m, { isScam: true, rng }).text);
  const { data, dims } = featurizeBatch(mutatedTexts);
  const out = await session.run({ [meta.input_name]: new ort.Tensor('float32', data, dims) });
  const probs = out[meta.prob_output_name].data;

  let evadedArgmax = 0;
  let evadedRiskBelow50 = 0;
  let riskSum = 0;

  for (let i = 0; i < rows.length; i += 1) {
    const offset = i * numClasses;
    let bestC = 0;
    let bestP = -1;
    for (let c = 0; c < numClasses; c += 1) {
      const p = probs[offset + c];
      if (p > bestP) {
        bestP = p;
        bestC = c;
      }
    }
    const scamRisk = 1 - probs[offset + safeIdx];
    riskSum += scamRisk;
    if (bestC === safeIdx) evadedArgmax += 1;
    if (scamRisk < 0.5) evadedRiskBelow50 += 1;
  }

  return {
    m,
    scam_count: rows.length,
    evasion_rate_argmax_safe: Number((evadedArgmax / rows.length).toFixed(4)),
    evasion_rate_risk_lt_0_5: Number((evadedRiskBelow50 / rows.length).toFixed(4)),
    mean_scam_risk: Number((riskSum / rows.length).toFixed(4)),
  };
}

const intensities = [0.0, 0.5, 1.0];
const unseenSweep = {};
const wildSweep = {};

for (let i = 0; i < intensities.length; i += 1) {
  const m = intensities[i];
  const key = `m_${m.toFixed(1)}`;
  unseenSweep[key] = await evalAtIntensity(testScams, m, 100 + i * 17);
  wildSweep[key] = await evalAtIntensity(wildScams, m, 500 + i * 17);
}

results.evasion_by_mutation = {
  seed: 20260401,
  unseen_template_scams: unseenSweep,
  wild_scams: wildSweep,
  honest_note:
    'Evasion rate = share of scam messages misclassified as safe_legit. Higher mutation intensity m breaks word/char n-grams via leetspeak, Hinglish, and letter spacing, reducing Co-pilot reliability.',
};

fs.writeFileSync(resultsPath, `${JSON.stringify(results, null, 2)}\n`, 'utf-8');
console.log('=== Evasion Sweep (Unseen-Template Scams, n=' + testScams.length + ') ===');
console.table(Object.values(unseenSweep));
console.log('=== Evasion Sweep (Wild Scams, n=' + wildScams.length + ') ===');
console.table(Object.values(wildSweep));
