/**
 * Shared deterministic text feature extractor for Phishing Ground.
 *
 * Pipeline (must stay 100% identical to training/features.py):
 * 1. Lowercase text and collapse whitespace (`lower.trim().replace(/\s+/g, " ")`).
 * 2. Extract word 1-2 grams matching /[a-z0-9]+/g (prefixed with "w:").
 * 3. Extract char 3-4 grams over Unicode code points (prefixed with "c:").
 * 4. Hash each token via FNV-1a 32-bit over UTF-8 bytes into 8192 buckets.
 * 5. Apply log1p(tf), then L2-normalize into Float32Array(8192).
 */

export const HASH_DIM = 8192;
export const HASH_MASK = HASH_DIM - 1;
const FNV_OFFSET_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;
const UTF8_ENCODER = new TextEncoder();

/**
 * Compute unsigned 32-bit FNV-1a hash over UTF-8 bytes using Math.imul.
 * @param {string} text
 * @returns {number}
 */
export function fnv1a32(text) {
  const bytes = UTF8_ENCODER.encode(text);
  let h = FNV_OFFSET_BASIS;
  for (let i = 0; i < bytes.length; i += 1) {
    h = Math.imul(h ^ bytes[i], FNV_PRIME) >>> 0;
  }
  return h;
}

/**
 * Extract word 1-2 grams and Unicode-codepoint char 3-4 grams.
 * @param {string} text
 * @returns {string[]}
 */
export function iterTokens(text) {
  if (!text) return [];
  const norm = String(text).toLowerCase().trim().replace(/\s+/g, ' ');
  if (!norm) return [];

  const tokens = [];
  const words = norm.match(/[a-z0-9]+/g) || [];
  for (let i = 0; i < words.length; i += 1) {
    const w = words[i];
    tokens.push(`w:${w}`);
    if (i + 1 < words.length) {
      tokens.push(`w:${w} ${words[i + 1]}`);
    }
  }

  // Split by Unicode code points so surrogate-pair emojis match Python str indexing.
  const chars = Array.from(norm);
  if (chars.length >= 3) {
    for (let i = 0; i <= chars.length - 3; i += 1) {
      tokens.push(`c:${chars[i]}${chars[i + 1]}${chars[i + 2]}`);
    }
  }
  if (chars.length >= 4) {
    for (let i = 0; i <= chars.length - 4; i += 1) {
      tokens.push(`c:${chars[i]}${chars[i + 1]}${chars[i + 2]}${chars[i + 3]}`);
    }
  }

  return tokens;
}

/**
 * Vectorize one text message into an L2-normalized Float32Array(8192).
 * @param {string | null | undefined} text
 * @returns {Float32Array}
 */
export function featurize(text) {
  const out = new Float32Array(HASH_DIM);
  if (!text) return out;

  const tokens = iterTokens(text);
  if (tokens.length === 0) return out;

  const counts = new Float64Array(HASH_DIM);
  for (let i = 0; i < tokens.length; i += 1) {
    const bucket = fnv1a32(tokens[i]) & HASH_MASK;
    counts[bucket] += 1;
  }

  let sqSum = 0;
  for (let i = 0; i < HASH_DIM; i += 1) {
    if (counts[i] > 0) {
      const v = Math.log1p(counts[i]);
      counts[i] = v;
      sqSum += v * v;
    }
  }

  if (sqSum > 0) {
    const invNorm = 1 / Math.sqrt(sqSum);
    for (let i = 0; i < HASH_DIM; i += 1) {
      if (counts[i] > 0) {
        out[i] = counts[i] * invNorm;
      }
    }
  }

  return out;
}

/**
 * Vectorize a batch of strings into a contiguous Float32Array of shape [N, 8192].
 * @param {(string | null | undefined)[]} texts
 * @returns {{ data: Float32Array, dims: [number, number] }}
 */
export function featurizeBatch(texts) {
  const n = texts.length;
  const data = new Float32Array(n * HASH_DIM);
  for (let i = 0; i < n; i += 1) {
    const vec = featurize(texts[i]);
    data.set(vec, i * HASH_DIM);
  }
  return { data, dims: [n, HASH_DIM] };
}
