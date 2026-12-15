# Phishing Ground — Cipher Desk

**Game for Good 2026 (CMRIT AI&DS x Intel) — Track 3: Humanity XP**

> **Live Demo:** https://bhawesh-123-td.github.io/phishing-ground/  
> **Privacy Guarantee:** 100% on-device AI. Messages are scored locally in your browser (`onnxruntime-web` WASM) or via an optional local `127.0.0.1:8765` Intel OpenVINO server—**zero external APIs, zero cloud calls, zero CDNs**.

---

## What It Is

**Phishing Ground — Cipher Desk** is a story-driven cybersecurity investigation game inspired by fixed-camera desk games (*Papers, Please*), multi-world progression maps, and consequential storytelling. You play as night analyst **Cris**, protecting citizens from realistic SMS, WhatsApp/Chat, and email scams (English and Roman-script Hinglish) mixed with legitimate look-alike alerts.

### Complete Player Flow
`Black Screen` → `5-Scene Opening Cinematic` → `Main Menu Hub` → `Scrollable 10-Node Campaign Map` → `Mission Briefing` → `16-Beat Seated Workstation Arrival` → `Fixed-Camera Interactive Desk` → `Results, Stars, Ranks & Skill Report`

### Campaign & Mission Architecture
- **5 Handcrafted Opening Cases (Levels 1–5):**
  1. **Elena Rao** (Retired Teacher) — *Fake KYC & Bank Alerts* (`Standard Investigation`)
  2. **Zayn Kapoor + Arav** (College Student & Roommate) — *UPI Collect & OTP Traps* (`Multi-Citizen Protection`)
  3. **Vikram Shah** (Shopkeeper) — *Prize, Loan & Job-Task Scams* (`Evidence Hunt`)
  4. **Rohan Das** (Gig Delivery Rider) — *Courier, Customs & Authority Scams* (`Time Pressure · 15s`)
  5. **Maya Sen** (First-Time UPI User) — *Mixed Multi-Channel Surge* (`Mid-Shift Boss · SMS → Chat → Email`)
- **Lazy Offline Constrained Procedural Expansion (Levels 6–50 + Endless 51+):**
  - **5 Core Worlds × 10 Levels (`1–50`):** *World 1: First Contact (`1–10`)*, *World 2: Digital Streets (`11–20`)*, *World 3: Bank District (`21–30`)*, *World 4: Identity Crisis (`31–40`)*, *World 5: Dark Network (`41–50`)*, followed by unlimited **World 6+ Endless Sectors (`51+`)**.
  - **Lazy Generation & Persistence:** Browsing the Campaign Map or Settings uses lightweight read-only previews (`getLevelPreview`). Full procedural missions are generated, validated (`src/game/mission_validator.js`), and cached in `localStorage` (`v3` save format with safe `v1/v2 → v3` migration and corrupt-save recovery) only when you open an unlocked briefing or start that level, so your measured weak scam families shape future cases and browser reloads preserve exact mission rosters.
  - **Strict Validation & Safe Fallback:** Rejects missing schema fields, duplicate signatures, non-fictional URLs, ambiguous scams without observable clues, contradictory safe messages, and malformed Boss stages, with a deterministic validated fallback so players can never get soft-locked.
