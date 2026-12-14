/**
 * Candy-Crush-inspired Campaign Progression Map & Analyst Profile / Achievements UI.
 * Displays 5 Worlds (World 1 playable with 5 winding levels + Worlds 2-5 future districts),
 * star ratings, locked/unlocked states, citizen consequences, and mission preview card.
 */

import { LEVELS } from '../game/levels.js';
import { getMissionProfile, WORLDS } from '../game/campaign.js';
import { ACHIEVEMENTS, ANALYST_RANKS, computeAnalystRank } from '../game/stars.js';
import { getCompletedCount, getTotalStars, isLevelUnlocked } from '../game/persistence.js';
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

const PERSONA_AVATARS = ['👵🏽', '🧑🏽‍🎓', '👨🏽‍💼', '🛵', '👩🏽‍🏫'];

function renderStarsInline(count, max = 3) {
  return Array.from({ length: max }, (_, i) =>
    `<span class="map-star ${i < count ? 'earned' : ''}" aria-hidden="true">${i < count ? '★' : '☆'}</span>`,
  ).join('');
}

function buildWindingPathSegments(points, unlockedLevel) {
  const segs = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const p1 = points[i];
    const p2 = points[i + 1];
    const x1 = p1.x * 10;
    const y1 = p1.y * 4.2;
    const x2 = p2.x * 10;
    const y2 = p2.y * 4.2;
    const cx1 = x1 + (x2 - x1) * 0.45;
    const cy1 = y1;
    const cx2 = x1 + (x2 - x1) * 0.55;
    const cy2 = y2;
    const unlocked = unlockedLevel >= i + 2;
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
            <span class="val">★ ${totalStars} / 15</span>
            <span class="lbl">Campaign Stars</span>
          </div>
          <div class="stat-box">
            <span class="val">${completedCount} / 5</span>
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
              : 'Maximum World 1 rank reached — Chief Security Officer!'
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

  const worldTabsHtml = WORLDS.map((w) => {
    const active = w.id === selectedWorldId;
    return `
      <button
        type="button"
        class="world-tab ${active ? 'active' : ''} ${w.playable ? 'playable' : 'future'}"
        data-world="${w.id}"
        aria-pressed="${active ? 'true' : 'false'}"
      >
        <span class="world-tab-num">${w.playable ? '●' : '🔒'} W${w.id}</span>
        <span class="world-tab-name">${escapeHtml(w.shortName.replace(/^World \d+:\s*/i, ''))}</span>
      </button>
    `;
  }).join('');

  const activeWorld = WORLDS.find((w) => w.id === selectedWorldId) || WORLDS[0];

  let mainBoardHtml = '';
  let previewDockHtml = '';

  if (activeWorld.playable) {
    const points = LEVELS.map((lv) => getMissionProfile(lv.id).mapPos);
    const svgPaths = buildWindingPathSegments(points, save.unlockedLevel);

    const nodesHtml = LEVELS.map((lv, idx) => {
      const profile = getMissionProfile(lv.id);
      const unlocked = isLevelUnlocked(save, lv.id);
      const rec = save.levels?.[lv.id] || {};
      const bestStars = rec.bestStars || 0;
      const completed = bestStars >= 1;
      const isFrontier = unlocked && !completed && lv.id === save.unlockedLevel;
      const isSelected = lv.id === selectedLevelId;
      const justUnlocked = lv.id === newlyUnlockedLevelId;
      const avatar = PERSONA_AVATARS[idx] || '🛡️';
      const outcomeBadge =
        rec.lastOutcome === 'protected'
          ? '<span class="node-citizen-tag ok">🛡️ Protected</span>'
          : rec.lastOutcome === 'compromised'
            ? '<span class="node-citizen-tag warn">⚠ Retry</span>'
            : '';

      return `
        <button
          type="button"
          class="map-node ${unlocked ? 'unlocked' : 'locked'} ${completed ? 'completed' : ''} ${isFrontier ? 'frontier' : ''} ${profile.isBoss ? 'boss' : ''} ${isSelected ? 'selected' : ''} ${justUnlocked ? 'just-unlocked' : ''}"
          style="left:${profile.mapPos.x}%;top:${profile.mapPos.y}%;"
          data-map-level="${lv.id}"
          aria-label="Case ${lv.id}: ${escapeHtml(lv.title)} (${unlocked ? `${bestStars} of 3 stars` : 'Locked'})"
        >
          <span class="map-node-badge">${profile.isBoss ? 'BOSS' : `0${lv.id}`}</span>
          <span class="map-node-avatar" aria-hidden="true">${unlocked ? avatar : '🔒'}</span>
          <span class="map-node-stars">${unlocked ? renderStarsInline(bestStars) : '<span class="map-lock-txt">LOCKED</span>'}</span>
          <span class="map-node-title">${escapeHtml(lv.personaName.split(' ')[0])}</span>
          ${outcomeBadge}
        </button>
      `;
    }).join('');

    mainBoardHtml = `
      <div class="map-board" role="region" aria-label="World 1 progression path">
        <div class="map-board-grid" aria-hidden="true"></div>
        <div class="map-world-banner">
          <div>
            <span class="level-tag">${escapeHtml(activeWorld.name)}</span>
            <h2 style="margin:0.12rem 0 0;font-size:1.1rem;">${escapeHtml(activeWorld.subtitle)}</h2>
          </div>
          <span class="pill">★ ${totalStars} / 15 Stars · ${completedCount}/5 Cleared</span>
        </div>

        <svg class="map-svg-path" viewBox="0 0 1000 420" preserveAspectRatio="none" aria-hidden="true">
          ${svgPaths}
        </svg>

        <div class="map-nodes-layer">
          ${nodesHtml}
        </div>
      </div>
    `;

    const selLevel = LEVELS.find((l) => l.id === selectedLevelId) || LEVELS[0];
    const selProfile = getMissionProfile(selLevel.id);
    const selUnlocked = isLevelUnlocked(save, selLevel.id);
    const selRec = save.levels?.[selLevel.id] || {};
    const selAvatar = PERSONA_AVATARS[selLevel.id - 1] || '🛡️';
    const statusLabel = selUnlocked
      ? selRec.bestStars >= 1
        ? `Cleared (${selRec.bestStars}★ · Best ${selRec.bestScore} pts)`
        : 'Unlocked & Ready'
      : `Locked — Clear Case 0${selLevel.id - 1} with at least 1★ to unlock`;

    previewDockHtml = `
      <aside class="map-detail-dock" aria-label="Selected mission details">
        <div class="map-detail-left">
          <div class="map-detail-avatar">${selUnlocked ? selAvatar : '🔒'}</div>
          <div>
            <div style="display:flex;flex-wrap:wrap;gap:0.4rem;align-items:center;">
              <span class="level-tag">Case 0${selLevel.id} · ${escapeHtml(selProfile.typeLabel)}</span>
              <span class="pill">${escapeHtml(selProfile.difficultyLabel)}</span>
              <span class="pill">${selUnlocked ? renderStarsInline(selRec.bestStars || 0) : '🔒 Locked'}</span>
            </div>
            <h3 style="margin:0.2rem 0 0.15rem;font-size:1.08rem;">
              ${escapeHtml(selLevel.title)} — ${escapeHtml(selLevel.personaName)}
            </h3>
            <p style="margin:0;font-size:0.83rem;color:var(--muted);">
              ${escapeHtml(selProfile.storyHook)}
            </p>
            <p style="margin:0.32rem 0 0;font-size:0.77rem;color:${selUnlocked ? '#7dd3fc' : '#fda4af'};">
              <strong>Status:</strong> ${escapeHtml(statusLabel)} ·
              <strong>Savings at risk:</strong> ${formatRupees(selLevel.startingSavings)}
            </p>
            ${
              mapNotice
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
    `;
  } else {
    mainBoardHtml = `
      <div class="map-board map-future-board" role="region" aria-label="${escapeHtml(activeWorld.name)}">
        <div class="map-future-card">
          <span class="level-tag" style="color:${activeWorld.accent};">FUTURE CAMPAIGN DISTRICT · LEVELS ${activeWorld.levelRange[0]}–${activeWorld.levelRange[1]}</span>
          <h2 style="margin:0.3rem 0 0.35rem;">🔒 ${escapeHtml(activeWorld.name)}</h2>
          <p style="color:var(--muted);max-width:560px;margin:0 auto 0.9rem;">
            <strong>Theme:</strong> ${escapeHtml(activeWorld.theme)}.
            Complete <strong>World 1: The First Shift</strong> (5 playable missions) in the current build first—future chapters plug straight into this campaign architecture.
          </p>
          <div class="flags-grid" style="justify-content:center;margin-bottom:1rem;">
            ${activeWorld.topics.map((t) => `<span class="pill">${escapeHtml(t)}</span>`).join('')}
          </div>
          <button type="button" id="map-return-w1-btn" class="btn-primary">
            ← Return to World 1 (Active Shift)
          </button>
        </div>
      </div>
    `;
  }

  return `
    <div class="campaign-world">
      <div class="campaign-bg" style="background-image:url('${deskUrl}')" aria-hidden="true"></div>
      <div class="campaign-vignette" aria-hidden="true"></div>

      <header class="campaign-header">
        <div class="campaign-brand">
          <img src="${charUrl}" alt="Cris" class="campaign-cris-thumb" />
          <div>
            <span class="level-tag">PHISHING GROUND · CAMPAIGN MAP</span>
            <div style="display:flex;align-items:center;gap:0.55rem;flex-wrap:wrap;">
              <strong style="font-size:1rem;">${rankInfo.rank.badge} ${escapeHtml(rankInfo.rank.title)}</strong>
              <span class="pill">★ ${totalStars} / 15</span>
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
        ${mainBoardHtml}
        ${previewDockHtml}
      </main>

      ${showProfileModal ? renderProfileModalHtml(save) : ''}
    </div>
  `;
}
