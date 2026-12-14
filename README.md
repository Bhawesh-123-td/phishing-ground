# Phishing Ground — Suraksha Desk

**Game for Good 2026 (CMRIT AI&DS x Intel) — Track 3: Humanity XP**

> **Live Demo:** `[Add your deployed Netlify / GitHub Pages URL here]`  
> **Privacy Guarantee:** 100% on-device AI. Messages are scored locally in your browser (ONNX Runtime Web WASM) or on your own `127.0.0.1` OpenVINO server—**never sent to any external server**.

---

## What It Is

**Phishing Ground** is an interactive scam-defense training game set at the **Suraksha Desk**. You play as a junior analyst protecting five everyday citizen personas—from a retired teacher to a first-time UPI user—against realistic SMS, chat, and email scams (in English and Roman-script Hinglish) mixed with legitimate look-alike alerts.

### Key Gameplay & AI Features
- **5 Citizen Levels:** (1) Fake KYC & Bank Alerts, (2) UPI Collect & OTP Traps, (3) Prize/Loan/Job-Task Scams, (4) Courier/Customs & Authority Scams, and (5) Mixed Boss Level.
- **Fast, Accessible Decisions:** Pick **SAFE (`S`)** or **SCAM (`F`)**, optionally tag up to 2 red flags (`1`–`6`), with an optional per-message timer, streak multipliers, and a live citizen savings meter.
- **On-Device AI Co-pilot (`Scan`, 3 per level):** Runs an exported ONNX classifier directly in the browser via local WebAssembly (`onnxruntime-web`) and explains which words drove the scam risk via **single-call batched word-occlusion**.
- **Adaptive Scammer AI:**
  1. **Family Sampler:** Softmax over your per-family error rate + exploration bonus so you keep practicing the scam types you miss most.
  2. **Mutation Engine (`m in [0, 1]`):** Applies urgency rewording, fictional shortener-style links, Hinglish phrasing, emoji padding, leetspeak, and keyword letter-spacing. `m` rises when recent accuracy exceeds `80%` and eases below `50%`. High `m` measurably degrades Co-pilot accuracy so players learn to think critically rather than blindly trusting AI.
- **Learn Cards & Skill Report:** Conservative safety tips between levels (never share OTP/PIN, verify via official app/number, report at `cybercrime.gov.in` or helpline `1930`) plus an end-screen Skill Report (per-family accuracy, false-positive rate, avg decision time, red-flag recall, weakest family advice) and an **Under the Hood** telemetry panel.
- **Strictly Fictional Content:** All brands, domains (`.example.invalid`, `.example.test`), and phone numbers (`+91-90000-00xxx`, `1800-000-01xx`) are fictional.

---

## Architecture

```mermaid
flowchart LR
  subgraph Offline["Offline Training & Intel Benchmarking (Python 3.11)"]
    T["275 Fictional Templates\n(6 classes, template split)"] --> G["data/generator.py\n(4,800 train / 1,200 test)"]
    G --> FP["training/features.py\n(UTF-8 FNV-1a 8192-d)"]
    FP --> ML["MLPClassifier (64 hidden)\n-> skl2onnx (pure ai.onnx)"]
    ML --> ONNX["public/models/scam_detector.onnx\n(2.1 MB, dynamic batch)"]
    ONNX --> OV["intel/benchmark_openvino.py\n(OpenVINO IR + CPU bench)"]
    OV --> BJ["public/benchmarks.json"]
  end

  subgraph Browser["Static Hosted Game (Vite + Vanilla JS, Zero External CDNs)"]
    UI["Suraksha Desk UI\n(5 Levels + Sampler + Mutator)"] --> FJ["src/ai/features.js\n(bit-identical FNV-1a 8192-d)"]
    FJ --> ORT["onnxruntime-web (Local WASM)\npublic/ort/*.wasm"]
    ONNX --> ORT
    ORT --> OCC["Batched Word-Occlusion\n(1 tensor call per Scan)"]
    BJ --> UTH["Under the Hood Panel\n& Skill Report"]
  end

  subgraph LocalOpt["Optional Local Engine (SHOULD)"]
    SRV["server/app.py (FastAPI)\n127.0.0.1:8765 OpenVINO CPU"]
  end

  UI -. "localhost /health toggle" .-> SRV
```

---

