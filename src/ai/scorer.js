import * as ort from 'onnxruntime-web/wasm';
import { HASH_DIM, featurize, featurizeBatch } from './features.js';

const LOCAL_OV_URL = 'http://127.0.0.1:8765';

function resolvePublicUrl(relPath) {
  return new URL(relPath, document.baseURI).href;
}

function isLocalHostContext() {
  if (typeof window === 'undefined' || !window.location) return false;
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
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
    this.initPromise = null;
    this.error = null;
    this.latenciesByEngine = {
      wasm: [],
      openvino: [],
    };
    this.engine = 'wasm'; // 'wasm' | 'openvino'
    this.localServer = {
      checked: false,
      available: false,
      isLocalOrigin: isLocalHostContext(),
      info: null,
      reason: isLocalHostContext()
        ? 'Checking local OpenVINO server...'
        : 'Disabled on hosted static build. Run locally with python server/app.py to enable.',
    };
  }

  async init() {
    if (this.ready) return;
    if (this.initPromise) return this.initPromise;

    this.loading = true;
    this.error = null;

    this.initPromise = (async () => {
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
        this.initPromise = null;
      }
    })();

    return this.initPromise;
  }

  async probeLocalOpenVino() {
    if (!isLocalHostContext()) {
      this.localServer = {
        checked: true,
        available: false,
        isLocalOrigin: false,
        info: null,
        reason: 'Hosted static build: Browser WASM only. Run locally with python server/app.py to enable Local OpenVINO.',
      };
      this.engine = 'wasm';
      return this.localServer;
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 900);
    try {
      const resp = await fetch(`${LOCAL_OV_URL}/health`, {
        method: 'GET',
        signal: controller.signal,
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const info = await resp.json();
      if (info.status === 'ok' && info.engine === 'openvino') {
        this.localServer = {
          checked: true,
          available: true,
          isLocalOrigin: true,
          info,
          reason: `Connected to local OpenVINO ${info.openvino_version} on ${info.cpu_name}`,
        };
        this.engine = 'openvino';
      } else {
        throw new Error('Unexpected /health payload');
      }
    } catch (err) {
      this.localServer = {
        checked: true,
        available: false,
        isLocalOrigin: true,
        info: null,
        reason: `Local OpenVINO server not detected on 127.0.0.1:8765 (${err instanceof Error ? err.message : 'offline'}). Start with: .\\.venv\\Scripts\\python.exe server/app.py`,
      };
      if (this.engine === 'openvino') {
        this.engine = 'wasm';
      }
    } finally {
      window.clearTimeout(timeoutId);
    }
    return this.localServer;
  }

  setEngine(nextEngine) {
    if (nextEngine === 'openvino' && !this.localServer.available) {
      return false;
    }
    if (nextEngine === 'wasm' || nextEngine === 'openvino') {
      this.engine = nextEngine;
      return true;
    }
    return false;
  }

  recordLatency(ms, engine = this.engine) {
    const arr = this.latenciesByEngine[engine] || this.latenciesByEngine.wasm;
    arr.push(ms);
    if (arr.length > 200) {
      arr.shift();
    }
  }

  getLatencyStats(engine = this.engine) {
    const arr = this.latenciesByEngine[engine] || [];
    if (arr.length === 0) {
      return { engine, count: 0, lastMs: null, p50Ms: null, p95Ms: null };
    }
    const sorted = [...arr].sort((a, b) => a - b);
    const lastMs = arr[arr.length - 1];
    return {
      engine,
      count: arr.length,
      lastMs,
      p50Ms: percentile(sorted, 50),
      p95Ms: percentile(sorted, 95),
    };
  }

  async runBatchVectorsWasm(flatData, batchSize) {
    if (!this.ready || !this.session || !this.meta) {
      await this.init();
    }
    const inputName = this.meta.input_name || this.session.inputNames[0];
    const probName = this.meta.prob_output_name || this.session.outputNames[1] || this.session.outputNames[0];
    const inputTensor = new ort.Tensor('float32', flatData, [batchSize, HASH_DIM]);

    const t0 = performance.now();
    const outputs = await this.session.run({ [inputName]: inputTensor });
    const latencyMs = performance.now() - t0;
    this.recordLatency(latencyMs, 'wasm');

    const probTensor = outputs[probName];
    return {
      probsFlat: probTensor.data,
      numClasses: this.meta.classes.length,
      latencyMs,
      engineUsed: 'wasm',
    };
  }

  async runBatchTextsOpenVino(texts) {
    const t0 = performance.now();
    const resp = await fetch(`${LOCAL_OV_URL}/score`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ texts }),
    });
    if (!resp.ok) {
      throw new Error(`Local OpenVINO server returned ${resp.status}`);
    }
    const data = await resp.json();
    const roundTripMs = performance.now() - t0;
    const inferMs = typeof data.latency_ms === 'number' ? data.latency_ms : roundTripMs;
    this.recordLatency(inferMs, 'openvino');

    const numClasses = data.classes.length;
    const flat = new Float32Array(data.probs.length * numClasses);
    for (let i = 0; i < data.probs.length; i += 1) {
      for (let c = 0; c < numClasses; c += 1) {
        flat[i * numClasses + c] = data.probs[i][c];
      }
    }
    if (!this.meta) {
      this.meta = { classes: data.classes, safe_class_index: data.safe_class_index };
    }
    return {
      probsFlat: flat,
      numClasses,
      latencyMs: inferMs,
      engineUsed: 'openvino',
    };
  }

  parseProbRow(probsFlat, rowIdx, numClasses) {
    if (!this.meta || !Array.isArray(this.meta.classes) || this.meta.classes.length !== numClasses) {
      throw new Error('Model metadata classes mismatch output tensor shape');
    }
    const offset = rowIdx * numClasses;
    if (!probsFlat || offset < 0 || offset + numClasses > probsFlat.length) {
      throw new Error('Model probability buffer truncated or out of range');
    }
    const probs = {};
    let bestIdx = 0;
    let bestProb = -1;
    let probSum = 0;
    for (let c = 0; c < numClasses; c += 1) {
      const p = probsFlat[offset + c];
      if (!Number.isFinite(p) || p < -1e-4 || p > 1 + 1e-4) {
        throw new Error(`Invalid non-finite or out-of-range probability output: ${p}`);
      }
      const clamped = Math.max(0, Math.min(1, p));
      probSum += clamped;
      probs[this.meta.classes[c]] = clamped;
      if (clamped > bestProb) {
        bestProb = clamped;
        bestIdx = c;
      }
    }
    if (probSum < 0.95 || probSum > 1.05) {
      throw new Error(`Model probabilities failed normalization check (sum=${probSum.toFixed(4)})`);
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
    let run;
    if (this.engine === 'openvino' && this.localServer.available) {
      run = await this.runBatchTextsOpenVino([text]);
    } else {
      const vec = featurize(text);
      run = await this.runBatchVectorsWasm(vec, 1);
    }
    const parsed = this.parseProbRow(run.probsFlat, 0, run.numClasses);
    return {
      ...parsed,
      engineUsed: run.engineUsed,
      latencyMs: run.latencyMs,
      stats: this.getLatencyStats(run.engineUsed),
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

    let run;
    if (this.engine === 'openvino' && this.localServer.available) {
      run = await this.runBatchTextsOpenVino(variants);
    } else {
      const { data, dims } = featurizeBatch(variants);
      run = await this.runBatchVectorsWasm(data, dims[0]);
    }

    const base = this.parseProbRow(run.probsFlat, 0, run.numClasses);
    const wordAttributions = rawWords.map((token, idx) => {
      if (idx >= activeWords.length) {
        return { index: idx, token, delta: 0 };
      }
      const occ = this.parseProbRow(run.probsFlat, idx + 1, run.numClasses);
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
      engineUsed: run.engineUsed,
      batchSize: variants.length,
      latencyMs: run.latencyMs,
      stats: this.getLatencyStats(run.engineUsed),
      wordAttributions,
      topScamWords: sortedScam,
      topSafeWords: sortedSafe,
    };
  }
}
