/**
 * JavaScript (Node) parity test for shared FNV-1a 8192-bucket feature extraction.
 * Imports the exact src/ai/features.js module used by the browser game.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HASH_DIM, featurize, featurizeBatch, fnv1a32, iterTokens } from '../src/ai/features.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixturesPath = path.join(__dirname, 'parity_fixtures.json');
const fixtures = JSON.parse(fs.readFileSync(fixturesPath, 'utf-8'));

for (const item of fixtures.fnv1a_known_vectors) {
  const got = fnv1a32(item.input);
  if (got !== item.expected_u32) {
    throw new Error(`FNV-1a mismatch for ${JSON.stringify(item.input)}: got ${got}, expected ${item.expected_u32}`);
  }
}

const refs = fixtures.reference_vectors;
if (!Array.isArray(refs) || refs.length === 0) {
  throw new Error('reference_vectors is empty in parity_fixtures.json; run python test_parity.py --write-ref first.');
}

const texts = refs.map((r) => r.text);
const batch = featurizeBatch(texts);
if (batch.dims[0] !== refs.length || batch.dims[1] !== HASH_DIM) {
  throw new Error(`Unexpected batch dims: ${JSON.stringify(batch.dims)}`);
}

let maxDiff = 0;
for (let i = 0; i < refs.length; i += 1) {
  const ref = refs[i];
  const tokens = iterTokens(ref.text);
  if (tokens.length !== ref.token_count) {
    throw new Error(`token_count mismatch at ${i}: got ${tokens.length}, expected ${ref.token_count}`);
  }
  const head = tokens.slice(0, 8);
  if (JSON.stringify(head) !== JSON.stringify(ref.tokens_head)) {
    throw new Error(`tokens_head mismatch at ${i}: got ${JSON.stringify(head)}, expected ${JSON.stringify(ref.tokens_head)}`);
  }

  const single = featurize(ref.text);
  const expectedSparse = ref.sparse;
  const expectedKeys = new Set(Object.keys(expectedSparse).map(Number));

  for (let b = 0; b < HASH_DIM; b += 1) {
    const expectedVal = expectedSparse[String(b)] ?? 0;
    const singleVal = single[b];
    const batchVal = batch.data[i * HASH_DIM + b];

    if (singleVal !== batchVal) {
      throw new Error(`Single vs batch mismatch at msg ${i}, bucket ${b}`);
    }
    if ((singleVal !== 0) !== expectedKeys.has(b)) {
      throw new Error(`Non-zero bucket mismatch at msg ${i}, bucket ${b}: js=${singleVal}, py=${expectedVal}`);
    }
    const diff = Math.abs(singleVal - expectedVal);
    if (diff > maxDiff) maxDiff = diff;
    if (diff > 1e-6) {
      throw new Error(`Float32 diff ${diff} > 1e-6 at msg ${i}, bucket ${b}: js=${singleVal}, py=${expectedVal}`);
    }
  }
}

console.log(`JS feature parity PASS (${refs.length} messages, max_diff=${maxDiff.toExponential(2)})`);
