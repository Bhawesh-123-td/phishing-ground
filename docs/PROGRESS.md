# Phishing Ground — Progress Log

## All Phases Completed (P0 – P6)
- **P0 (`2b31cd9`)**: Verified machine (`Intel(R) Core(TM) i7-8550U CPU @ 1.80GHz`, Python `3.11.16` `.venv`, Node `v25.2.1`, npm `11.6.2`, Git `2.54.0.windows.1`), scaffolded `phishing-ground/`, Vite (`base: './'`).
- **P1 (`513d166`)**: 275 fictional templates across 6 classes, 6,000-msg template-split dataset (`0` template overlap), 60 wild msgs, Python/JS FNV-1a parity (`0.00e+00`), `MLPClassifier` -> pure core-`ai.onnx` ONNX (`2,099,889` bytes, `sklearn` vs ORT diff `2.98e-07`), `eval/results.json`.
- **P2 (`96e24d0`)**: Local-WASM `onnxruntime-web@1.31.1`, single-call batched word-occlusion Scan, `performance.now()` latency telemetry, adaptive softmax family sampler, Suraksha Desk UI (Levels 1–3).
- **P2.5 (`bd5956f`)**: `netlify.toml`, `.github/workflows/deploy-pages.yml`, `docs/DEPLOY.md`, ORT-Web Node parity test (`60` wild msgs, `max prob diff = 2.38e-7`, `0` argmax mismatches).
- **P3 (`22bdd98`)**: OpenVINO `2026.5.1` IR conversion, parity (`2.38e-7`), Intel CPU benchmarks (`public/benchmarks.json`), "Under the Hood" panel, optional local FastAPI OpenVINO server (`server/app.py`) + Engine toggle.
- **P4 (`e29ef37`)**: Adaptive mutation engine (`m in [0,1]`), Levels 4–5, between-level Learn Cards (`cybercrime.gov.in` / `1930`), End-screen Skill Report, and measured evasion sweep (`m=0/0.5/1.0` in `eval/results.json`).
- **P5 (`efd6015`)**: Friendly model-load error fallback + Retry button, accessibility pass, full `README.md` with Mermaid architecture diagram, MIT `LICENSE`, and fresh-clone `npm ci && npm run build` + test verification (`FRESH_CLONE_PASS`).
- **P6**: Wrote `docs/DEMO_SCRIPT.md` (90-second timecoded shot list + final submission checklist) and committed final submission pack.
