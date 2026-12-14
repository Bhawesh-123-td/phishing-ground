# Phishing Ground — Progress Log

## P0: Setup (Completed)
- Verified CPU (`Intel(R) Core(TM) i7-8550U CPU @ 1.80GHz`), Python `3.11.16` (`.venv`), Node `v25.2.1`, npm `11.6.2`, Git `2.54.0.windows.1`.
- Scaffolded `phishing-ground/`, Vite (`base: './'`), dark placeholder UI, `docs/PLAN.md`, `.gitignore`, git init & commit `2b31cd9`.

## P1: Data + Model + Parity (Completed)
- Built 275 fictional templates across 6 classes (`data/templates.py`), generated `data/train.jsonl` (4,800) + `data/test.jsonl` (1,200, 0 template overlap), and authored 60 hand-written messages in `data/wild_eval.json`.
- Verified Python & JS FNV-1a 8192-bucket parity (`max_diff = 0.00e+00`).
- Trained `MLPClassifier` and exported pure core-`ai.onnx` `public/models/scam_detector.onnx` (`2,099,889` bytes, `sklearn vs ONNX max prob diff = 2.98e-07`); logged evaluation in `eval/results.json`. Commit `513d166`.

## P2: Game Core — MUST (Completed)
- Installed `onnxruntime-web@1.31.1` and added `scripts/stage-ort.mjs` (`postinstall`, `predev`, `prebuild`) so `ort-wasm-simd-threaded.mjs` and `.wasm` are served locally from `public/ort/` with zero CDN calls.
- Implemented `src/ai/scorer.js` (`OnDeviceScorer`) with `performance.now()` latency tracking (`last`, `p50`, `p95`) and single-call batched word-occlusion explanations (`explainWithOcclusion`).
- Built `src/data/game_messages.json` (204 curated unseen-template + wild messages), `src/game/levels.js` (Levels 1–3: Meera Devi, Aarav Verma, Ramesh Gupta), `src/game/sampler.js` (adaptive softmax family sampler), and `src/game/scoring.js`.
- Built Suraksha Desk accessible dark UI (`index.html`, `src/style.css`, `src/main.js`) with phone-inbox cards, `SAFE [S]` / `SCAM [F]`, up to 2 red-flag chips (`1`–`6`), savings meter, per-message timer toggle, and 3 AI Co-pilot Scans per level.
- Verified `npm run build` (`dist/` built cleanly in `1.57s`) and `node training/test_game_core.mjs` (`204` messages, adaptive sampler `p_upi=0.709 > p_kyc=0.041`, `0` external URLs).

## Next: P2.5 Deploy v0
- Provide step-by-step free static deploy instructions (Netlify / GitHub Pages) and a post-deploy verification checklist for WASM + ONNX assets on the live URL.
