/**
 * Endless Candy-Crush-Inspired Campaign Progression Map & Analyst Profile UI.
 * Displays Worlds 1–5 + Endless Sectors dynamically, winding SVG level paths,
 * handcrafted & validated procedural missions, star badges, and unlock logic.
 */

import {
  getVisibleWorlds,
  getWorldLevels,
  getWorldMeta,
} from '../game/campaign_manager.js';
import { ACHIEVEMENTS, ANALYST_RANKS, computeAnalystRank } from '../game/stars.js';
import { getCompletedCount, getTotalStars } from '../game/persistence.js';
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

function renderStarsInline(count, max = 3) {
  return Array.from({ length: max }, (_, i) =>
    `<span class="map-star ${i < count ? 'earned' : ''}" aria-hidden="true">${i < count ? '★' : '☆'}</span>`,
  ).join('');
}

function buildWindingPathSegments(items) {
  const segs = [];
  for (let i = 0; i < items.length - 1; i += 1) {
    const p1 = items[i].mission.mapPos;
    const p2 = items[i + 1].mission.mapPos;
    const x1 = p1.x * 10;
    const y1 = p1.y * 4.2;
    const x2 = p2.x * 10;
    const y2 = p2.y * 4.2;
    const cx1 = x1 + (x2 - x1) * 0.45;
    const cy1 = y1;
    const cx2 = x1 + (x2 - x1) * 0.55;
    const cy2 = y2;
    const unlocked = items[i + 1].unlocked;
    segs.push(
      `<path d="M ${x1} ${y1} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x2} ${y2}" class="map-path-seg ${unlocked ? 'unlocked' : 'locked'}" />`,
    );
  }
  return segs.join('');
}

export function renderProfileModalHtml(save) {
  const totalStars = getTotalStars(save);
  const completedCount = getCompletedCount(save);
  const rankInfo = computeAnalystRank(totalStars);
  const unlockedSet = new Set(save.achievements || []);

  const ranksHtml = ANALYST_RANKS.map((r, i) => {
    const active = i === rankInfo.rankIndex;
    const reached = totalStars >= r.minStars;
    return `
      <div class="rank-pill ${active ? 'active' : reached ? 'reached' : ''}">
        <span>${r.badge} ${escapeHtml(r.title)}</span>
        <span class="rank-req">${r.minStars}★</span>
      </div>
    `;
  }).join('');

  const achHtml = ACHIEVEMENTS.map((a) => {
    const earned = unlockedSet.has(a.id);
    return `
      <div class="ach-card ${earned ? 'earned' : 'locked'}">
        <div class="ach-icon">${earned ? a.icon : '🔒'}</div>
        <div>
          <div class="ach-title">${escapeHtml(a.title)}</div>
          <div class="ach-desc">${escapeHtml(a.desc)}</div>
        </div>
      </div>
    `;
  }).join('');

  return `
    <div class="modal-backdrop" id="profile-backdrop" role="dialog" aria-modal="true" aria-label="Analyst profile and achievements">
      <div class="settings-modal">
        <div class="uth-row-between">
          <div>
            <span class="level-tag">Analyst Dossier · Cris</span>
            <h2 style="margin:0.15rem 0 0;font-size:1.18rem;">
              ${rankInfo.rank.badge} ${escapeHtml(rankInfo.rank.title)}
            </h2>
          </div>
          <button type="button" id="close-profile-btn" class="btn-chip">✕ Close (Esc)</button>
        </div>

        <div class="summary-grid" style="margin:0.85rem 0;">
          <div class="stat-box">
            <span class="val">★ ${totalStars}</span>
            <span class="lbl">Campaign Stars</span>
          </div>
          <div class="stat-box">
            <span class="val">${completedCount}</span>
            <span class="lbl">Cases Cleared</span>
          </div>
          <div class="stat-box">
            <span class="val">${save.totalEvidenceFound || 0}</span>
            <span class="lbl">Clues Discovered</span>
          </div>
          <div class="stat-box">
            <span class="val">${(save.achievements || []).length} / ${ACHIEVEMENTS.length}</span>
            <span class="lbl">Achievements</span>
          </div>
        </div>

        <p class="uth-sub">
          ${
            rankInfo.nextRank
              ? `Earn <strong>${rankInfo.starsToNext}★</strong> more to promote to <strong>${escapeHtml(rankInfo.nextRank.title)}</strong>.`
              : 'Maximum Analyst Rank achieved — endless missions continue across sectors!'
          }
        </p>

        <div class="rank-ladder" aria-label="Analyst rank progression">${ranksHtml}</div>

        <h4 style="margin:0.95rem 0 0.45rem;font-size:0.9rem;">🏆 Achievements</h4>
        <div class="ach-grid">${achHtml}</div>
      </div>
    </div>
  `;
}

