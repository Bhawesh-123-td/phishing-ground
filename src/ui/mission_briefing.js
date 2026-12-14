/**
 * Pre-Desk Mission Briefing Screen:
 * Introduces citizen context, threat vulnerability, mission rules, and 3-star targets.
 */

import { formatRupees } from '../game/scoring.js';
import { resolveAssetUrl } from './cinematic.js';

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function renderMissionBriefingHtml({
  mission,
  save,
  chosenStance,
}) {
  const deskUrl = resolveAssetUrl('assets/desk-workspace.jpg');
  const charUrl = resolveAssetUrl('assets/character-analyst.jpg');
  const prevRec = save?.levels?.[mission.id];
  const numLabel = mission.id < 10 ? `0${mission.id}` : `${mission.id}`;

  let prevProtectedCount = 0;
  for (const id of Object.keys(save?.levels || {})) {
    if (Number(id) < mission.id && save.levels[id]?.lastOutcome === 'protected') {
      prevProtectedCount += 1;
    }
  }

  const continuityLine =
    mission.id === 1
      ? 'First case of the shift. Take your time—read senders and links carefully.'
      : prevProtectedCount >= mission.id - 1
        ? `Every earlier citizen (${prevProtectedCount}) is safe so far—keep that defense streak alive.`
        : `Prior citizens are counting on Cipher Desk to contain this campaign wave.`;

  const crisNote =
    chosenStance === 'instinct'
      ? 'Cris: “Check sender origin and URLs yourself first—click the Blue Mouse if you want an AI Scan.”'
      : 'Cris: “Inspect clues on the Laptop and use the Blue Mouse AI Scan on tricky wording.”';

  const secLimit = mission.speedSecondsOverride || mission.secondsPerMessage;
  const sourceBadge =
    mission.source === 'handcrafted'
      ? '<span class="pill">Handcrafted Case</span>'
      : '<span class="pill">Procedural · Validated</span>';

  return `
    <div class="briefing-screen">
      <div class="campaign-bg" style="background-image:url('${deskUrl}')" aria-hidden="true"></div>
      <div class="campaign-vignette" aria-hidden="true"></div>

      <section class="briefing-card" aria-label="Mission briefing">
        <div class="uth-row-between">
          <div>
            <span class="level-tag">WORLD ${mission.worldId} · CASE ${numLabel} BRIEFING · ${escapeHtml(mission.typeLabel)}</span>
            <h1 style="margin:0.2rem 0 0;font-size:clamp(1.25rem,2.6vw,1.65rem);">
              ${mission.personaAvatar || '🛡️'} ${escapeHtml(mission.title)}
            </h1>
          </div>
          <div style="display:flex;gap:0.4rem;flex-wrap:wrap;">
            ${sourceBadge}
            <span class="pill">${escapeHtml(mission.difficultyLabel)}</span>
            <span class="pill">⏱ ${secLimit}s / alert</span>
            <span class="pill">🖱️ ${mission.scanBudget} AI Scans</span>
          </div>
        </div>

        <div class="briefing-grid">
          <div class="briefing-panel">
            <span class="level-tag">Citizen Dossier</span>
            <h3 style="margin:0.25rem 0 0.2rem;">${escapeHtml(mission.personaName)} — ${escapeHtml(mission.personaRole)}</h3>
            <p style="margin:0 0 0.5rem;font-size:0.86rem;color:var(--muted);">${escapeHtml(mission.storyHook)}</p>
            <p class="briefing-vuln"><strong>Key Vulnerability:</strong> ${escapeHtml(mission.vulnerability)}</p>
            <div class="summary-grid" style="margin:0.65rem 0 0;">
              <div class="stat-box">
                <span class="val">${formatRupees(mission.startingSavings)}</span>
                <span class="lbl">Protected Savings</span>
              </div>
              <div class="stat-box">
                <span class="val">${formatRupees(-mission.scamPenalty)}</span>
                <span class="lbl">Missed Scam Hit</span>
              </div>
              <div class="stat-box">
                <span class="val">${prevRec?.bestStars || 0}★ / 3★</span>
                <span class="lbl">Your Best Rating</span>
              </div>
            </div>
          </div>

          <div class="briefing-panel">
            <span class="level-tag">Mission Objectives</span>
            <ul class="learn-list briefing-objectives">
              ${mission.objectives.map((o) => `<li>${escapeHtml(o)}</li>`).join('')}
            </ul>

            <div class="briefing-star-rubric">
              <div><strong>★☆☆ 1 Star:</strong> Save citizen &amp; hit ≥ 60% accuracy</div>
              <div><strong>★★☆ 2 Stars:</strong> ≥ 75% accuracy + collect ≥ 2 clues / flags</div>
              <div><strong>★★★ 3 Stars:</strong> ≥ 90% accuracy, 0 missed scams + ≥ 4 clues</div>
            </div>
          </div>
        </div>

        <div class="briefing-cris-bar">
          <img src="${charUrl}" alt="Cris" class="campaign-cris-thumb" />
          <div>
            <p style="margin:0;font-size:0.84rem;">${escapeHtml(crisNote)}</p>
            <p style="margin:0.18rem 0 0;font-size:0.76rem;color:var(--muted);">${escapeHtml(continuityLine)}</p>
          </div>
        </div>

        <div class="briefing-actions">
          <button type="button" id="briefing-back-btn" class="btn-chip" style="padding:0.65rem 1.05rem;">
            ← Back to Campaign Map
          </button>
          <button type="button" id="briefing-start-btn" class="btn-primary" style="margin-top:0;">
            ▶ Enter Desk Workspace <span class="key-hint">Enter</span>
          </button>
        </div>
      </section>
    </div>
  `;
}
