# Phishing Ground — Progress Log

## P0–P4 (Completed)
- P0 (`2b31cd9`): Env check, repo scaffold, Python 3.11 `.venv`, Vite (`base: './'`).
- P1 (`513d166`): 275 fictional templates, 6,000-msg template-split dataset, 60 wild msgs, Python/JS FNV-1a parity (`0.00e+00`), `MLPClassifier` -> pure core-`ai.onnx` ONNX (`2.09 MB`, `eval/results.json`).
- P2 (`96e24d0`): Local-WASM `onnxruntime-web@1.31.1`, batched word-occlusion Scan, adaptive family sampler, Suraksha Desk UI (Levels 1–3).
- P2.5 (`bd5956f`): `netlify.toml`, GitHub Pages workflow, `docs/DEPLOY.md`, ORT-Web Node parity test (`max prob diff = 2.38e-7`).
- P3 (`22bdd98`): OpenVINO `2026.5.1` conversion, parity (`2.38e-7`, `0` argmax mismatches), CPU benchmarks (`public/benchmarks.json`), "Under the Hood" panel, optional local FastAPI OpenVINO server (`server/app.py`) + Engine toggle.
- P4 (`e29ef37`): Adaptive mutation engine (`m in [0,1]`), Levels 4–5, between-level Learn cards, End-screen Skill Report, and evasion sweep (`m=0/0.5/1.0` in `eval/results.json`).

## P5: Polish (In Progress -> Completing)
- Added friendly model-load error banner with **Retry AI Load** button and automatic fallback to Browser WASM if Local OpenVINO disconnects mid-session.
- Completed accessibility pass: skip-to-content link, `prefers-reduced-motion` support, `Escape` closes Under-the-Hood panel, `role="alert"` on error banner, icons + text everywhere.
- Wrote full `README.md` (overview, Mermaid architecture diagram, local setup, measured results, honest limitations, Intel OpenVINO section, benchmark reproduction) and MIT `LICENSE`.
- Next: commit P5 and run fresh-clone build & test verification.
