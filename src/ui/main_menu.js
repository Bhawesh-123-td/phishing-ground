/**
 * Classic PC Investigation Main Menu Hub:
 * Sits cleanly between the 5-Scene Opening Cinematic and the Campaign Map.
 */

import { computeAnalystRank } from '../game/stars.js';
import { getCompletedCount, getTotalStars } from '../game/persistence.js';
import { resolveAssetUrl } from './cinematic.js';

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function renderMainMenuHtml({
  save,
  hasSessionHistory = false,
  activeEngineLabel = 'Browser WASM',
  showProfileModal = false,
  profileModalHtml = '',
}) {
  const deskUrl = resolveAssetUrl('assets/desk-workspace.jpg');
  const charUrl = resolveAssetUrl('assets/character-analyst.jpg');
  const totalStars = getTotalStars(save);
  const completedCount = getCompletedCount(save);
  const rankInfo = computeAnalystRank(totalStars);
  const frontierLevel = Math.max(1, save?.unlockedLevel || 1);
  const frontierLabel = frontierLevel < 10 ? `0${frontierLevel}` : `${frontierLevel}`;

  return `
    <div class="main-menu-screen" role="region" aria-label="Phishing Ground main menu">
      <div class="campaign-bg" style="background-image:url('${deskUrl}');opacity:0.38;filter:blur(2px) saturate(0.95);" aria-hidden="true"></div>
      <div class="campaign-vignette" aria-hidden="true"></div>

      <div class="main-menu-shell">
        <section class="main-menu-hero">
          <div class="menu-portrait-card">
            <img src="${charUrl}" alt="Cris, night cybersecurity analyst at Cipher Desk" class="menu-portrait-img" />
            <div class="menu-portrait-badge">
              <span>${rankInfo.rank.badge} ${escapeHtml(rankInfo.rank.title)}</span>
              <span>★ ${totalStars} · ${completedCount} Cleared</span>
            </div>
          </div>

          <div class="menu-title-block">
            <span class="level-tag">CIPHER DESK · ON-DEVICE INVESTIGATION</span>
            <h1 class="menu-logo">PHISHING GROUND</h1>
            <p class="menu-tagline">
              Inspect messages, uncover forensic clues, outsmart adaptive scam syndicates, and protect citizens—with local AI right on your workstation.
            </p>
            <div class="menu-tech-strip">
              <span class="pill">🔒 Zero Cloud Calls</span>
              <span class="pill">⚡ ${escapeHtml(activeEngineLabel)}</span>
              <span class="pill">🗺️ 5 Worlds · Endless Cases</span>
            </div>
          </div>
        </section>

        <nav class="main-menu-actions" aria-label="Main game menu">
          <button type="button" id="menu-continue-btn" class="menu-btn primary">
            <span class="menu-btn-icon">▶</span>
            <span>
              <strong>${completedCount > 0 ? `Continue Campaign · Case ${frontierLabel}` : 'Start First Shift · Case 01'}</strong>
              <small>Jump straight into your active mission briefing</small>
            </span>
          </button>

          <button type="button" id="menu-map-btn" class="menu-btn">
            <span class="menu-btn-icon">🗺️</span>
            <span>
              <strong>Campaign Map</strong>
              <small>Explore Worlds 1–5 (50 cases) + Endless procedural frontier</small>
            </span>
          </button>

          <button type="button" id="menu-profile-btn" class="menu-btn">
            <span class="menu-btn-icon">🏆</span>
            <span>
              <strong>Analyst Profile &amp; Ranks</strong>
              <small>${escapeHtml(rankInfo.rank.title)} · ${(save.achievements || []).length} badges earned</small>
            </span>
          </button>

          <button type="button" id="menu-settings-btn" class="menu-btn">
            <span class="menu-btn-icon">⚙</span>
            <span>
              <strong>Settings &amp; Under the Hood</strong>
              <small>Audio, reduced motion, Intel OpenVINO benchmarks &amp; engine</small>
            </span>
          </button>

          <div class="menu-secondary-row">
            <button type="button" id="menu-intro-btn" class="btn-chip">🎬 Replay Story Intro</button>
            ${
              hasSessionHistory
                ? `<button type="button" id="menu-report-btn" class="btn-chip">📊 Skill Report</button>`
                : ''
            }
          </div>
        </nav>
      </div>

      ${showProfileModal ? profileModalHtml : ''}
    </div>
  `;
}
