import * as ort from 'onnxruntime-web/wasm';
import { HASH_DIM, featurize, featurizeBatch } from './features.js';

function resolvePublicUrl(relPath) {
  return new URL(relPath, document.baseURI).href;
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

export class OnDeviceScorer {
  constructor() {
    this.session = null;
    this.meta = null;
    this.ready = false;
    this.loading = false;
    this.error = null;
    this.latencies = [];
    this.provider = 'wasm';
  }

  async init() {
    if (this.ready) return;
    if (this.loading) return;
    this.loading = true;
    this.error = null;

    try {
      const metaUrl = resolvePublicUrl('models/model_meta.json');
      const metaResp = await fetch(metaUrl);
      if (!metaResp.ok) {
        throw new Error(`Could not load model metadata (${metaResp.status})`);
      }
      this.meta = await metaResp.json();

      ort.env.wasm.wasmPaths = {
        mjs: resolvePublicUrl('ort/ort-wasm-simd-threaded.mjs'),
        wasm: resolvePublicUrl('ort/ort-wasm-simd-threaded.wasm'),
      };
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.proxy = false;

      const modelUrl = resolvePublicUrl(`models/${this.meta.model_file}`);
      const t0 = performance.now();
      this.session = await ort.InferenceSession.create(modelUrl, {
        executionProviders: ['wasm'],
      });
      this.loadMs = performance.now() - t0;
      this.ready = true;
    } catch (err) {
      this.error = err instanceof Error ? err.message : String(err);
      this.ready = false;
      throw err;
    } finally {
      this.loading = false;
    }
  }

  recordLatency(ms) {
    this.latencies.push(ms);
    if (this.latencies.length > 200) {
      this.latencies.shift();
    }
  }

  getLatencyStats() {
    if (this.latencies.length === 0) {
      return { count: 0, lastMs: null, p50Ms: null, p95Ms: null };
    }
    const sorted = [...this.latencies].sort((a, b) => a - b);
    const lastMs = this.latencies[this.latencies.length - 1];
    return {
      count: this.latencies.length,
      lastMs,
      p50Ms: percentile(sorted, 50),
      p95Ms: percentile(sorted, 95),
    };
  }

  async runBatchVectors(flatData, batchSize) {
    if (!this.ready || !this.session || !this.meta) {
      await this.init();
    }
    const inputName = this.meta.input_name || this.session.inputNames[0];
    const probName = this.meta.prob_output_name || this.session.outputNames[1] || this.session.outputNames[0];
    const inputTensor = new ort.Tensor('float32', flatData, [batchSize, HASH_DIM]);

    const t0 = performance.now();
    const outputs = await this.session.run({ [inputName]: inputTensor });
    const latencyMs = performance.now() - t0;
    this.recordLatency(latencyMs);

    const probTensor = outputs[probName];
    return {
      probsFlat: probTensor.data,
      numClasses: this.meta.classes.length,
      latencyMs,
    };
  }

  parseProbRow(probsFlat, rowIdx, numClasses) {
    const offset = rowIdx * numClasses;
    const probs = {};
    let bestIdx = 0;
    let bestProb = -1;
    for (let c = 0; c < numClasses; c += 1) {
      const p = probsFlat[offset + c];
      probs[this.meta.classes[c]] = p;
      if (p > bestProb) {
        bestProb = p;
        bestIdx = c;
      }
    }
    const safeIdx = this.meta.safe_class_index ?? 0;
    const scamRisk = Math.max(0, Math.min(1, 1 - probsFlat[offset + safeIdx]));
    return {
      scamRisk,
      predictedClass: this.meta.classes[bestIdx],
      predictedProb: bestProb,
      probs,
    };
  }

  async scoreMessage(text) {
    const vec = featurize(text);
    const { probsFlat, numClasses, latencyMs } = await this.runBatchVectors(vec, 1);
    const parsed = this.parseProbRow(probsFlat, 0, numClasses);
    return {
      ...parsed,
      latencyMs,
      stats: this.getLatencyStats(),
    };
  }

  /**
   * Run ONE batched inference call for original message + each single-word occlusion variant.
   */
  async explainWithOcclusion(text) {
    const rawWords = String(text ?? '').trim().split(/\s+/).filter(Boolean);
    const maxOcclusions = 42;
    const activeWords = rawWords.slice(0, maxOcclusions);

    const variants = [text];
    for (let i = 0; i < activeWords.length; i += 1) {
      const omitted = rawWords.filter((_, idx) => idx !== i).join(' ');
      variants.push(omitted);
    }

    const { data, dims } = featurizeBatch(variants);
    const { probsFlat, numClasses, latencyMs } = await this.runBatchVectors(data, dims[0]);
    const base = this.parseProbRow(probsFlat, 0, numClasses);

    const wordAttributions = rawWords.map((token, idx) => {
      if (idx >= activeWords.length) {
        return { index: idx, token, delta: 0 };
      }
      const occ = this.parseProbRow(probsFlat, idx + 1, numClasses);
      return {
        index: idx,
        token,
        delta: base.scamRisk - occ.scamRisk,
      };
    });

    const sortedScam = [...wordAttributions]
      .filter((w) => w.delta > 0.005)
      .sort((a, b) => b.delta - a.delta)
      .slice(0, 5);

    const sortedSafe = [...wordAttributions]
      .filter((w) => w.delta < -0.005)
      .sort((a, b) => a.delta - b.delta)
      .slice(0, 3);

    return {
      ...base,
      batchSize: dims[0],
      latencyMs,
      stats: this.getLatencyStats(),
      wordAttributions,
      topScamWords: sortedScam,
      topSafeWords: sortedSafe,
    };
  }
}
