/**
 * Runs the shipped ONNX model inside onnxruntime-web (WASM backend, under Node)
 * using the same JS feature code as the browser, and compares against Python ORT.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as ort from 'onnxruntime-web';
import { HASH_DIM, featurizeBatch } from '../src/ai/features.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const ref = JSON.parse(fs.readFileSync(path.join(__dirname, 'ort_reference.json'), 'utf-8'));
const modelBytes = fs.readFileSync(path.join(root, 'public', 'models', 'scam_detector.onnx'));

ort.env.wasm.numThreads = 1;
const session = await ort.InferenceSession.create(modelBytes, { executionProviders: ['wasm'] });

const { data, dims } = featurizeBatch(ref.texts);
const out = await session.run({ float_input: new ort.Tensor('float32', data, dims) });
const probs = out.probabilities.data;
const k = out.probabilities.dims[1];

let maxDiff = 0;
let argmaxMismatch = 0;
for (let i = 0; i < ref.texts.length; i += 1) {
  let bestJs = 0;
  let bestPy = 0;
  for (let c = 0; c < k; c += 1) {
    maxDiff = Math.max(maxDiff, Math.abs(probs[i * k + c] - ref.probs[i][c]));
    if (probs[i * k + c] > probs[i * k + bestJs]) bestJs = c;
    if (ref.probs[i][c] > ref.probs[i][bestPy]) bestPy = c;
  }
  if (bestJs !== bestPy) argmaxMismatch += 1;
}

// Occlusion-style batch on one message: original + one variant per word, single run() call.
const msg = ref.texts[10];
const words = msg.split(/\s+/);
const variants = [msg, ...words.map((_, i) => words.filter((__, j) => j !== i).join(' '))];
const vb = featurizeBatch(variants);
const occ = await session.run({ float_input: new ort.Tensor('float32', vb.data, vb.dims) });
if (occ.probabilities.dims[0] !== variants.length || vb.dims[1] !== HASH_DIM) {
  throw new Error(`Occlusion batch shape mismatch: ${occ.probabilities.dims}`);
}

console.log(`ORT-Web (WASM, Node) vs Python ORT: ${ref.texts.length} wild msgs, max prob diff=${maxDiff.toExponential(2)}, argmax mismatches=${argmaxMismatch}`);
console.log(`Occlusion batch: ${variants.length} variants scored in one run() call`);
if (maxDiff > 1e-4 || argmaxMismatch > 0) {
  throw new Error('ORT-Web output does not match Python ORT');
}
console.log('ORT-Web parity PASS');
