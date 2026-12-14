# Phishing Ground — Progress Log

## P0–P2.5 (Completed)
- P0 (`2b31cd9`): Env check, repo scaffold, Python 3.11 `.venv`, Vite (`base: './'`).
- P1 (`513d166`): 275 fictional templates, 6,000-msg template-split dataset, 60 wild msgs, Python/JS FNV-1a parity (`0.00e+00`), `MLPClassifier` -> pure core-`ai.onnx` ONNX (`2.09 MB`, `eval/results.json`).
- P2 (`96e24d0`): Local-WASM `onnxruntime-web@1.31.1`, batched word-occlusion Scan, adaptive family sampler, Suraksha Desk UI (Levels 1–3).
- P2.5 (`bd5956f`): `netlify.toml`, GitHub Pages workflow, `docs/DEPLOY.md`, ORT-Web Node parity test (`max prob diff = 2.38e-7`).

## P3: Intel Proof — MUST + SHOULD (Completed)
- Installed `openvino==2026.5.1`, `fastapi==0.168.0`, `uvicorn==0.57.0` in `.venv` (`intel/requirements.txt`).
- Created `intel/benchmark_openvino.py`: converts `scam_detector.onnx` to FP32 OpenVINO IR, verifies exact parity vs ONNX Runtime CPU across all 60 wild messages (`max_prob_diff = 2.38e-07`, `0` argmax mismatches), queries OpenVINO `FULL_DEVICE_NAME` (`Intel(R) Core(TM) i7-8550U CPU @ 1.80GHz`), and benchmarks ORT CPU vs OpenVINO CPU at batch sizes 1, 8, 32 into `public/benchmarks.json`.
  - Measured p50 latency:
    - Batch 1: ORT `0.087 ms` vs OpenVINO `0.374 ms` (`0.23x`)
    - Batch 8: ORT `0.122 ms` vs OpenVINO `1.091 ms` (`0.11x`)
    - Batch 32: ORT `0.277 ms` vs OpenVINO `1.370 ms` (`0.20x`)
  - Truthfully reported in `public/benchmarks.json` and the UI that OpenVINO CPU was not faster than ONNX Runtime CPU on this small dynamic-batch 2-layer MLP (both run in ~0.1–1.5 ms per batch).
- Built `src/ui/under_the_hood.js` ("Under the Hood" panel) displaying live session latency, measured Intel CPU benchmark table, hardware/version metadata, parity proof, and Engine toggle.
- Built optional local FastAPI OpenVINO server (`server/app.py`, `127.0.0.1:8765`, `/health` + `/score`) and Engine toggle (`Browser WASM` / `Local OpenVINO`) that probes `/health` only on localhost and disables gracefully with a tooltip on hosted static builds.

## Next: P4 Depth (SHOULD)
- Implement adaptive Scammer AI mutation engine (`m in [0,1]`: letter spacing, leetspeak, emoji padding, Hinglish rewording, link-shortener style, urgency rewording) raising `m` when recent accuracy > 80% and lowering below 50%.
- Add Levels 4–5 (Gig Worker, First-Time UPI User), between-level Learn cards (3 conservative safety tips + cybercrime.gov.in / 1930), and End-screen Skill Report.
- Run evasion evaluation at `m = 0, 0.5, 1.0` and update `eval/results.json`.
