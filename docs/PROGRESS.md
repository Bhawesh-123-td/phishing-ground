# Phishing Ground — Progress Log

## P0: Setup (Completed)
- Verified machine environment:
  - CPU: `Intel(R) Core(TM) i7-8550U CPU @ 1.80GHz`
  - Python: `3.11.16` (`.venv` via `cpython-3.11.16-windows-x86_64-none`)
  - Node: `v25.2.1`, npm: `11.6.2`
  - Git: `git version 2.54.0.windows.1`
- Scaffolded `phishing-ground/` (`src/`, `public/models/`, `data/`, `training/`, `intel/`, `server/`, `eval/`, `docs/`).
- Configured Vite (`base: './'`) with dark placeholder landing page (`index.html`, `src/style.css`, `src/main.js`) and zero external network calls.
- Verified `npm run build` (`dist/` built cleanly) and `npm run dev` on `http://localhost:5173/` (rendered cleanly, 0 console errors).
- Initialized git repository and committed P0 (`chore(p0): scaffold phishing-ground repo, python 3.11 venv, and vite placeholder`).

## Next: P1 Data + Model
- Implement synthetic message generator (~6,000 messages, 6 classes, >=40 templates/class, template-level train/test split) + 60-message hand-written wild eval set.
- Implement identical FNV-1a 32-bit 8192-bucket hashing (word 1-2 grams + char 3-4 grams, log1p tf, L2 norm float32) in Python & JS with shared fixture parity tests.
- Train scikit-learn classifier, export ONNX via `skl2onnx` (no zipmap, dynamic batch), and write `eval/results.json`.