- **8 Distinct Mission Mechanics:** `Standard Investigation`, `Evidence Hunt`, `Time Pressure`, `Multi-Channel Investigation`, `Identity Verification` (+20 pts sender-audit bonus), `Multi-Citizen Protection`, `Network Investigation` (cross-alert threat pattern linking), and 3-Stage `World Boss` (`SMS → Chat → Email`), each with an evaluated **Bonus Objective (+150 pts)**.
- **7 Interactive Desk Objects:** Laptop (active message terminal, flags & verdicts), Desk Lamp (Settings & Intel Under the Hood), Glowing Blue Mouse (On-Device AI Scan), Diegetic Desk Smartphone (SMS/Chat Caller-ID Interceptor), Wireless Keyboard (Hotkey & Mutation Telemetry Console), Field Evidence Notebook, and Citizen Case Dossier.
- **Mechanical Recurring Citizen Consequences:** Protecting citizens builds persistent `citizenTrust` (`>= 75%` unlocks **Ally Intel Bonus**: `+1` AI Scan & `-0.04` starting obfuscation on later cases). Compromised citizens trigger **Syndicate Escalation** (`+0.08` obfuscation) until you contain the ring in a follow-up recovery case (`+30%` trust restored).
- **Strictly Fictional Content:** Every brand, domain (`.example.invalid`, `.example.test`), and phone number (`+91-90000-00xxx`, `1800-000-01xx`) is fictional.

---

## How to Play

Open the live game at **https://bhawesh-123-td.github.io/phishing-ground/** (or `http://localhost:5173/` when running locally).

