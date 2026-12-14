# Phishing Ground — Progress Log

## P0–P3 (Completed)
- P0 (`2b31cd9`): Env check, repo scaffold, Python 3.11 `.venv`, Vite (`base: './'`).
- P1 (`513d166`): 275 fictional templates, 6,000-msg template-split dataset, 60 wild msgs, Python/JS FNV-1a parity (`0.00e+00`), `MLPClassifier` -> pure core-`ai.onnx` ONNX (`2.09 MB`, `eval/results.json`).
- P2 (`96e24d0`): Local-WASM `onnxruntime-web@1.31.1`, batched word-occlusion Scan, adaptive family sampler, Suraksha Desk UI (Levels 1–3).
- P2.5 (`bd5956f`): `netlify.toml`, GitHub Pages workflow, `docs/DEPLOY.md`, ORT-Web Node parity test (`max prob diff = 2.38e-7`).
- P3 (`22bdd98`): OpenVINO `2026.5.1` conversion, parity (`2.38e-7`, `0` argmax mismatches), CPU benchmarks (`public/benchmarks.json`), "Under the Hood" panel, optional local FastAPI OpenVINO server (`server/app.py`) + Engine toggle.

## P4: Depth — SHOULD (Completed)
- Implemented Scammer AI mutation engine (`src/game/mutator.js`, intensity `m in [0, 1]`): urgency rewording, fictional link-shortener style, Roman-script Hinglish rewording, emoji padding, leetspeak, and keyword letter-spacing; `m` rises when recent accuracy > 80% and falls below 50%.
- Expanded `src/game/levels.js` to all 5 citizen personas (L1 Retired Teacher, L2 College Student, L3 Shopkeeper, L4 Gig Delivery Worker, L5 First-Time UPI User) with between-level **Learn Cards** (3 conservative safety tips referencing `cybercrime.gov.in` and helpline `1930`).
- Built End-screen **Skill Report** (`src/ui/skill_report.js`) with overall accuracy, false-positive rate, average decision time, red-flag recall, per-family accuracy bars, weakest family advice, and embedded **Under the Hood** panel.
- Added `training/eval_evasion.mjs` and recorded measured evasion sweep in `eval/results.json`:
  - Unseen-template scams (`n=1,000`): evasion (`argmax == safe_legit`) rises from **`0.0420` (`m=0.0`)** -> **`0.0880` (`m=0.5`)** -> **`0.2150` (`m=1.0`)**.
  - Wild scams (`n=50`): evasion rises from **`0.0000` (`m=0.0`)** -> **`0.0200` (`m=0.5`)** -> **`0.1400` (`m=1.0`)**.

## Next: P5 Polish
- Verify friendly error handling if model fails to load, accessibility audit, complete `README.md` (with Mermaid architecture diagram, measured results, limitations, Intel section, benchmark reproduction), `.gitignore` check, `LICENSE`, and fresh-clone build test.
