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
- Built `src/data/game_messages.json` (204 curated unseen-template + wild messages), `src/game/levels.js` (Levels 1–3), `src/game/sampler.js`, `src/game/scoring.js`, and Suraksha Desk dark UI. Commit `96e24d0`.

## P2.5: Deploy v0 (Completed)
- Added `netlify.toml` (Node 22, `npm run build`, `dist`, Cache-Control headers for `/ort/*` and `/models/*`) and `.github/workflows/deploy-pages.yml` (GitHub Actions Pages workflow).
- Wrote `docs/DEPLOY.md` with step-by-step GitHub push, Netlify (primary) and GitHub Pages (backup) deploy instructions, post-deploy verification checklist, and troubleshooting.
- Verified `npm run build` (`dist/`: 9 files, 32,026,096 bytes) and added `training/test_ortweb_node.mjs` + `training/make_ort_reference.py`: ORT-Web (WASM, Node) matched Python ORT across all 60 wild messages (`max prob diff = 2.38e-7`, `0` argmax mismatches) and ran a 19-variant occlusion batch in one call.
- Note: automated browser verification of `dist/` was stopped by the user; verify live loading in your own browser using the checklist in `docs/DEPLOY.md`.

## Next: P3 Intel Proof (MUST + SHOULD)
- Install `openvino` in `.venv`, write `intel/benchmark_openvino.py` to convert ONNX -> OpenVINO IR, verify output parity vs ONNX Runtime CPU, and benchmark batch sizes 1, 8, 32 (warmup + many reps, p50/p95 latency & throughput) -> `public/benchmarks.json`.
- Add the "Under the hood" panel showing live latency + measured benchmarks.
- SHOULD: add optional local FastAPI OpenVINO server (`server/app.py`) + Engine toggle (`Browser WASM` / `Local OpenVINO`).
