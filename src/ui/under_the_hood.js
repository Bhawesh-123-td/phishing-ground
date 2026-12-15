/**
 * "Under the hood" technical panel:
 * - Engine toggle (Browser WASM vs optional Local OpenVINO server)
 * - Live in-session latency telemetry
 * - Measured ONNX Runtime CPU vs OpenVINO CPU benchmarks from public/benchmarks.json
 */

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export async function loadBenchmarksJson() {
  const url = new URL('benchmarks.json', document.baseURI).href;
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`benchmarks.json unavailable (${resp.status})`);
  }
  return resp.json();
}

export function renderUnderTheHoodPanel({
  scorer,
  benchmarks,
  benchmarksError,
  onCloseButton = true,
}) {
  const local = scorer.localServer;
  const wasmStats = scorer.getLatencyStats('wasm');
  const ovStats = scorer.getLatencyStats('openvino');
  const activeStats = scorer.getLatencyStats(scorer.engine);

  const fmtMs = (v) => (typeof v === 'number' ? `${v.toFixed(2)} ms` : '—');

  const engineControls = `
    <div class="uth-engine-box">
      <div class="uth-row-between">
        <div>
          <strong style="font-size:0.9rem;">Inference Engine</strong>
          <p class="uth-sub">Messages are scored on-device and never sent to any external server.</p>
        </div>
        <div class="engine-toggle" role="group" aria-label="Inference engine toggle">
          <button
            type="button"
            class="btn-chip ${scorer.engine === 'wasm' ? 'active' : ''}"
            data-engine="wasm"
            aria-pressed="${scorer.engine === 'wasm' ? 'true' : 'false'}"
          >
            Browser WASM
          </button>
          <button
            type="button"
            class="btn-chip ${scorer.engine === 'openvino' ? 'active' : ''}"
            data-engine="openvino"
            aria-pressed="${scorer.engine === 'openvino' ? 'true' : 'false'}"
            ${local.available ? '' : 'disabled'}
            title="${escapeHtml(local.reason)}"
          >
            Local OpenVINO
          </button>
        </div>
      </div>
      <div class="uth-server-note">
        <span>${local.available ? '🟢' : '⚪'} ${escapeHtml(local.reason)}</span>
        ${
          local.isLocalOrigin
            ? `<button type="button" id="recheck-ov-btn" class="btn-chip">Re-check /health</button>`
            : ''
        }
      </div>
    </div>
  `;

  const liveTelemetry = `
    <div class="uth-section">
      <h4>Live Session Telemetry (${scorer.engine === 'openvino' ? 'Local OpenVINO CPU' : 'Browser WASM CPU'})</h4>
      <div class="summary-grid" style="margin:0.5rem 0 0;">
        <div class="stat-box">
          <span class="val">${scorer.engine === 'openvino' ? 'OpenVINO' : 'WASM'}</span>
          <span class="lbl">Active Engine</span>
        </div>
        <div class="stat-box">
          <span class="val">${fmtMs(activeStats.p50Ms)}</span>
          <span class="lbl">Live p50 (${activeStats.count} runs)</span>
        </div>
        <div class="stat-box">
          <span class="val">${fmtMs(activeStats.p95Ms)}</span>
          <span class="lbl">Live p95</span>
        </div>
        <div class="stat-box">
          <span class="val">${wasmStats.count} / ${ovStats.count}</span>
          <span class="lbl">WASM / OV Runs</span>
        </div>
      </div>
    </div>
  `;

  let benchHtml = `<p class="uth-sub">Loading measured Intel CPU benchmarks...</p>`;
  if (benchmarksError) {
    benchHtml = `<p class="uth-sub">Could not load benchmarks.json: ${escapeHtml(benchmarksError)}</p>`;
  } else if (benchmarks) {
    const hw = benchmarks.hardware;
    const ver = benchmarks.versions;
    const par = benchmarks.parity;
    const rows = benchmarks.benchmarks
      .map((b) => {
        const ort = b.onnxruntime_cpu;
        const ov = b.openvino_cpu;
        return `
          <tr>
            <td><strong>${b.batch_size}</strong></td>
            <td>${ort.p50_ms.toFixed(3)} ms</td>
            <td>${ort.p95_ms.toFixed(3)} ms</td>
            <td>${Math.round(ort.throughput_p50_msgs_per_sec).toLocaleString()} /s</td>
            <td>${ov.p50_ms.toFixed(3)} ms</td>
            <td>${ov.p95_ms.toFixed(3)} ms</td>
            <td>${Math.round(ov.throughput_p50_msgs_per_sec).toLocaleString()} /s</td>
            <td>${b.openvino_speedup_p50.toFixed(2)}x</td>
          </tr>
        `;
      })
      .join('');

    benchHtml = `
      <div class="uth-section">
        <div class="uth-row-between">
          <h4>Intel CPU Benchmark (Measured on This Machine)</h4>
          <span class="pill">Measured ${escapeHtml(benchmarks.measured_at_utc)}</span>
        </div>
        <p class="uth-sub">
          <strong>CPU (OpenVINO property):</strong> ${escapeHtml(hw.cpu_name_openvino)} ·
          <strong>OS:</strong> ${escapeHtml(hw.os)}<br />
          <strong>Versions:</strong> OpenVINO ${escapeHtml(ver.openvino)}, ONNX Runtime ${escapeHtml(ver.onnxruntime)}, Python ${escapeHtml(hw.python_version)}<br />
          <strong>ORT vs OpenVINO Parity:</strong> ${par.wild_messages_checked} wild msgs, max prob diff <code>${par.max_prob_abs_diff}</code>, ${par.argmax_mismatches} argmax mismatches
        </p>

        <div class="uth-table-wrap">
          <table class="uth-table">
            <thead>
              <tr>
                <th>Batch</th>
                <th>ORT p50</th>
                <th>ORT p95</th>
                <th>ORT Thru (p50)</th>
                <th>OpenVINO p50</th>
                <th>OpenVINO p95</th>
                <th>OV Thru (p50)</th>
                <th>OV vs ORT</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>

        <p class="uth-honest">${escapeHtml(benchmarks.honest_summary)}</p>
      </div>
    `;
  }

  return `
    <section class="panel uth-panel" aria-label="Under the hood technical details">
      <div class="uth-row-between" style="margin-bottom:0.75rem;">
        <div>
          <span class="level-tag">Intel Integration & On-Device Proof</span>
          <h3 style="margin:0.15rem 0 0;">⚙️ Under the Hood</h3>
        </div>
        ${
          onCloseButton
            ? `<button type="button" id="close-uth-btn" class="btn-chip">✕ Close</button>`
            : ''
        }
      </div>
      ${engineControls}
      ${liveTelemetry}
      ${benchHtml}
      <div class="uth-section">
        <h4>Four-Layer Investigation Architecture &amp; Measured Limits</h4>
        <ul class="learn-list" style="font-size:0.81rem;color:var(--muted);margin-bottom:0.45rem;">
          <li><strong>1. On-Device Model Prediction:</strong> Text is hashed locally into 8,192 word (1–2) &amp; char (3–4) n-gram buckets and scored by a 2-layer MLP (<code>scam_detector.onnx</code>) via Browser WASM (or optional local OpenVINO CPU). Zero messages leave your device.</li>
          <li><strong>2. Occlusion Sensitivity (Approximate):</strong> Single-word removal measures how sensitive <em>this classifier’s probability</em> is to individual tokens in one batched call—it is a local perturbation heuristic, not definitive causal proof.</li>
          <li><strong>3. Rule-Based Forensics:</strong> <code>Inspect Sender</code> &amp; <code>Inspect Links</code> apply transparent, deterministic header/URL/policy checks independently of both the model and the hidden answer key.</li>
          <li><strong>4. Human Decision:</strong> You combine all evidence to issue the final SAFE or SCAM verdict.</li>
        </ul>
        <p class="uth-honest" style="margin-top:0.35rem;">
          <strong>Measured Limit (<code>eval/results.json</code>):</strong> When adaptive Scammer AI heavily obfuscates text (leetspeak, spacing, Hinglish at <code>m = 1.0</code>), measured evasion on unseen scam templates rises from <strong>4.2%</strong> to <strong>22.2%</strong> (and <strong>0.0% → 18.0%</strong> on hand-written wild scams). AI is an assistant—never an infallible oracle.
        </p>
      </div>
    </section>
  `;
}
