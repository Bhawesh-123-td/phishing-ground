# Phishing Ground — Progress Log

## P0: Setup (Completed)
- Verified CPU (`Intel(R) Core(TM) i7-8550U CPU @ 1.80GHz`), Python `3.11.16` (`.venv`), Node `v25.2.1`, npm `11.6.2`, Git `2.54.0.windows.1`.
- Scaffolded `phishing-ground/`, Vite (`base: './'`), dark placeholder UI, `docs/PLAN.md`, `.gitignore`, git init & commit `2b31cd9`.

## P1: Data + Model + Parity (Completed)
- Built synthetic template bank (`data/templates.py`: 275 fictional templates across 6 classes, >=45/class; 0 real brands, 0 working URLs) and generator (`data/generator.py`).
- Generated `data/train.jsonl` (4,800 msgs across 220 templates) and `data/test.jsonl` (1,200 msgs across 55 unseen templates, 0 template overlap), plus 60 hand-written messages in `data/wild_eval.json`.
- Implemented bit-identical UTF-8 FNV-1a 32-bit 8192-bucket hashing (`w:` 1-2 grams + `c:` 3-4 grams, `log1p`, L2-normalized `float32`) in `training/features.py` and `src/ai/features.js`.
- Verified Python & JS parity (`training/test_parity.py`, `training/test_parity.mjs`): both PASS with `max_diff = 0.00e+00`.
- Trained `MLPClassifier(hidden_layer_sizes=(64,), alpha=0.1)` with 4x `safe_legit` balancing and exported `public/models/scam_detector.onnx` (`2,099,889` bytes, pure core `ai.onnx` ops, `zipmap=False`, dynamic batch; `sklearn vs ONNX max prob diff = 2.98e-07`).
- Recorded metrics in `eval/results.json`:
  - Unseen-template test (`n=1200`): 6-class Acc `0.9283`, Macro-F1 `0.9277`, Binary Acc `0.9650`, Legit FPR `0.0000`, Scam Evasion (`m=0`) `0.0420`.
  - Hand-written wild eval (`n=60`): 6-class Acc `0.9833`, Macro-F1 `0.9833`, Binary Acc `1.0000`, Legit FPR `0.0000`, Scam Evasion (`m=0`) `0.0000`.

## Next: P2 Game Core (MUST)
- Install `onnxruntime-web` and serve local `.wasm` + `.mjs` files from `public/ort/` (zero CDN requests).
- Build `src/ai/scorer.js` with `performance.now()` latency tracking and batched word-occlusion explanation for Scan.
- Build Suraksha Desk inbox UI, levels 1–3, SAFE/SCAM + flag chips, scoring, savings meter, and adaptive family sampler.
