# Deploy Guide (free static hosting)

The game is a fully static site: `npm run build` writes everything to `dist/`. Nothing runs on a server; the ONNX model and ONNX Runtime WASM files are served from the same site as the game.

Measured `dist/` contents on the dev machine (9 files, 32,026,096 bytes total):

| File | Bytes | Notes |
|---|---|---|
| `models/scam_detector.onnx` | 2,099,889 | the classifier |
| `ort/ort-wasm-simd-threaded.wasm` | 14,848,852 | ONNX Runtime WASM (loaded at runtime) |
| `ort/ort-wasm-simd-threaded.mjs` | 24,738 | WASM loader |
| `assets/ort-wasm-simd-threaded-*.wasm` | 14,848,852 | duplicate copy Vite emits from the ORT bundle; see "Known issues" |

> [!NOTE]
> Build on Node LTS (22). The dev machine runs Node v25.2.1 (not an LTS release); `netlify.toml` and the GitHub workflow pin Node 22.

---

## Step 0 — Put the repo on GitHub (needed for both options)

1. Set your real git identity (the repo currently uses a placeholder):
   ```powershell
   cd "c:\Users\Dell\Downloads\New folder (14)\phishing-ground"
   git config user.name "Your Name"
   git config user.email "you@example.com"
   ```
2. On github.com: **New repository** → name `phishing-ground` → **Public** → do **not** add a README/.gitignore/license (the repo already has them) → **Create repository**.
3. Push (replace `YOUR-USER`):
   ```powershell
   git remote add origin https://github.com/YOUR-USER/phishing-ground.git
   git push -u origin main
   ```

---

## Option A — Netlify (recommended)

1. Go to https://app.netlify.com and sign in with GitHub (free plan).
2. **Add new site** → **Import an existing project** → **GitHub** → pick `phishing-ground`.
3. Netlify reads `netlify.toml` automatically: build command `npm run build`, publish directory `dist`, Node 22. Leave the defaults and click **Deploy**.
4. Wait for the deploy log to say **Published**. Your URL looks like `https://<random-name>.netlify.app`. You can rename it under **Site configuration → Change site name**.
5. Every `git push` to `main` redeploys automatically.

**No-git fallback (fastest, if GitHub push is blocked):** run `npm run build`, then in Netlify use **Add new site → Deploy manually** and drag the `dist` folder onto the page.

---

## Option B — GitHub Pages

1. In the GitHub repo: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. The workflow `.github/workflows/deploy-pages.yml` runs on every push to `main` (or run it by hand: **Actions → Deploy to GitHub Pages → Run workflow**).
3. When the run is green, the site is at `https://YOUR-USER.github.io/phishing-ground/`.

The Vite `base` is `'./'` (relative), so the same build works at a domain root (Netlify) and under the `/phishing-ground/` subpath (Pages). No config change is needed.

---

## Post-deploy checklist (do this on the live URL)

Open the live URL in a desktop browser, press `F12`, open the **Network** tab, tick **Disable cache**, then reload.

- [ ] Page renders the Suraksha Desk (not a blank page).
- [ ] Top-right pill changes to **"⚡ ORT-Web WASM Ready · p50 … ms / p95 … ms"** (not "AI Unavailable").
- [ ] Network shows these requests with status **200**, all from the **same domain** as the page:
  - [ ] `…/models/model_meta.json`
  - [ ] `…/models/scam_detector.onnx` (≈ 2.1 MB)
  - [ ] `…/ort/ort-wasm-simd-threaded.mjs`
  - [ ] `…/ort/ort-wasm-simd-threaded.wasm` (≈ 14.8 MB; response header `content-type: application/wasm`)
- [ ] Filter the Network list by "Domain": the only domain listed is your site (no CDN, no analytics, no API calls).
- [ ] Click **Scan with AI Co-pilot**: a risk %, "Batched N variants in X ms", and highlighted words appear.
- [ ] **On-device proof:** after the page has loaded, set Network throttling to **Offline**, then click **Scan** on a new message. It still works, because the model is already in browser memory and scoring makes no network call. (A full *reload* while offline will fail; there is no service worker. That is expected.)
- [ ] Finish one level (10 messages) and see the level summary.
- [ ] Open the URL on a phone: layout fits, SAFE / SCAM / flag buttons are tappable.
- [ ] Copy the live URL into the README and the submission form.

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Blank page, 404s for `assets/*.js` | Wrong publish folder | Publish directory must be `dist` |
| "AI Unavailable", 404 on `ort/ort-wasm-simd-threaded.wasm` | `public/ort/` was not staged before build | Build must run `npm run build` (its `prebuild` step copies the files); `npm ci` also runs it via `postinstall` |
| WASM error mentioning MIME type | Host serves `.wasm` with the wrong content type | Netlify and GitHub Pages serve `application/wasm` by default; check response headers |
| Pages URL works but shows an old version | Cached deploy | Hard reload (`Ctrl+Shift+R`) and confirm the latest Actions run is green |

## Known issues (honest list)

- `dist/` contains the ORT WASM binary twice (≈ 14.8 MB extra deploy size). The `onnxruntime-web/wasm` bundle references its own copy, and Vite emits it into `assets/`. At runtime the game sets `ort.env.wasm.wasmPaths` to `ort/`, so players download only one copy. This is harmless on Netlify and Pages size limits; it was left as is to avoid touching working code before the deadline.
- First load downloads ≈ 17 MB (WASM + model) before the AI pill turns ready. The game is playable in manual mode during loading.