## How to Run Locally (Windows PowerShell)

### Prerequisites
- **Node.js** (LTS 20/22 recommended; tested on Node `v25.2.1`, npm `11.6.2`)
- **Python 3.10–3.12** (tested on Python `3.11.16`) for training, parity tests, benchmarks, and optional local OpenVINO server.

### 1. Play the Game (Static Frontend Only — No Python Needed)
```powershell
cd phishing-ground
npm install
npm run dev
```
Open the local URL printed by Vite (`http://localhost:5173/`). `postinstall` / `predev` automatically copies the ONNX Runtime Web `.wasm` and `.mjs` files into `public/ort/` so everything loads locally with zero CDN calls.

To create a static production build (`dist/`) for Netlify or GitHub Pages:
```powershell
npm run build
npm run preview
```
See [docs/DEPLOY.md](docs/DEPLOY.md) for step-by-step free deployment instructions and the post-deploy checklist.

### 2. Optional: Python Environment, Tests & Local OpenVINO Server
```powershell
cd phishing-ground
python -m venv .venv
.\.venv\Scripts\pip.exe install -r training/requirements.txt -r intel/requirements.txt

# Run Python <-> JS feature parity, ORT-Web parity, and game core checks
.\.venv\Scripts\python.exe training/test_parity.py
node training/test_parity.mjs
node training/test_ortweb_node.mjs
node training/test_game_core.mjs

# Optional: start the local OpenVINO FastAPI server (unlocks Engine toggle on localhost)
.\.venv\Scripts\python.exe server/app.py
```

---

## Measured Results

All numbers below were measured directly on this machine (`Intel(R) Core(TM) i7-8550U CPU @ 1.80GHz`, Windows, Python `3.11.16`, `scikit-learn 1.9.1`, `onnxruntime 1.32.0`, `onnxruntime-web 1.31.1`, `openvino 2026.5.1`). Full artifacts live in [eval/results.json](eval/results.json) and [public/benchmarks.json](public/benchmarks.json).

### 1. Feature & Runtime Parity
| Check | Scope | Max Abs Diff | Argmax Mismatches |
|---|---|---:|---:|
| Python vs JS FNV-1a 8192-d features | 10 shared fixtures (ASCII, Hinglish, `₹`, emojis) | `0.00e+00` | — |
| `scikit-learn` vs Python ONNX Runtime | Batches 1, 8, 32 + 1,200 test + 60 wild | `2.98e-07` | `0` |
| Python ORT vs `onnxruntime-web` (WASM) | 60 hand-written wild messages | `2.38e-07` | `0` |
| Python ORT vs OpenVINO CPU (FP32 IR) | 60 hand-written wild messages | `2.38e-07` | `0` |

### 2. Classification Accuracy (Template-Level Split & Wild Set)
| Evaluation Set | Count | 6-Class Acc | 6-Class Macro-F1 | Binary Scam Acc | Legit FPR | Scam Evasion (`m=0`) |
|---|---:|---:|---:|---:|---:|---:|
| **Unseen-Template Test** (55 unseen templates, 0 overlap) | 1,200 | `0.9283` | `0.9277` | `0.9650` | `0.0000` | `0.0420` |
| **Hand-Written Wild Eval** (non-template) | 60 | `0.9833` | `0.9833` | `1.0000` | `0.0000` | `0.0000` |

### 3. Adversarial Mutation Evasion Sweep (`m = 0, 0.5, 1.0`)
Share of scam messages misclassified as `safe_legit` (`argmax == safe_legit`) using the exact in-game mutator (`src/game/mutator.js`):

| Scam Evaluation Set | `m = 0.0` | `m = 0.5` | `m = 1.0` | Mean Scam Risk (`m=0 -> 1`) |
|---|---:|---:|---:|---:|
| **Unseen-Template Scams** (`n = 1,000`) | `4.2%` (`0.0420`) | `8.8%` (`0.0880`) | `21.5%` (`0.2150`) | `0.9315 -> 0.8038` |
| **Hand-Written Wild Scams** (`n = 50`) | `0.0%` (`0.0000`) | `2.0%` (`0.0200`) | `14.0%` (`0.1400`) | `0.9521 -> 0.8406` |

---

## Intel Technology Integration

