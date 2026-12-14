# Phishing Ground — Build Plan

Hackathon: **Game for Good 2026 (CMRIT AI&DS x Intel)** — Track 3: Humanity XP  
Deadline: Tomorrow 9:00 AM  
Setting: **Suraksha Desk** (on-device AI scam-spotting training game)

## 1. Verified Machine & Environment (P0)
- **OS**: Windows (PowerShell 5.1)
- **CPU**: `Intel(R) Core(TM) i7-8550U CPU @ 1.80GHz` (no NVIDIA GPU / no NPU assumed)
- **Python**: `3.11.16` inside `.venv` (created from `cpython-3.11.16-windows-x86_64-none` so `python` avoids the Windows Store stub)
- **Node / npm**: `v25.2.1` / `11.6.2`
- **Git**: `git version 2.54.0.windows.1`

## 2. Core Constraints & Assumptions
1. **100% Static Hosted Build, 100% On-Device Inference**: Zero paid APIs, zero external network/CDN calls (including WASM files and fonts), and all message scoring runs locally on the user's device.
2. **Fictional Content Only**: All sender names, institutions, domains (`example.invalid`, `example.test`), and phone numbers (`+91-90000-00xxx` / `555-01xx`) are fictional.
3. **Vite Base**: `base: './'` in `vite.config.js` so the static `dist/` bundle works on both GitHub Pages subpaths and Netlify root domains.
4. **6 Message Classes**:
   - `safe_legit` (legitimate bank alerts, delivery updates, service messages—including look-alikes that warn not to share OTP)
   - `kyc_bank` (fake KYC freeze / account suspension alerts)
   - `upi_otp` (UPI collect traps, fake cashback QR, OTP theft)
   - `prize_loan_job` (lottery/prize claims, predatory instant loan apps, paid task/job scams)
   - `courier_authority` (fake customs parcel holds, police/regulator impersonation)
   - `impersonation_urgent` (friend/boss/relative urgent transfer requests from a "new number")
5. **Deterministic Feature Pipeline**: Lowercase UTF-8 text -> word 1–2 grams + char 3–4 grams -> FNV-1a 32-bit hash into 8192 buckets -> `log1p(tf)` -> L2-normalized `float32` vector. Identical implementation in Python and JavaScript verified via shared test fixtures.

## 3. Priority Order (MUST -> SHOULD -> COULD)
- **MUST**: P0 Setup, P1 Data + ONNX Model + Parity + Eval, P2 Core Game (ORT-Web WASM local assets, levels 1–3, Scan occlusion, family sampler), P2.5 Deploy guide, P3 OpenVINO conversion + parity + CPU benchmark (`public/benchmarks.json`) + Under-the-hood panel.
- **SHOULD**: P3 Local FastAPI OpenVINO server + Engine toggle, P4 Mutation engine (`m in [0,1]`), Levels 4–5, Learn cards, Skill Report, Evasion eval (`m = 0, 0.5, 1.0`), P5 Polish & README, P6 Demo script & submission checklist.
- **COULD (only if ahead of schedule)**: WebNN/WebGPU EP auto-probe with WASM fallback; INT8 OpenVINO model comparison for local mode.

## 4. Phase Plan & Acceptance Gates
| Phase | Scope | Acceptance Gate |
|---|---|---|
| **P0** | Env check, repo scaffold, `.venv`, Vite placeholder, git init | `npm run dev` renders placeholder page; P0 committed |
| **P1** | Synthetic generator (~6k msgs, >=40 templates/class, template split), 60-msg wild set, Python/JS parity tests, sklearn -> `skl2onnx`, `eval/results.json` | Parity test passes in Python & Node; `eval/results.json` generated |
| **P2** | ORT-Web local WASM service + `performance.now()` timing, Suraksha Desk UI, levels 1–3, Scan occlusion (1 batched call), family sampler | Finish a level in browser with zero external network requests |
| **P2.5** | Free deploy guide (Netlify / GitHub Pages) & post-deploy checklist | Verified static `dist/` steps documented |
| **P3** | OpenVINO convert + ORT output match + CPU batch (1, 8, 32) benchmarks -> `public/benchmarks.json`, Under-the-hood panel; then `server/app.py` + toggle | Real measured numbers in `benchmarks.json` + UI panel; toggle works locally & disables gracefully in static mode |
| **P4** | Adaptive mutation engine (`m` in `[0,1]`), levels 4–5, Learn cards, Skill Report, evasion eval at `m = 0, 0.5, 1.0` | All 5 levels playable end-to-end; evasion metrics written to `eval/results.json` |
| **P5** | Friendly model-load errors, accessibility audit, full `README.md` (with Mermaid diagram), `LICENSE`, fresh build check | Clean fresh build & offline-ready check |
| **P6** | `docs/DEMO_SCRIPT.md` (90s shot list) and final submission checklist | Demo script + checklist ready |