### 1. Start Your Shift
1. **Black Screen:** Click **`CLICK TO START`** (or press `Enter`).
2. **Opening Cinematic:** Watch the 5-scene story intro (choose your analyst stance on Scene 4 with `1` or `2`), or press **`SKIP ⏭`** / `Esc` to jump straight to the **Main Menu**.
3. **Main Menu → Mission Briefing:** Click **`Start First Shift · Case 01`** (or open **Campaign Map** to pick any unlocked case across Worlds 1–5 and Endless sectors).
4. **Enter the Desk:** Review the citizen dossier, savings at risk, and **Bonus Objective**, then click **`▶ Enter Desk Workspace`** (you can click `Skip Entry ⏭` anytime during Cris's arrival animation).

### 2. Investigate Each Message (10 Alerts per Case)
1. **Open the Alert:** Click the **Laptop** (or **`💻 Open on Laptop`** on the center dispatch card, or press `Enter`). For SMS/Chat alerts, you can also click the **Desk Smartphone** to inspect caller-ID first.
2. **Click Evidence Directly Inside the Message & Cross-Check the Official Directory:**
   - **Click the Sender Header** or **click underlined links, phone numbers, and phrases directly inside the message body** to inspect and pin clues (`📌`) straight into your **📓 Evidence Notebook** (`+15 pts` each).
   - Open the **📖 Official Verified Directory** side-by-side beside the message (from the desk rulebook tab or inside the Laptop) and click **`⇄ Check`** on the claimed bank, UPI app, or courier to spot real *Papers, Please*-style header/domain/policy discrepancies (`+20 pts`) or confirm official `-S` senders (`+15 pts`).
3. **Optional — On-Device AI Co-Pilot (`3` scans per case, `4` with Trusted Ally bonus):**
   - Click the **Glowing Blue Mouse**, **`🔍 AI Scan`**, or press `A` to run the local ONNX classifier and see word-occlusion risk highlights.
   - *Watch out:* High Scammer AI mutation (`m`) uses leetspeak, letter spacing, and Hinglish that can lower AI accuracy—always verify sender & intent yourself.
4. **Tag Red Flags (Optional Bonus):** Select up to **2 Red Flags** (`1`–`6`): `Urgency`, `Suspicious link`, `Asks OTP/PIN`, `Impersonation`, `Too good to be true`, `Money request` (leave empty on legitimate alerts for a clean bonus).
5. **Stamp Your Verdict:** Pick **`✓ Approve Safe`** (`S`) for genuine alerts or **`⚠ Flag Scam`** (`F`) for fraud, review the explanation, and press **`Next Alert →`** (`Enter`).

### 3. Interactive Desk Objects
| Desk Object | What It Does |
|---|---|
| **💻 Laptop** | Opens / hides the active message terminal, red flags & SAFE/SCAM verdicts |
| **🖱️ Glowing Blue Mouse** | Runs an On-Device AI Scan (`A`) |
| **📱 Desk Smartphone** | Intercepts incoming SMS/Chat alerts & checks Caller-ID |
| **⌨️ Wireless Keyboard** | Opens hotkeys, live adversary mutation (`m`) & quick inspection shortcuts |
| **💡 Desk Lamp** | Opens **Settings** (sound, volume, timer on/off, reduced motion) & **Under the Hood** (Intel benchmarks + Engine toggle) |
| **📓 Evidence Notebook** *(bottom-left)* | Reviews all forensic clues & directory discrepancies uncovered in the current case |
| **📖 Verified Directory** *(bottom-left)* | Opens the side-by-side Official Institution Rulebook to cross-check headers, domains & helplines |
| **📁 Case File** *(bottom-left)* | Displays citizen savings meter, Scammer AI mutation level & safety rules |

*(On mobile and tablet screens, all 7 tools are accessible from the responsive desk bar at the top.)*

### 4. Keyboard Shortcuts
- `Enter` / `Space` — Open incoming alert / advance to next alert
- `1`–`6` — Toggle up to 2 Red Flag tags
- `A` — Run On-Device AI Scan
- `S` — Approve **SAFE**
- `F` — Flag **SCAM**
- `P` — Pause shift
- `Esc` — Close open modal / skip cinematic

### 5. Winning, Stars & Tips
- **Protect Savings:** Missed scams drain the citizen's rupee savings; false alarms on genuine alerts incur a smaller penalty. If savings drop to `₹0`, replay the case to protect them.
- **Three-Star Rubric:**
  - **★☆☆ (1 Star):** Citizen survives (`> ₹0`) with **≥ 60% accuracy** → **unlocks the next case**.
  - **★★☆ (2 Stars):** **≥ 75% accuracy** + **≥ 2 clues** logged (or strong flag tagging).
  - **★★★ (3 Stars):** **≥ 90% accuracy**, **0 missed scams**, and **≥ 4 forensic clues** logged.
- **Pro Tip:** Don't auto-flag every bank SMS—legitimate alerts use `-S` service headers, avoid clickable verification links, and remind you **never to share OTP/PIN**. You can also toggle the per-alert timer off anytime under **💡 Lamp → Settings**.

---

## Architecture & Four-Layer AI Separation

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
    UI["Cipher Desk UI\n(Cinematic -> Menu -> Map -> Desk)"] --> CM["Lazy Procedural Generator\n+ Strict Validator + v3 Save"]
    UI --> EV["Rule-Based Forensics\n(Zero-Leak Observable Checks)"]
    UI --> FJ["src/ai/features.js\n(bit-identical FNV-1a 8192-d)"]
    FJ --> ORT["onnxruntime-web (Local WASM)\npublic/ort/*.wasm"]
    ONNX --> ORT
    ORT --> OCC["Single-Batch Word Occlusion\n(Approximate Sensitivity)"]
    BJ --> UTH["Under the Hood Panel\n& Skill Report"]
  end

  subgraph LocalOpt["Optional Local Engine (Localhost Only)"]
    SRV["server/app.py (FastAPI)\n127.0.0.1:8765 OpenVINO CPU"]
  end

  UI -. "localhost /health toggle" .-> SRV
```

The game explicitly separates four distinct decision layers (and never conflates heuristic sensitivity with ground truth):
1. **On-Device Model Prediction:** `scam_detector.onnx` outputs validated 6-class probabilities and scam risk % locally in Browser WASM (or local OpenVINO CPU).
2. **Occlusion Sensitivity (Approximate):** Single-word removal runs as one batched inference call to estimate how much each token shifts *this classifier's probability*—presented honestly as a local perturbation heuristic, not causal proof.
3. **Rule-Based Forensics (`src/game/evidence.js`):** Deterministic sender, domain, URL, callback-phone, disclaimer, and coercion checks that inspect strictly observable message properties and **never read `message.is_scam`**.
4. **Human Verdict:** The player makes the final **SAFE (`S`)** or **SCAM (`F`)** call and tags up to 2 red flags (`1`–`6`).

---

## How to Run Locally

### Prerequisites
- **Git** (to clone the repository)
- **Node.js LTS** (v20 or v22 recommended; tested on Node `v25.2.1`, npm `11.6.2`)
- **Python 3.10–3.12** *(optional — only needed for the local Intel OpenVINO server, model retraining, Python parity tests, and CPU benchmarks; tested on Python `3.11.16`)*

---

### Option A — Quick Start: Play in Browser (Browser WASM, No Python Needed)

#### Windows (PowerShell)
```powershell
git clone https://github.com/Bhawesh-123-td/phishing-ground.git
Set-Location phishing-ground
npm install
npm run dev
```

#### macOS / Linux (Bash / Zsh)
```bash
git clone https://github.com/Bhawesh-123-td/phishing-ground.git
cd phishing-ground
npm install
npm run dev
```

1. Open the local URL printed by Vite (default: **`http://localhost:5173/`**).
2. `npm install` and `npm run dev` automatically run `scripts/stage-ort.mjs`, copying the local `onnxruntime-web` `.wasm` and `.mjs` files into `public/ort/` so the AI classifier runs 100% offline with zero external CDN requests.
3. Click **`CLICK TO START`** to launch the opening cinematic, then pick **Start First Shift** or **Campaign Map**.

---

### Option B — Run Locally with the Intel OpenVINO CPU Server

Running the optional FastAPI server binds strictly to **`127.0.0.1:8765`** so messages stay completely on your machine while unlocking the **Local OpenVINO** inference engine toggle in-game.

#### Step 1: Create the Python virtual environment & install packages

**Windows (PowerShell):**
```powershell
Set-Location phishing-ground
python -m venv .venv
.\.venv\Scripts\pip.exe install -r training/requirements.txt -r intel/requirements.txt
```

**macOS / Linux:**
```bash
cd phishing-ground
python3 -m venv .venv
./.venv/bin/pip install -r training/requirements.txt -r intel/requirements.txt
```

#### Step 2: Start both the OpenVINO server and the game (use two terminals)

- **Terminal 1 — Local Intel OpenVINO CPU Server (`127.0.0.1:8765`):**
  ```powershell
  # Windows PowerShell
  .\.venv\Scripts\python.exe server/app.py
  ```
  ```bash
  # macOS / Linux
  ./.venv/bin/python server/app.py
  ```
  Verify it is healthy by opening `http://127.0.0.1:8765/health` (returns `{"status": "ok", "engine": "openvino", ...}`).

- **Terminal 2 — Game Frontend (`http://localhost:5173/`):**
  ```powershell
  npm run dev
  ```
- Open **`http://localhost:5173/`** in your browser. The app automatically detects `127.0.0.1:8765/health` and enables **Local OpenVINO**. You can switch between **Browser WASM** and **Local OpenVINO** anytime via **Desk Lamp (or Main Menu) → Settings & Under the Hood**.

---

### Running Tests Locally

#### All JavaScript Suites (Single Command)
```powershell
npm test
```
Runs all four automated suites via `training/run_all_tests.mjs`:
- `training/test_parity.mjs` — Python ↔ JS FNV-1a 8192-d feature parity
- `training/test_ortweb_node.mjs` — Python ORT ↔ `onnxruntime-web` WASM parity + single-batch occlusion
- `training/test_game_core.mjs` — adaptive sampler, mutator, scoring, external-URL audit
- `training/test_campaign.mjs` — lazy generation, zero-leak 204-message forensics, strict validator, 3-stage Boss waves, safe fallback, `v2 → v3` save migration & corrupt recovery, mechanical ally/recovery modifiers, bonus objectives, `OnDeviceScorer` validation, W1–W6 endless persistence

#### Python Feature Parity Check (Optional)
```powershell
.\.venv\Scripts\python.exe training/test_parity.py
```

---

### Production Build & Local Preview
```powershell
npm run build
npm run preview
```
`npm run build` outputs a fully static bundle into `dist/` (Vite `base: './'`). GitHub Pages deploys automatically on pushes to `main` via `.github/workflows/deploy.yml`. See [docs/DEPLOY.md](docs/DEPLOY.md) for hosting checklists.

### Troubleshooting
- **Port `5173` already in use:** Run `npm run dev -- --port 5174` and open `http://localhost:5174/`.
- **Local OpenVINO toggle stays disabled:** Confirm you opened `http://localhost:5173/` (not the live GitHub Pages URL), that `server/app.py` is running in Terminal 1, and click **Re-check /health** inside **Settings → Under the Hood**.
- **AI Scan reports missing WASM files:** Run `npm run stage:ort` to copy the local `onnxruntime-web` WASM assets into `public/ort/`.
- **Reset saved campaign progress:** Open **Lamp / Main Menu → Settings → Reset Campaign Progress** (or clear `localStorage` key `pg_campaign_save_v1`).

---

## Measured Results

All numbers below come directly from [eval/results.json](eval/results.json) and [public/benchmarks.json](public/benchmarks.json), measured on this machine (`Intel(R) Core(TM) i7-8550U CPU @ 1.80GHz`, Windows, Python `3.11.16`, `scikit-learn 1.9.1`, `onnxruntime 1.32.0`, `onnxruntime-web 1.31.1`, `openvino 2026.5.1`).

### 1. Feature & Runtime Parity
| Check | Scope | Max Abs Diff | Argmax Mismatches |
|---|---|---:|---:|
| Python vs JS FNV-1a 8192-d features | 10 shared fixtures (ASCII, Hinglish, `₹`, emojis) | `0.00e+00` | — |
| `scikit-learn` vs Python ONNX Runtime | Batches 1, 8, 32 + 1,200 test + 60 wild | `2.98e-07` | `0` |
| Python ORT vs `onnxruntime-web` (WASM) | 60 hand-written wild messages | `2.38e-07` | `0` |
| Python ORT vs OpenVINO CPU (FP32 IR) | 60 hand-written wild messages | `2.384e-07` | `0` |

### 2. Classification Accuracy (Template-Level Split & Hand-Written Wild Set)
| Evaluation Set | Count | 6-Class Acc | 6-Class Macro-F1 | Binary Scam Acc | Legit FPR | Scam Evasion (`m=0`) |
|---|---:|---:|---:|---:|---:|---:|
| **Unseen-Template Test** (55 unseen templates, 0 overlap) | 1,200 | `0.9283` | `0.9277` | `0.9650` | `0.0000` | `0.0420` |
| **Hand-Written Wild Eval** (non-template) | 60 | `0.9833` | `0.9833` | `1.0000` | `0.0000` | `0.0000` |

### 3. Adversarial Mutation Evasion Sweep (`m = 0, 0.5, 1.0`)
Share of scam messages misclassified as `safe_legit` (`argmax == safe_legit`) using the exact in-game mutator (`src/game/mutator.js`, `seed = 20260401`, recorded in `eval/results.json`):

| Scam Evaluation Set | `m = 0.0` | `m = 0.5` | `m = 1.0` | Mean Scam Risk (`m=0 -> 1`) |
|---|---:|---:|---:|---:|
| **Unseen-Template Scams** (`n = 1,000`) | `4.2%` (`0.0420`) | `9.4%` (`0.0940`) | `22.2%` (`0.2220`) | `0.9315 -> 0.8071` |
| **Hand-Written Wild Scams** (`n = 50`) | `0.0%` (`0.0000`) | `2.0%` (`0.0200`) | `18.0%` (`0.1800`) | `0.9521 -> 0.8340` |

---

## Intel Technology Integration

1. **Pure Core-ONNX Export for OpenVINO Compatibility:** `LogisticRegression` via `skl2onnx` emits `ai.onnx.ml.LinearClassifier`, which OpenVINO's ONNX frontend does not natively convert. We trained a lightweight 2-layer `MLPClassifier` (`8192 -> 64 -> 6`, `2,099,889` bytes) using **pure core `ai.onnx` ops** (`Cast`, `MatMul`, `Add`, `Relu`, `Softmax`, `Identity`, `ArgMax`, `Reshape`).
2. **OpenVINO IR Conversion & Parity Verification:** [intel/benchmark_openvino.py](intel/benchmark_openvino.py) converts `scam_detector.onnx` to FP32 OpenVINO IR (`intel/ir/scam_detector.xml`/`.bin`), verifies exact probability parity against ONNX Runtime CPU (`max_prob_abs_diff = 2.384e-07`, `0` argmax mismatches), and reads `FULL_DEVICE_NAME` from OpenVINO device properties.
3. **Honest CPU Benchmark Comparison** (`Intel(R) Core(TM) i7-8550U CPU @ 1.80GHz`, warmed up, 200–400 repetitions):

| Batch Size | ORT CPU p50 / p95 | ORT Throughput (p50) | OpenVINO CPU p50 / p95 | OpenVINO Throughput (p50) | OpenVINO vs ORT (p50) |
|---:|---:|---:|---:|---:|---:|
| **1** | `0.083 ms` / `0.097 ms` | `12,107 msgs/s` | `0.369 ms` / `0.597 ms` | `2,711 msgs/s` | `0.22x` |
| **8** | `0.120 ms` / `0.179 ms` | `66,473 msgs/s` | `1.080 ms` / `1.213 ms` | `7,406 msgs/s` | `0.11x` |
| **32** | `0.266 ms` / `0.531 ms` | `120,301 msgs/s` | `1.332 ms` / `3.081 ms` | `24,029 msgs/s` | `0.20x` |

> **Honest Result:** For this small 2-layer dynamic-batch MLP, OpenVINO CPU was **not faster** than ONNX Runtime CPU on p50 latency because per-call dynamic-shape dispatch overhead dominates tiny MatMuls. Both execute in ~`0.08–1.5 ms` per batch on Intel CPU, and this finding is displayed transparently in `public/benchmarks.json` and the in-game **Under the Hood** panel.
4. **Hosted vs Local Clarity:** On static GitHub Pages builds, inference runs strictly via Browser WASM (`onnxruntime-web`) and the Local OpenVINO toggle stays disabled with an explanatory tooltip—never probing `127.0.0.1` from remote origins.

### Reproducing Benchmarks & Evals
```powershell
.\.venv\Scripts\python.exe data/generator.py
.\.venv\Scripts\python.exe training/train.py
.\.venv\Scripts\python.exe intel/benchmark_openvino.py
node training/eval_evasion.mjs
```

---

## Known Limitations (Honest Assessment)
- **Constrained Procedural vs Generative LLM:** Missions beyond Level 5 (`6–50` and `51+`) use an offline deterministic procedural mission generator + strict validator drawing from the curated 204-message fictional bank—NOT an external LLM API. This keeps hosting 100% static, free, offline-safe, and key-free, at the tradeoff of bounded template/message pool variety over very long endless runs.
- **Synthetic Training Distribution:** The ONNX classifier is trained on 275 authored fictional templates (split strictly by template). Novel real-world scam phrasing outside this distribution may score inaccurately.
- **Adversarial Obfuscation:** High mutation (`m = 1.0`) increases unseen-template scam evasion from `4.2%` to `22.2%` (`0.0% → 18.0%` on wild scams), reinforcing why human inspection remains essential.
- **First-Load WASM Payload:** Initial visit downloads ~17 MB (local ONNX Runtime WASM binary + 2.1 MB ONNX model) so the game runs without external CDNs.
- **Browser-Local Save Storage:** Campaign unlocks, stars, trust, achievements, and generated missions persist across refreshes in browser `localStorage` (`pg_campaign_save_v1`, v3) and are not synced across separate devices.

---

## License
MIT — see [LICENSE](LICENSE).
