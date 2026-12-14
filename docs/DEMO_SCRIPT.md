# Phishing Ground — 90-Second Demo Script & Submission Pack

**Hackathon:** Game for Good 2026 (CMRIT AI&DS x Intel) — Track 3: Humanity XP  
**Target Length:** 90 seconds (1080p, 16:9, browser zoom 100%, dark mode)

---

## Pre-Recording Setup (60 seconds)
1. **Option A (Hosted URL — easiest):** Open your live Netlify or GitHub Pages URL in a clean browser window.
2. **Option B (Local + Live OpenVINO Engine Toggle — strongest Intel demo):**
   - Terminal 1: `cd phishing-ground; npm run dev`
   - Terminal 2: `cd phishing-ground; .\.venv\Scripts\python.exe server/app.py`
   - Open `http://localhost:5173/` and confirm both **WASM** and **OpenVINO** buttons are enabled.
3. Close unrelated browser tabs and mute desktop notifications. Record with **OBS Studio** or Windows **Snipping Tool / Game Bar (`Win + G`)**.

---

## 90-Second Shot List & Voiceover

| Time | On-Screen Action | What to Say (Keep It Crisp) |
|---|---|---|
| **0:00 – 0:15** | Show Suraksha Desk (Level 1 — Meera Devi, `₹50,000` savings). Hover/point at the green **`🔒 On-Device Only · Never Sent to Server`** pill and **`⚡ ORT-Web WASM Ready`** latency pill. | *"Hi, I'm [Name], and this is **Phishing Ground — Suraksha Desk**, a scam-defense trainer powered 100% by on-device AI. Every message is scored locally in the browser—nothing ever leaves the user's device."* |
| **0:15 – 0:35** | On Message 1, press **`A`** (or click **Scan with AI Co-pilot**). Point to the **Scam Risk %**, **`Batched N variants in X ms`**, and highlighted red/green words. Tag 1–2 red flags (`1`–`6`), click **SCAM (`F`)**, and show the immediate feedback + streak score. | *"Players protect five everyday citizen personas against SMS, chat, and email scams—mixed with real-looking bank alerts. Our AI Co-pilot runs a 2.1 MB ONNX model in local WebAssembly and explains which words drove the risk using a single batched word-occlusion call."* |
| **0:35 – 0:55** | Switch to **Level 5 (Lakshmi — Mixed Boss Level)** to show elevated **Scammer AI Mutation (`m = 0.60+`)** with leetspeak/Hinglish/spacing. Click **Scan** to show shifted confidence, then briefly show a **Learn Card** (`cybercrime.gov.in` / `1930`) and click **View Skill Report**. | *"Our adaptive Scammer AI tracks which scam families you miss and ramps up adversarial mutations—leetspeak, Hinglish, and letter spacing. In our eval, high mutation raises model evasion from 4.2% to 21.5% on unseen templates, so players learn to think critically instead of blindly trusting AI."* |
| **0:55 – 1:20** | Click **`⚙️ Under the Hood`**. Scroll calmly over the **Intel CPU Benchmark** table (`Intel Core i7-8550U`, OpenVINO `2026.5.1`, parity `2.38e-7`, 0 argmax mismatches, honest summary). *(If running `server/app.py`, toggle **Local OpenVINO** and click **Scan** once!)* | *"Under the hood, we converted the ONNX model to OpenVINO IR with exact parity (`2.38e-7` max diff) and benchmarked ONNX Runtime CPU vs OpenVINO CPU across batches 1, 8, and 32 on this Intel Core i7 laptop. We report the numbers honestly—on this tiny 2-layer MLP, both run in 0.1 to 1.5 ms, and locally you can toggle live between Browser WASM and OpenVINO CPU."* |
| **1:20 – 1:30** | End on the **Skill Report** (per-family accuracy bars + weakest family advice) and flash your live URL + GitHub repo. | *"At the end of a shift, players get a Skill Report targeting their weakest scam family. Phishing Ground is open-source, fully static, and ready to play right now—thank you!"* |

---

## Final Submission Checklist (Before 9:00 AM)

### 1. Live Deployed Link
- [ ] Run `npm run build` and deploy `dist/` to **Netlify** or **GitHub Pages** (see [docs/DEPLOY.md](DEPLOY.md)).
- [ ] Open the live URL in an incognito window with DevTools (`F12` -> Network -> Disable cache).
- [ ] Verify status `200` on `models/scam_detector.onnx`, `models/model_meta.json`, `ort/ort-wasm-simd-threaded.wasm`, `ort/ort-wasm-simd-threaded.mjs`, and `benchmarks.json` — **zero external domains**.
- [ ] Verify **Scan** works after switching Network throttling to **Offline**.
- [ ] Verify **Local OpenVINO** toggle is cleanly disabled with tooltip on the hosted URL.
- [ ] Paste the live URL into the top of `README.md` and push.

### 2. Public GitHub Repository
- [ ] Set your real git author (`git config user.name` & `git config user.email`) and push `main` to a **Public** repo.
- [ ] Confirm `README.md` renders the Mermaid architecture diagram, measured results, Intel benchmark table, and setup steps cleanly on GitHub.
- [ ] Confirm MIT `LICENSE`, `eval/results.json`, `public/benchmarks.json`, and `docs/DEMO_SCRIPT.md` are visible in the repo.
- [ ] Confirm no `.venv/`, `node_modules/`, or secrets were committed.

### 3. Demo Video
- [ ] Recorded at ~90 seconds covering: gameplay, Scan occlusion, adaptive difficulty/mutation, Skill Report, and Under-the-Hood Intel benchmarks.
- [ ] Audio is clear and readable; link is set to Public / Unlisted (test in an incognito window).
- [ ] All three deliverables (**Live URL**, **Public GitHub Repo URL**, **Demo Video URL**) submitted in the hackathon portal before 9:00 AM.
