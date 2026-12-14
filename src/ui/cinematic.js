/**
 * 4-Scene Telltale-style + 3D-perspective HTML5 Canvas cinematic introduction
 * starring the exact character portrait (assets/character-analyst.jpg)
 * and transitioning seamlessly into the fixed-camera workspace table (assets/desk-workspace.jpg).
 */

import { playCinematicChord, playPing } from '../game/sfx.js';

export function resolveAssetUrl(relPath) {
  return new URL(relPath, document.baseURI).href;
}

const SHOTS = [
  {
    durationMs: 4800,
    tag: 'SURAKSHA DESK · 23:40 HRS',
    speaker: 'ARJUN · NIGHT ANALYST',
    title: 'THE MAN AT THE DESK',
    caption:
      '11:40 PM. The city is asleep—but the scam networks are just getting started.',
  },
  {
    durationMs: 5200,
    tag: 'INCOMING THREAT WAVE',
    speaker: 'ARJUN · NIGHT ANALYST',
    title: 'FIVE CITIZENS ON THE LINE',
    caption:
      'Five citizens are counting on this desk tonight—a retired teacher, a student, a shopkeeper, a delivery rider, a first-time UPI user. One wrong click wipes out their savings.',
  },
  {
    durationMs: null,
    tag: 'YOUR APPROACH TONIGHT',
    speaker: 'ARJUN · NIGHT ANALYST',
    title: 'HOW WILL YOU RUN THIS SHIFT?',
    caption:
      'The phone and laptop are already lighting up. Choose how you will work tonight:',
    choices: [
      {
        stance: 'instinct',
        key: '1',
        label: '“I’ll inspect every sender and link myself first.”',
      },
      {
        stance: 'hybrid',
        key: '2',
        label: '“I’ll pair human judgment with the on-device AI scanner.”',
      },
    ],
  },
  {
    durationMs: 4200,
    tag: 'ENTERING WORKSPACE',
    speaker: 'ARJUN · SURAKSHA DESK',
    title: 'ON-DEVICE AI SHIELD ONLINE',
    captionByStance: {
      instinct:
        'Sharp eyes beat every trick. Remember—the desk AI is always ready on your mouse if you want a second opinion. Let’s take our seat.',
      hybrid:
        'Smart call. Our local AI scans every word right on this desk—nothing ever hits the cloud. Let’s take our seat and protect them.',
      default:
        'Every message is analyzed strictly on this desk—never sent to the cloud. Let’s take our seat and protect them.',
    },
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

export function renderCinematicHtml(shotIndex, chosenStance = null) {
  const shot = SHOTS[shotIndex] || SHOTS[0];
  const charUrl = resolveAssetUrl('assets/character-analyst.jpg');
  const deskUrl = resolveAssetUrl('assets/desk-workspace.jpg');
  const isLast = shotIndex === SHOTS.length - 1;

  const caption = shot.captionByStance
    ? shot.captionByStance[chosenStance] || shot.captionByStance.default
    : shot.caption;

  const progressBars = SHOTS.map(
    (_, i) =>
      `<span class="cine-seg ${i < shotIndex ? 'done' : i === shotIndex ? 'active' : ''}"></span>`,
  ).join('');

  const choicesHtml = shot.choices
    ? `
      <div class="cine-choice-grid" role="group" aria-label="Dialogue choices">
        ${shot.choices
          .map(
            (c) => `
          <button type="button" class="cine-choice-btn" data-stance="${c.stance}">
            <span class="cine-choice-key">${c.key}</span>
            <span>${c.label}</span>
          </button>
        `,
          )
          .join('')}
      </div>
    `
    : '';

  return `
    <section class="cine-stage shot-${shotIndex}" aria-label="Cinematic story introduction">
      <div class="cine-bg-desk" style="background-image:url('${deskUrl}')"></div>
      <canvas id="cine-canvas" class="cine-canvas" aria-hidden="true"></canvas>

      <div class="cine-3d-world">
        ${
          shotIndex < 3
            ? `
          <div class="cine-char-rig">
            <div class="cine-rim-glow" aria-hidden="true"></div>
            <img src="${charUrl}" alt="Arjun, the Suraksha Desk analyst in black" class="cine-char-img" />
            <div class="cine-scan-overlay" aria-hidden="true"></div>
          </div>
        `
            : `
          <div class="cine-desk-dive-full">
            <img src="${deskUrl}" alt="Suraksha Desk physical workspace" class="cine-dive-img-full" />
            <div class="cine-dive-vignette" aria-hidden="true"></div>
            <div class="cine-shield-hud" aria-hidden="true">
              <div class="cine-hud-corners">
                <span class="hc tl"></span>
                <span class="hc tr"></span>
                <span class="hc bl"></span>
                <span class="hc br"></span>
              </div>
              <div class="cine-shield-core">
                <svg class="cine-shield-svg" viewBox="0 0 220 220">
                  <defs>
                    <linearGradient id="shieldFill" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stop-color="#0ea5e9" stop-opacity="0.34" />
                      <stop offset="55%" stop-color="#0284c7" stop-opacity="0.16" />
                      <stop offset="100%" stop-color="#10b981" stop-opacity="0.32" />
                    </linearGradient>
                    <linearGradient id="shieldStroke" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stop-color="#7dd3fc" />
                      <stop offset="50%" stop-color="#38bdf8" />
                      <stop offset="100%" stop-color="#34d399" />
                    </linearGradient>
                    <clipPath id="shieldClip">
                      <path d="M110 38 L164 60 V108 C164 146 140 171 110 184 C80 171 56 146 56 108 V60 Z" />
                    </clipPath>
                  </defs>

                  <!-- Outer rotating telemetry ring -->
                  <g class="shield-ring-outer">
                    <circle cx="110" cy="110" r="98" fill="none" stroke="#38bdf8" stroke-opacity="0.4" stroke-width="1.5" stroke-dasharray="10 7 3 7" />
                    <circle cx="110" cy="12" r="2.6" fill="#7dd3fc" />
                    <circle cx="110" cy="208" r="2.6" fill="#34d399" />
                  </g>

                  <!-- Counter-rotating segmented arc ring -->
                  <g class="shield-ring-inner">
                    <circle cx="110" cy="110" r="82" fill="none" stroke="#34d399" stroke-opacity="0.52" stroke-width="2.2" stroke-dasharray="46 28 18 28" />
                    <circle cx="110" cy="110" r="73" fill="none" stroke="#fbbf24" stroke-opacity="0.28" stroke-width="1" stroke-dasharray="4 8" />
                  </g>

                  <!-- Crest shield body -->
                  <path
                    d="M110 38 L164 60 V108 C164 146 140 171 110 184 C80 171 56 146 56 108 V60 Z"
                    fill="url(#shieldFill)"
                    stroke="url(#shieldStroke)"
                    stroke-width="2.6"
                  />
                  <path
                    d="M110 49 L153 67 V107 C153 138 134 159 110 170 C86 159 67 138 67 107 V67 Z"
                    fill="none"
                    stroke="#7dd3fc"
                    stroke-opacity="0.32"
                    stroke-width="1"
                  />

                  <!-- Circuit traces & nodes inside shield -->
                  <path d="M74 96 H92 L98 88 M146 96 H128 L122 88 M110 164 V142" stroke="#7dd3fc" stroke-opacity="0.45" stroke-width="1.4" fill="none" />
                  <circle cx="74" cy="96" r="2.3" fill="#7dd3fc" opacity="0.75" />
                  <circle cx="146" cy="96" r="2.3" fill="#7dd3fc" opacity="0.75" />
                  <circle cx="110" cy="164" r="2.3" fill="#34d399" opacity="0.85" />

                  <!-- Sweeping cyan scan beam clipped inside shield -->
                  <g clip-path="url(#shieldClip)">
                    <rect class="shield-beam" x="45" y="40" width="130" height="16" fill="#38bdf8" fill-opacity="0.32" />
                  </g>

                  <!-- Verified check core -->
                  <path d="M90 112 L104 126 L133 95" fill="none" stroke="#34d399" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </div>

              <div class="cine-shield-readout">
                <span class="shield-status-title">ON-DEVICE AI SHIELD · ONLINE</span>
                <span class="shield-status-sub">LOCAL ENGINE READY · ZERO CLOUD TRAFFIC</span>
              </div>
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
          <span class="cine-speaker">${shot.speaker}</span>
          <h2 class="cine-title">${shot.title}</h2>
          <p class="cine-caption">${caption}</p>
          ${choicesHtml}
        </div>
        <div class="cine-controls">
          ${
            !shot.choices
              ? `<button type="button" id="cine-next-btn" class="cine-btn primary">
                  ${isLast ? '▶ TAKE SEAT AT DESK' : 'NEXT →'}
                </button>`
              : ''
          }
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
      warmGrad.addColorStop(0, `rgba(251, 191, 36, ${0.15 + pulse * 0.05})`);
      warmGrad.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = warmGrad;
      ctx.fillRect(0, 0, w, h);

      const coolGrad = ctx.createRadialGradient(w * 0.82, h * 0.65, 10, w * 0.78, h * 0.6, w * 0.45);
      coolGrad.addColorStop(0, `rgba(56, 189, 248, ${0.15 + (1 - pulse) * 0.06})`);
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
          ? `rgba(253, 230, 138, ${0.24 * p.z})`
          : `rgba(125, 211, 252, ${0.3 * p.z})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 1.4 + p.z * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
  }

  const shot = SHOTS[shotIndex];
  if (shot && typeof shot.durationMs === 'number' && onAutoAdvance) {
    shotTimer = window.setTimeout(() => {
      onAutoAdvance();
    }, shot.durationMs);
  }
}

export const CINEMATIC_SHOT_COUNT = SHOTS.length;
