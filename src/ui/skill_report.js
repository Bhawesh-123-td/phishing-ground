/**
 * End-screen Skill Report and between-level Learn Card components.
 */

import { FAMILY_ADVICE, FAMILY_LABELS } from '../game/levels.js';
import { renderUnderTheHoodPanel } from './under_the_hood.js';

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function computeSkillMetrics(allHistory) {
  const total = allHistory.length;
  const correct = allHistory.filter((h) => h.result.verdictCorrect).length;

  const legitRows = allHistory.filter((h) => !h.message.is_scam);
  const falsePositives = legitRows.filter((h) => h.result.outcome === 'false_alarm').length;
  const fpr = legitRows.length > 0 ? falsePositives / legitRows.length : 0;

  const avgDecisionSec =
    total > 0
      ? allHistory.reduce((acc, h) => acc + (h.decisionMs || 0), 0) / total / 1000
      : 0;

  // Red-flag recall across scam messages (capped at 2 flags per message since UI allows up to 2)
  let matchedFlags = 0;
  let possibleFlags = 0;
  for (const h of allHistory) {
    if (!h.message.is_scam) continue;
    const truth = h.message.flags || [];
    const cap = Math.min(2, truth.length);
    possibleFlags += cap;
    matchedFlags += Math.min(cap, (h.result.matchedFlags || []).length);
  }
  const flagRecall = possibleFlags > 0 ? matchedFlags / possibleFlags : 0;

  const byFamily = {};
  for (const h of allHistory) {
    const fam = h.message.family;
    if (!byFamily[fam]) {
      byFamily[fam] = { family: fam, total: 0, correct: 0 };
    }
    byFamily[fam].total += 1;
    if (h.result.verdictCorrect) byFamily[fam].correct += 1;
  }

  const familyRows = Object.values(byFamily).map((row) => ({
    ...row,
    accuracy: row.total > 0 ? row.correct / row.total : 0,
  }));

  const scamFamilies = familyRows.filter((r) => r.family !== 'safe_legit');
  scamFamilies.sort((a, b) => a.accuracy - b.accuracy || b.total - a.total);
  const weakest = scamFamilies.length > 0 ? scamFamilies[0] : null;

  return {
    total,
    correct,
    accuracy: total > 0 ? correct / total : 0,
    legitCount: legitRows.length,
    falsePositives,
    fpr,
    avgDecisionSec,
    matchedFlags,
    possibleFlags,
    flagRecall,
    familyRows,
    weakest,
  };
}

export function renderLearnCard(level) {
  const card = level.learnCard;
  if (!card) return '';
  const items = card.tips.map((t) => `<li>${escapeHtml(t)}</li>`).join('');
  return `
    <div class="learn-card" aria-label="Safety learn card">
      <div class="learn-head">
        <span class="level-tag">Suraksha Field Note</span>
        <h3>📘 ${escapeHtml(card.title)}</h3>
      </div>
      <ul class="learn-list">${items}</ul>
    </div>
  `;
}

export function renderSkillReportScreen({
  allHistory,
  score,
  bestStreak,
  mutationIntensity,
  scorer,
  benchmarks,
  benchmarksError,
}) {
  const m = computeSkillMetrics(allHistory);
  const pct = (v) => `${Math.round(v * 100)}%`;

  const familyBars = m.familyRows
    .map((row) => {
      const p = Math.round(row.accuracy * 100);
      const low = p < 70;
      return `
        <div class="fam-row">
          <div class="fam-label">
            <span>${escapeHtml(FAMILY_LABELS[row.family] || row.family)}</span>
            <span><strong>${p}%</strong> (${row.correct}/${row.total})</span>
          </div>
          <div class="meter-track" aria-hidden="true">
            <div class="meter-fill ${low ? 'low' : ''}" style="width:${p}%"></div>
          </div>
        </div>
      `;
    })
    .join('');

  const weakestHtml = m.weakest
    ? `
      <div class="weakest-box">
        <h4>🎯 Weakest Scam Family: ${escapeHtml(FAMILY_LABELS[m.weakest.family] || m.weakest.family)} (${pct(m.weakest.accuracy)})</h4>
        <p>${escapeHtml(FAMILY_ADVICE[m.weakest.family] || 'Review red flags carefully and verify through official channels.')}</p>
      </div>
    `
    : '';

  const uthHtml = renderUnderTheHoodPanel({
    scorer,
    benchmarks,
    benchmarksError,
    onCloseButton: false,
  });

  return `
    <section class="panel summary-card" aria-label="Final Skill Report">
      <span class="level-tag">Suraksha Desk · Analyst Debrief</span>
      <h2>🏅 Skill Report</h2>
      <p style="color:var(--muted);">
        Completed ${m.total} messages across your shift (peak Scammer AI mutation m = ${mutationIntensity.toFixed(2)}).
      </p>

      <div class="summary-grid">
        <div class="stat-box">
          <span class="val">${pct(m.accuracy)}</span>
          <span class="lbl">Overall Accuracy (${m.correct}/${m.total})</span>
        </div>
        <div class="stat-box">
          <span class="val">${pct(m.fpr)}</span>
          <span class="lbl">False-Positive Rate (${m.falsePositives}/${m.legitCount})</span>
        </div>
        <div class="stat-box">
          <span class="val">${m.avgDecisionSec.toFixed(1)}s</span>
          <span class="lbl">Avg Decision Time</span>
        </div>
        <div class="stat-box">
          <span class="val">${pct(m.flagRecall)}</span>
          <span class="lbl">Red-Flag Recall (${m.matchedFlags}/${m.possibleFlags})</span>
        </div>
        <div class="stat-box">
          <span class="val">${score}</span>
          <span class="lbl">Final Score</span>
        </div>
        <div class="stat-box">
          <span class="val">${bestStreak} 🔥</span>
          <span class="lbl">Best Streak</span>
        </div>
      </div>

      <div class="uth-section">
        <h4>Accuracy by Message Family</h4>
        <div class="fam-list">${familyBars || '<p class="uth-sub">No messages recorded yet.</p>'}</div>
      </div>

      ${weakestHtml}

      <div style="display:flex;gap:0.75rem;flex-wrap:wrap;margin:1.1rem 0;">
        <button type="button" id="replay-all-btn" class="btn-primary">Start Fresh Shift (Level 1) ↻</button>
      </div>
    </section>

    <div style="margin-top:1rem;">
      ${uthHtml}
    </div>
  `;
}