1. **Pure Core-ONNX Export for OpenVINO Compatibility:** `LogisticRegression` via `skl2onnx` emits `ai.onnx.ml.LinearClassifier`, which OpenVINO's ONNX frontend does not natively convert. We trained a lightweight 2-layer `MLPClassifier` (`8192 -> 64 -> 6`, `2,099,889` bytes) and stripped the trivial `[0..5]` `ArrayFeatureExtractor` lookup so `scam_detector.onnx` uses **pure core `ai.onnx` ops** (`Cast`, `MatMul`, `Add`, `Relu`, `Softmax`, `Identity`, `ArgMax`, `Reshape`).
2. **OpenVINO IR Conversion & Parity Verification:** [intel/benchmark_openvino.py](intel/benchmark_openvino.py) converts `scam_detector.onnx` to FP32 OpenVINO IR (`intel/ir/scam_detector.xml`/`.bin`), verifies exact probability parity against ONNX Runtime CPU (`max_prob_diff = 2.38e-07`, `0` argmax mismatches), and queries OpenVINO `FULL_DEVICE_NAME`.
3. **Honest CPU Benchmark Comparison** (measured on `Intel(R) Core(TM) i7-8550U CPU @ 1.80GHz`, warmed up, 200–400 repetitions):

| Batch Size | ORT CPU p50 / p95 | ORT Throughput (p50) | OpenVINO CPU p50 / p95 | OpenVINO Throughput (p50) | OpenVINO vs ORT (p50) |
|---:|---:|---:|---:|---:|---:|
| **1** | `0.083 ms` / `0.097 ms` | `12,107 msgs/s` | `0.369 ms` / `0.597 ms` | `2,711 msgs/s` | `0.22x` |
| **8** | `0.120 ms` / `0.179 ms` | `66,473 msgs/s` | `1.080 ms` / `1.213 ms` | `7,406 msgs/s` | `0.11x` |
| **32** | `0.266 ms` / `0.531 ms` | `120,301 msgs/s` | `1.332 ms` / `3.081 ms` | `24,029 msgs/s` | `0.20x` |

> **Honest Result:** On this small 2-layer dynamic-batch MLP, OpenVINO CPU was **not faster** than ONNX Runtime CPU on p50 latency because per-call dynamic-shape dispatch overhead dominates tiny MatMuls. Both run in ~`0.1–1.5 ms` per batch on Intel CPU, and this finding is reported transparently in `public/benchmarks.json` and the in-game **Under the Hood** panel.
4. **Optional Local OpenVINO Server:** [server/app.py](server/app.py) serves the OpenVINO CPU model on `127.0.0.1:8765`. When running locally, the game detects `/health` and unlocks the **Browser WASM / Local OpenVINO** Engine toggle; on static hosted builds, the toggle stays disabled with an explanatory tooltip and zero extra network requests.

### How to Reproduce Benchmarks & Evals
```powershell
cd phishing-ground
# 1. Regenerate dataset & retrain/export ONNX model
.\.venv\Scripts\python.exe data/generator.py
.\.venv\Scripts\python.exe training/train.py

# 2. Run OpenVINO conversion, parity check, and CPU benchmarks -> public/benchmarks.json
.\.venv\Scripts\python.exe intel/benchmark_openvino.py

# 3. Run adversarial mutation evasion sweep (m = 0, 0.5, 1.0) -> eval/results.json
node training/eval_evasion.mjs
```

---

## Limitations (Honest Assessment)
- **Synthetic Training Distribution:** The model is trained on 275 authored templates (split cleanly by template). Real-world scammers invent novel phrasing outside these patterns.
- **Linkless Hinglish & Calm Social Engineering:** On the unseen-template test set, 42/1,000 scams slipped past at `m = 0`—specifically calm, linkless authority impersonation and Hinglish OTP requests without URLs.
- **Adversarial Obfuscation:** High mutation (`m = 1.0`: leetspeak + letter spacing) raises evasion to `21.5%` on unseen templates (`14.0%` on wild scams), reinforcing why the AI Co-pilot is an assistant rather than an oracle.
- **Initial Download Size:** First load downloads ~17 MB (the local ONNX Runtime WASM binary + 2.1 MB ONNX model) so the game works without any external CDN.
- **No Cloud Telemetry:** Progress and Skill Report live in browser memory for the current shift and reset on page reload.

---

## License
MIT — see [LICENSE](LICENSE).