export function renderCampaignMapHtml({
  save,
  bank,
  selectedWorldId = 1,
  selectedLevelId = 1,
  newlyUnlockedLevelId = null,
  mapNotice = '',
  showProfileModal = false,
  hasSessionHistory = false,
}) {
  const totalStars = getTotalStars(save);
  const completedCount = getCompletedCount(save);
  const rankInfo = computeAnalystRank(totalStars);
  const deskUrl = resolveAssetUrl('assets/desk-workspace.jpg');
  const charUrl = resolveAssetUrl('assets/character-analyst.jpg');

  const visibleWorlds = getVisibleWorlds(save);
  const worldTabsHtml = visibleWorlds
    .map((w) => {
      const active = w.id === selectedWorldId;
      return `
        <button
          type="button"
          class="world-tab ${active ? 'active' : ''} ${w.worldUnlocked ? 'playable' : 'future'}"
          data-world="${w.id}"
          aria-pressed="${active ? 'true' : 'false'}"
        >
          <span class="world-tab-num">${w.worldUnlocked ? '●' : '🔒'} W${w.id}</span>
          <span class="world-tab-name">${escapeHtml(w.shortName.replace(/^World \d+:\s*/i, ''))}</span>
        </button>
      `;
    })
    .join('');

  const activeWorld = getWorldMeta(selectedWorldId);
  const worldUnlocked = (save?.unlockedLevel || 1) >= activeWorld.levelRange[0];
  const worldItems = getWorldLevels(save, selectedWorldId, bank);
  const svgPaths = buildWindingPathSegments(worldItems);

  const worldCleared = worldItems.filter((it) => (it.rec.bestStars || 0) >= 1).length;
  const worldStars = worldItems.reduce((acc, it) => acc + (it.rec.bestStars || 0), 0);

  const nodesHtml = worldItems
    .map(({ mission, unlocked, rec }) => {
      const bestStars = rec.bestStars || 0;
      const completed = bestStars >= 1;
      const isFrontier = unlocked && !completed && mission.levelNumber === save.unlockedLevel;
      const isSelected = mission.levelNumber === selectedLevelId;
      const justUnlocked = mission.levelNumber === newlyUnlockedLevelId;
      const numLabel = mission.levelNumber < 10 ? `0${mission.levelNumber}` : `${mission.levelNumber}`;
      const outcomeBadge =
        rec.lastOutcome === 'protected'
          ? '<span class="node-citizen-tag ok">🛡️ Safe</span>'
          : rec.lastOutcome === 'compromised'
            ? '<span class="node-citizen-tag warn">⚠ Retry</span>'
            : '';

      return `
        <button
          type="button"
          class="map-node ${unlocked ? 'unlocked' : 'locked'} ${completed ? 'completed' : ''} ${isFrontier ? 'frontier' : ''} ${mission.isBoss ? 'boss' : ''} ${isSelected ? 'selected' : ''} ${justUnlocked ? 'just-unlocked' : ''}"
          style="left:${mission.mapPos.x}%;top:${mission.mapPos.y}%;"
          data-map-level="${mission.levelNumber}"
          aria-label="Case ${numLabel}: ${escapeHtml(mission.title)} (${unlocked ? `${bestStars} of 3 stars` : 'Locked'})"
        >
          <span class="map-node-badge">${mission.isBoss ? 'BOSS' : numLabel}</span>
          <span class="map-node-avatar" aria-hidden="true">${unlocked ? mission.personaAvatar || '🛡️' : '🔒'}</span>
          <span class="map-node-stars">${unlocked ? renderStarsInline(bestStars) : '<span class="map-lock-txt">LOCKED</span>'}</span>
          <span class="map-node-title">${escapeHtml(mission.personaName.split(' ')[0])}</span>
          ${outcomeBadge}
        </button>
      `;
    })
    .join('');

  const selItem =
    worldItems.find((it) => it.mission.levelNumber === selectedLevelId) || worldItems[0];
  const selMission = selItem.mission;
  const selUnlocked = selItem.unlocked;
  const selRec = selItem.rec;
  const selNumLabel =
    selMission.levelNumber < 10 ? `0${selMission.levelNumber}` : `${selMission.levelNumber}`;
  const statusLabel = selUnlocked
    ? selRec.bestStars >= 1
      ? `Cleared (${selRec.bestStars}★ · Best ${selRec.bestScore} pts)`
      : 'Unlocked & Ready'
    : `Locked — Clear Case ${selMission.levelNumber - 1 < 10 ? `0${selMission.levelNumber - 1}` : selMission.levelNumber - 1} with at least 1★ to unlock`;
  const sourceBadge =
    selMission.source === 'handcrafted'
      ? '<span class="pill">Handcrafted Case</span>'
      : '<span class="pill" title="Generated deterministically offline and validated locally before saving">Procedural · Validated</span>';

  return `
    <div class="campaign-world">
      <div class="campaign-bg" style="background-image:url('${deskUrl}')" aria-hidden="true"></div>
      <div class="campaign-vignette" aria-hidden="true"></div>

      <header class="campaign-header">
        <div class="campaign-brand">
          <img src="${charUrl}" alt="Cris" class="campaign-cris-thumb" />
          <div>
            <span class="level-tag">PHISHING GROUND · ENDLESS CAMPAIGN</span>
            <div style="display:flex;align-items:center;gap:0.55rem;flex-wrap:wrap;">
              <strong style="font-size:1rem;">${rankInfo.rank.badge} ${escapeHtml(rankInfo.rank.title)}</strong>
              <span class="pill">★ ${totalStars} Stars · ${completedCount} Cleared</span>
            </div>
          </div>
        </div>

        <div class="hud-actions">
          <button type="button" id="map-profile-btn" class="btn-chip">
            🏆 Profile & Badges (${(save.achievements || []).length}/${ACHIEVEMENTS.length})
          </button>
          ${
            hasSessionHistory
              ? `<button type="button" id="map-report-btn" class="btn-chip">📊 Skill Report</button>`
              : ''
          }
          <button type="button" id="map-intro-btn" class="btn-chip">🎬 Intro</button>
          <button type="button" id="map-settings-btn" class="btn-chip">⚙ Settings</button>
        </div>
      </header>

      <main class="campaign-main">
        <nav class="world-tabs" aria-label="Campaign worlds">${worldTabsHtml}</nav>

        <div class="map-board" role="region" aria-label="${escapeHtml(activeWorld.name)} progression path">
          <div class="map-board-grid" aria-hidden="true"></div>
          <div class="map-world-banner">
            <div>
              <span class="level-tag" style="color:${activeWorld.accent};">${escapeHtml(activeWorld.name)} · LEVELS ${activeWorld.levelRange[0]}–${activeWorld.levelRange[1]}</span>
              <h2 style="margin:0.12rem 0 0;font-size:1.1rem;">
                ${worldUnlocked ? '' : '🔒 '}${escapeHtml(activeWorld.subtitle)}
              </h2>
            </div>
            <span class="pill">★ ${worldStars} / 15 Stars · ${worldCleared}/5 Cleared</span>
          </div>

          <svg class="map-svg-path" viewBox="0 0 1000 420" preserveAspectRatio="none" aria-hidden="true">
            ${svgPaths}
          </svg>

          <div class="map-nodes-layer">
            ${nodesHtml}
          </div>
        </div>

        <aside class="map-detail-dock" aria-label="Selected mission details">
          <div class="map-detail-left">
            <div class="map-detail-avatar">${selUnlocked ? selMission.personaAvatar || '🛡️' : '🔒'}</div>
            <div>
              <div style="display:flex;flex-wrap:wrap;gap:0.4rem;align-items:center;">
                <span class="level-tag">Case ${selNumLabel} · ${escapeHtml(selMission.typeLabel)}</span>
                <span class="pill">${escapeHtml(selMission.difficultyLabel)}</span>
                ${sourceBadge}
                <span class="pill">${selUnlocked ? renderStarsInline(selRec.bestStars || 0) : '🔒 Locked'}</span>
              </div>
              <h3 style="margin:0.2rem 0 0.15rem;font-size:1.08rem;">
                ${escapeHtml(selMission.title)} — ${escapeHtml(selMission.personaName)}
              </h3>
              <p style="margin:0;font-size:0.83rem;color:var(--muted);">
                ${escapeHtml(selMission.storyHook)}
              </p>
              <p style="margin:0.32rem 0 0;font-size:0.77rem;color:${selUnlocked ? '#7dd3fc' : '#fda4af'};">
                <strong>Status:</strong> ${escapeHtml(statusLabel)} ·
                <strong>Savings at risk:</strong> ${formatRupees(selMission.startingSavings)}
              </p>
              ${
                !worldUnlocked
                  ? `<p class="map-notice-inline">District locked: Clear Case ${activeWorld.levelRange[0] - 1} Boss first to unlock ${escapeHtml(activeWorld.shortName)}.</p>`
                  : mapNotice
                    ? `<p class="map-notice-inline" role="status">${escapeHtml(mapNotice)}</p>`
                    : ''
              }
            </div>
          </div>

          <div class="map-detail-actions">
            <button
              type="button"
              id="map-open-briefing-btn"
              class="btn-primary"
              ${selUnlocked ? '' : 'disabled'}
              style="margin-top:0;white-space:nowrap;"
            >
              ${selUnlocked ? (selRec.bestStars >= 1 ? '▶ Replay Mission Briefing' : '▶ Start Mission Briefing') : '🔒 Case Locked'}
            </button>
          </div>
        </aside>
      </main>

      ${showProfileModal ? renderProfileModalHtml(save) : ''}
    </div>
  `;
}
