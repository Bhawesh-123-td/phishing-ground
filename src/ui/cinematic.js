/**
 * Real-time 3D-perspective + HTML5 Canvas cinematic introduction
 * starring the exact character portrait (assets/character-analyst.jpg)
 * and transitioning seamlessly into the exact workspace table (assets/desk-workspace.jpg).
 */

import { playCinematicChord, playPing } from '../game/sfx.js';

export function resolveAssetUrl(relPath) {
  return new URL(relPath, document.baseURI).href;
}

const SHOTS = [
  {
    durationMs: 4600,
    tag: 'SURAKSHA DESK · 23:40 HRS',
    title: 'THE ANALYST IN BLACK',
    caption:
      'Late at night under a single warm desk lamp, our analyst sits at the Suraksha Desk—the last line of defense for ordinary citizens.',
  },
  {
    durationMs: 4800,
    tag: 'INCOMING THREAT WAVE',
    title: 'SCAMS HIDING IN PLAIN SIGHT',
    caption:
      'Fake KYC freezes, UPI collect traps, and urgent impersonations flood phones every minute—disguised right beside genuine bank alerts.',
  },
  {
    durationMs: 4200,
    tag: 'LOCKING ONTO WORKSPACE',
    title: 'ON-DEVICE AI SHIELD ONLINE',
    caption:
      'Every message is analyzed strictly on his desk—never sent to the cloud. Now it is your turn to take control of the desk.',
  },
];

let rafId = null;
let shotTimer = null;
let resizeHandler = null;

export function stopCinematicLoop() {
  if (rafId !== null) {
    window.cancelAnimationFrame(rafId);
    rafId = null;
  }
  if (shotTimer !== null) {
    window.clearTimeout(shotTimer);
    shotTimer = null;
  }
  if (resizeHandler !== null) {
    window.removeEventListener('resize', resizeHandler);
    resizeHandler = null;
  }
}

export function renderCinematicHtml(shotIndex) {
  const shot = SHOTS[shotIndex] || SHOTS[0];
  const charUrl = resolveAssetUrl('assets/character-analyst.jpg');
  const deskUrl = resolveAssetUrl('assets/desk-workspace.jpg');
  const isLast = shotIndex === SHOTS.length - 1;

  const progressBars = SHOTS.map(
    (_, i) =>
      `<span class="cine-seg ${i < shotIndex ? 'done' : i === shotIndex ? 'active' : ''}"></span>`,
  ).join('');

  return `
    <section class="cine-stage shot-${shotIndex}" aria-label="Cinematic introduction">
      <div class="cine-bg-desk" style="background-image:url('${deskUrl}')"></div>
      <canvas id="cine-canvas" class="cine-canvas" aria-hidden="true"></canvas>

      <div class="cine-3d-world">
        ${
          shotIndex < 2
            ? `
          <div class="cine-char-rig">
            <div class="cine-rim-glow" aria-hidden="true"></div>
            <img src="${charUrl}" alt="Suraksha Desk analyst in black" class="cine-char-img" />
            <div class="cine-scan-overlay" aria-hidden="true"></div>
          </div>
        `
            : `
          <div class="cine-desk-dive">
            <img src="${deskUrl}" alt="Suraksha Desk workspace" class="cine-dive-img" />
            <div class="cine-holo-ring" aria-hidden="true">
              <span>ON-DEVICE AI READY</span>
            </div>
          </div>
        `
        }

        ${
          shotIndex === 1
            ? `
          <div class="cine-holo-layer" aria-hidden="true">
            <div class="cine-holo-card holo-1">⚠ FAKE KYC FREEZE · "Click now or A/c blocked!"</div>
            <div class="cine-holo-card holo-2">⚠ UPI COLLECT TRAP · "Enter PIN to receive Rs.4,999"</div>
            <div class="cine-holo-card holo-3 safe">✓ REAL BANK ALERT · "Never share OTP with anyone"</div>
            <div class="cine-holo-card holo-4">⚠ CUSTOMS BOND · "Illegal parcel seized!"</div>
          </div>
        `
            : ''
        }
      </div>

      <div class="cine-letterbox top">
        <span class="cine-tag">${shot.tag}</span>
        <div class="cine-progress">${progressBars}</div>
      </div>

      <div class="cine-letterbox bottom">
        <div class="cine-sub-wrap">
          <h2 class="cine-title">${shot.title}</h2>
          <p class="cine-caption">${shot.caption}</p>
        </div>
        <div class="cine-controls">
          <button type="button" id="cine-next-btn" class="cine-btn primary">
            ${isLast ? '▶ ENTER WORKSPACE' : 'NEXT →'}
          </button>
          <button type="button" id="cine-skip-btn" class="cine-btn">SKIP ⏭</button>
        </div>
      </div>
    </section>
  `;
}

export function startCinematicLoop(shotIndex, onAutoAdvance) {
  stopCinematicLoop();
  if (shotIndex === 0) playCinematicChord();
  else playPing();

  const canvas = document.getElementById('cine-canvas');
  if (canvas) {
    const ctx = canvas.getContext('2d');
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    resizeHandler = resize;
    window.addEventListener('resize', resizeHandler);

    const particles = Array.from({ length: 48 }, (_, i) => ({
      x: (i * 97) % window.innerWidth,
      y: (i * 53) % window.innerHeight,
      z: 0.3 + ((i * 19) % 100) / 100,
      vx: ((i % 5) - 2) * 0.25,
      vy: -0.25 - (i % 4) * 0.18,
      warm: i % 3 === 0,
    }));

    const startT = performance.now();
    const tick = (now) => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);

      const pulse = 0.5 + 0.5 * Math.sin((now - startT) / 700);
      const warmGrad = ctx.createRadialGradient(w * 0.16, h * 0.15, 10, w * 0.25, h * 0.35, w * 0.55);
      warmGrad.addColorStop(0, `rgba(251, 191, 36, ${0.14 + pulse * 0.05})`);
      warmGrad.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = warmGrad;
      ctx.fillRect(0, 0, w, h);

      const coolGrad = ctx.createRadialGradient(w * 0.82, h * 0.65, 10, w * 0.78, h * 0.6, w * 0.45);
      coolGrad.addColorStop(0, `rgba(56, 189, 248, ${0.14 + (1 - pulse) * 0.06})`);
      coolGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = coolGrad;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.07)';
      ctx.lineWidth = 1;
      const horizon = h * 0.68;
      for (let gx = -6; gx <= 6; gx += 1) {
        ctx.beginPath();
        ctx.moveTo(w * 0.5 + gx * 45, horizon);
        ctx.lineTo(w * 0.5 + gx * 210, h);
        ctx.stroke();
      }

      for (const p of particles) {
        p.x += p.vx * p.z;
        p.y += p.vy * p.z;
        if (p.y < -10) {
          p.y = h + 10;
          p.x = Math.random() * w;
        }
        if (p.x < -10) p.x = w + 10;
        if (p.x > w + 10) p.x = -10;
        ctx.fillStyle = p.warm
          ? `rgba(253, 230, 138, ${0.22 * p.z})`
          : `rgba(125, 211, 252, ${0.28 * p.z})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 1.4 + p.z * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
  }

  const shot = SHOTS[shotIndex];
  if (shot && onAutoAdvance) {
    shotTimer = window.setTimeout(() => {
      onAutoAdvance();
    }, shot.durationMs);
  }
}

export const CINEMATIC_SHOT_COUNT = SHOTS.length;
