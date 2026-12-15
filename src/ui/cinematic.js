/**
 * Modular 5-Scene Story Cinematic Engine for Phishing Ground.
 *
 * Sequence:
 *   Scene 1: Pitch-black entry ("CLICK TO START") rendered via renderBlackScreenHtml()
 *   Scene 2: desk_intro   — Warm desk reveal + Cris portrait + progressive beats
 *   Scene 3: the_threat   — City scam wave visual storytelling + synchronized tension cues
 *   Scene 4: ai_system    — On-device AI Co-Pilot boot sequence + stance choice
 *   Scene 5: desk_transition — Desk spotlight + "PHISHING GROUND" title reveal -> game entry
 *
 * Zero external URLs: assets are resolved via document.baseURI so GitHub Pages subpaths work.
 */

import {
  playAiPowerUp,
  playKeyTap,
  playPing,
  playThreatPulse,
  playTitleReveal,
} from '../game/sfx.js';

const INTRO_SEEN_KEY = 'pg_intro_seen_v1';

export function resolveAssetUrl(relPath) {
  return new URL(relPath, document.baseURI).href;
}

export function hasSeenIntro() {
  try {
    return window.localStorage.getItem(INTRO_SEEN_KEY) === '1';
  } catch (err) {
    console.warn('Could not read intro seen flag:', err);
    return false;
  }
}

export function markIntroSeen() {
  try {
    window.localStorage.setItem(INTRO_SEEN_KEY, '1');
  } catch (err) {
    console.warn('Could not persist intro seen flag:', err);
  }
}

export function renderBlackScreenHtml(seenBefore = false, muted = false) {
  return `
    <div class="black-screen" id="black-entry" role="region" aria-label="Phishing Ground title screen">
      <div class="black-ambient-ring" aria-hidden="true"></div>
      <button
        type="button"
        id="black-mute-btn"
        class="black-mute-btn"
        aria-label="${muted ? 'Unmute audio' : 'Mute audio'}"
        title="${muted ? 'Unmute audio (M)' : 'Mute audio (M)'}"
      >
        ${muted ? '🔇 Muted' : '🔊 Sound On'}
      </button>
      <div class="black-center-wrap">
        <button type="button" id="black-start-btn" class="black-cta">CLICK TO START</button>
        <p class="black-sub">Phishing Ground · Cipher Desk</p>
        <p class="black-hint">${seenBefore ? 'Click anywhere or press Enter · Skip available in intro' : 'Click anywhere or press Enter to begin shift'}</p>
      </div>
    </div>
  `;
}

export const CINEMATIC_SCENES = [
  {
    id: 'desk_intro',
    durationMs: 6800,
    canvasMode: 'lamp_dust',
    tag: 'SCENE 02 · CIPHER DESK · 23:40 HRS',
    speaker: 'CRIS · NIGHT ANALYST',
    title: 'THE NIGHT SHIFT',
    beats: [
      '11:40 PM. The desk lamp clicks on—another quiet shift at Cipher Desk begins.',
      "I'm Cris. Tonight five ordinary citizens are relying on this workstation before dawn.",
    ],
  },
  {
    id: 'the_threat',
    durationMs: 7400,
    canvasMode: 'threat_net',
    tag: 'SCENE 03 · INCOMING THREAT WAVE',
    speaker: 'CRIS · NIGHT ANALYST',
    title: 'WAVE INCOMING',
    beats: [
      'Coordinated scam rings are flooding phones across the city with urgent traps.',
      'Fake KYC freezes, UPI PIN links, predatory loan apps—one wrong tap wipes a lifetime of savings.',
    ],
    threats: [
      {
        citizen: 'Elena Rao · Retired Teacher',
        alert: 'Fake KYC Freeze · "Account blocks in 2 hrs"',
        delayMs: 350,
      },
      {
        citizen: 'Zayn Kapoor · College Student',
        alert: 'UPI Collect Trap · "Enter PIN for Rs.4,999 refund"',
        delayMs: 1350,
      },
      {
        citizen: 'Vikram Shah · Shopkeeper',
        alert: 'Loan APK Fee · "Pay Rs.1,499 processing fee"',
        delayMs: 2350,
      },
      {
        citizen: 'Rohan Das · Delivery Rider',
        alert: 'Customs Threat · "Illegal parcel seized"',
        delayMs: 3350,
      },
    ],
  },
  {
    id: 'ai_system',
    durationMs: null,
    canvasMode: 'ai_scan',
    tag: 'SCENE 04 · LOCAL AI SYSTEM',
    speaker: 'CRIS · CIPHER DESK',
    title: 'ON-DEVICE CO-PILOT',
    beats: [
      'Powering up the local AI analyzer—messages are scanned strictly on this device, never sent to the cloud.',
      'It flags risky phrasing to assist your eyes, but sneaky obfuscations can still fool it. Your verdict decides.',
    ],
    bootLines: [
      { code: '[OK]', text: 'ONNX Runtime · On-Device CPU Engine', cls: 'ok', delayMs: 220 },
      { code: '[OK]', text: '8,192-dim FNV-1a Feature Hasher', cls: 'ok', delayMs: 700 },
      { code: '[OK]', text: 'Single-Batch Word-Occlusion Explainer', cls: 'ok', delayMs: 1180 },
      { code: '[!!]', text: 'HUMAN REQUIRED · Obfuscated scams can fool AI', cls: 'warn', delayMs: 1680 },
    ],
    choices: [
      {
        stance: 'instinct',
        key: '1',
        label: '“Trust my eyes first—keep AI as backup.”',
      },
      {
        stance: 'hybrid',
        key: '2',
        label: '“Pair human judgment with on-device AI scans.”',
      },
    ],
  },
  {
    id: 'desk_transition',
    durationMs: 4800,
    canvasMode: 'desk_focus',
    tag: 'SCENE 05 · ENTERING WORKSPACE',
    speaker: 'CIPHER DESK · READY',
    title: 'PHISHING GROUND',
    beatsByStance: {
      instinct: [
        'Sharp eyes win every case. Opening Cipher Desk HQ—pick Continue or Campaign Map to begin.',
      ],
      hybrid: [
        'Smart call. Opening Cipher Desk HQ—pair human judgment with on-device AI across all worlds.',
      ],
      default: [
        'Every alert runs safely on your workstation. Opening Cipher Desk HQ to begin the night shift.',
      ],
    },
  },
];

export const CINEMATIC_SHOT_COUNT = CINEMATIC_SCENES.length;

let activeCleanup = null;

export function stopCinematicLoop() {
  if (typeof activeCleanup === 'function') {
    const fn = activeCleanup;
    activeCleanup = null;
    fn();
  }
}

function buildShieldSvg() {
  return `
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
          <g class="shield-ring-outer">
            <circle cx="110" cy="110" r="98" fill="none" stroke="#38bdf8" stroke-opacity="0.4" stroke-width="1.5" stroke-dasharray="10 7 3 7" />
            <circle cx="110" cy="12" r="2.6" fill="#7dd3fc" />
            <circle cx="110" cy="208" r="2.6" fill="#34d399" />
          </g>
          <g class="shield-ring-inner">
            <circle cx="110" cy="110" r="82" fill="none" stroke="#34d399" stroke-opacity="0.52" stroke-width="2.2" stroke-dasharray="46 28 18 28" />
            <circle cx="110" cy="110" r="73" fill="none" stroke="#fbbf24" stroke-opacity="0.28" stroke-width="1" stroke-dasharray="4 8" />
          </g>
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
          <path d="M74 96 H92 L98 88 M146 96 H128 L122 88 M110 164 V142" stroke="#7dd3fc" stroke-opacity="0.45" stroke-width="1.4" fill="none" />
          <circle cx="74" cy="96" r="2.3" fill="#7dd3fc" opacity="0.75" />
          <circle cx="146" cy="96" r="2.3" fill="#7dd3fc" opacity="0.75" />
          <circle cx="110" cy="164" r="2.3" fill="#34d399" opacity="0.85" />
          <g clip-path="url(#shieldClip)">
            <rect class="shield-beam" x="45" y="40" width="130" height="16" fill="#38bdf8" fill-opacity="0.32" />
          </g>
          <path d="M90 112 L104 126 L133 95" fill="none" stroke="#34d399" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </div>
      <div class="cine-shield-readout">
        <span class="shield-status-title">ON-DEVICE AI SHIELD · ONLINE</span>
        <span class="shield-status-sub">LOCAL ENGINE READY · ZERO CLOUD CALLS</span>
      </div>
    </div>
  `;
}

function buildSceneInnerHtml(scene) {
  const charUrl = resolveAssetUrl('assets/character-analyst.jpg');

  if (scene.id === 'desk_intro') {
    return `
      <div class="cine-lamp-beam" aria-hidden="true"></div>
      <div class="cine-intro-grid">
        <div class="cine-desk-callout" aria-hidden="true">
          <span class="callout-dot"></span>
          <span class="callout-tag">WORKSTATION · ACTIVE</span>
        </div>
        <div class="cine-analyst-frame intro-pose">
          <div class="cine-rim-glow" aria-hidden="true"></div>
          <img src="${charUrl}" alt="Cris, cybersecurity analyst at Cipher Desk" class="cine-analyst-img" />
          <div class="cine-scan-overlay" aria-hidden="true"></div>
        </div>
      </div>
    `;
  }

  if (scene.id === 'the_threat') {
    const cards = scene.threats
      .map(
        (t, idx) => `
          <div class="cine-victim-card" data-threat-idx="${idx}">
            <div class="victim-head">
              <span class="victim-dot" aria-hidden="true"></span>
              <span class="victim-name">${t.citizen}</span>
            </div>
            <div class="victim-msg">${t.alert}</div>
          </div>
        `,
      )
      .join('');

    return `
      <div class="cine-threat-vignette" aria-hidden="true"></div>
      <div class="cine-threat-layout">
        <div class="cine-analyst-frame threat-pose">
          <div class="cine-rim-glow threat" aria-hidden="true"></div>
          <img src="${charUrl}" alt="Cris monitoring incoming scam threats" class="cine-analyst-img" />
        </div>
        <div class="cine-victim-stack" aria-label="Incoming citizen threat alerts">
          ${cards}
        </div>
      </div>
    `;
  }

  if (scene.id === 'ai_system') {
    const linesHtml = scene.bootLines
      .map(
        (line, idx) => `
          <div class="boot-line ${line.cls}" data-boot-idx="${idx}">
            <span class="boot-code">${line.code}</span>
            <span class="boot-text">${line.text}</span>
          </div>
        `,
      )
      .join('');

    return `
      <div class="cine-ai-stage">
        ${buildShieldSvg()}
        <div class="cine-boot-panel" aria-label="On-device AI startup diagnostics">
          <div class="boot-panel-head">
            <span>LOCAL CO-PILOT INITIALIZATION</span>
            <span class="boot-pill">ZERO CLOUD TRAFFIC</span>
          </div>
          <div class="cine-boot-console">
            ${linesHtml}
          </div>
          <div class="cine-scan-preview">
            <span class="scan-prev-label">OCCLUSION PREVIEW:</span>
            <span class="tok-scam">URGENT</span> KYC blocks today at
            <span class="tok-scam">verify-kyc.example.invalid</span>
          </div>
        </div>
      </div>
    `;
  }

  // Scene 5: desk_transition
  return `
    <div class="cine-desk-spotlight" aria-hidden="true"></div>
    <div class="cine-title-reveal">
      <div class="cine-title-sweep" aria-hidden="true"></div>
      <span class="cine-title-kicker">INVESTIGATION TERMINAL READY</span>
      <h1 class="cine-main-logo">PHISHING GROUND</h1>
      <p class="cine-main-sub">CIPHER DESK · ON-DEVICE CYBERSECURITY INVESTIGATION</p>
    </div>
  `;
}

export function mountCinematicStage(
  container,
  {
    onComplete,
    onStanceChosen,
    onMuteToggle,
    getMuted,
    initialStance = null,
    reducedMotion: reducedMotionOpt = false,
  } = {},
) {
  stopCinematicLoop();
  markIntroSeen(); // Allow fast-skipping cleanly if user replays or returns later

  const deskUrl = resolveAssetUrl('assets/desk-workspace.jpg');
  const seenBefore = hasSeenIntro();
  let chosenStance = initialStance;
  let currentIndex = 0;
  let finishing = false;
  let destroyed = false;

  let rafId = null;
  let autoTimer = null;
  let sceneTimers = [];
  let keyHandler = null;
  let resizeHandler = null;
  let moveHandler = null;

  const progressBars = CINEMATIC_SCENES.map(
    (_, i) => `<span class="cine-seg" data-seg="${i}"></span>`,
  ).join('');

  const mutedNow = typeof getMuted === 'function' ? Boolean(getMuted()) : false;

  container.innerHTML = `
    <section class="cine-stage scene-desk_intro" id="cine-stage" aria-label="Opening cinematic">
      <div class="cine-parallax-bg" id="cine-parallax-bg" style="background-image:url('${deskUrl}')" aria-hidden="true"></div>
      <canvas id="cine-canvas" class="cine-canvas" aria-hidden="true"></canvas>

      <div class="cine-scene-layer" id="cine-scene-layer"></div>
      <div class="cine-curtain" id="cine-curtain" aria-hidden="true"></div>

      <div class="cine-letterbox top">
        <div class="cine-top-left">
          <span class="cine-tag" id="cine-tag"></span>
        </div>
        <div class="cine-top-right">
          <div class="cine-progress" id="cine-progress">${progressBars}</div>
          <button
            type="button"
            id="cine-mute-btn"
            class="cine-btn cine-mute-btn"
            aria-label="${mutedNow ? 'Unmute audio' : 'Mute audio'}"
            title="Toggle sound (M)"
          >
            ${mutedNow ? '🔇' : '🔊'}
          </button>
        </div>
      </div>

      <div class="cine-letterbox bottom">
        <div class="cine-sub-wrap">
          <span class="cine-speaker" id="cine-speaker"></span>
          <h2 class="cine-title" id="cine-title"></h2>
          <p class="cine-caption" id="cine-caption-text" aria-live="polite"></p>
          <div id="cine-choices-host"></div>
        </div>
        <div class="cine-controls">
          <button type="button" id="cine-next-btn" class="cine-btn primary">NEXT →</button>
          <button type="button" id="cine-skip-btn" class="cine-btn">
            ${seenBefore ? 'SKIP INTRO ⏭' : 'SKIP ⏭'}
          </button>
        </div>
      </div>
    </section>
  `;

  const stageEl = document.getElementById('cine-stage');
  const bgEl = document.getElementById('cine-parallax-bg');
  const sceneLayerEl = document.getElementById('cine-scene-layer');
  const curtainEl = document.getElementById('cine-curtain');
  const tagEl = document.getElementById('cine-tag');
  const speakerEl = document.getElementById('cine-speaker');
  const titleEl = document.getElementById('cine-title');
  const captionEl = document.getElementById('cine-caption-text');
  const choicesHostEl = document.getElementById('cine-choices-host');
  const nextBtnEl = document.getElementById('cine-next-btn');
  const skipBtnEl = document.getElementById('cine-skip-btn');
  const muteBtnEl = document.getElementById('cine-mute-btn');
  const canvas = document.getElementById('cine-canvas');

  let canvasMode = 'lamp_dust';
  let captionFullyShown = false;
  let captionTimer = null;
  let captionWords = [];
  let captionWordPos = 0;

  // Respect both in-game Reduced Motion setting and OS media preference
  const osReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const reducedMotion = Boolean(reducedMotionOpt || osReducedMotion);
  let targetPx = 0;
  let targetPy = 0;
  let curPx = 0;
  let curPy = 0;

  if (!reducedMotion) {
    moveHandler = (e) => {
      const nx = e.clientX / Math.max(1, window.innerWidth) - 0.5;
      const ny = e.clientY / Math.max(1, window.innerHeight) - 0.5;
      targetPx = nx * 16;
      targetPy = ny * 10;
    };
    window.addEventListener('mousemove', moveHandler, { passive: true });
  }

  function clearSceneTimers() {
    if (autoTimer !== null) {
      window.clearTimeout(autoTimer);
      autoTimer = null;
    }
    if (captionTimer !== null) {
      window.clearInterval(captionTimer);
      captionTimer = null;
    }
    for (const id of sceneTimers) {
      window.clearTimeout(id);
    }
    sceneTimers = [];
  }

  function refreshMuteButton() {
    if (!muteBtnEl) return;
    const isM = typeof getMuted === 'function' ? Boolean(getMuted()) : false;
    muteBtnEl.textContent = isM ? '🔇' : '🔊';
    muteBtnEl.setAttribute('aria-label', isM ? 'Unmute audio' : 'Mute audio');
  }

  function revealFullCaption(text) {
    if (captionTimer !== null) {
      window.clearInterval(captionTimer);
      captionTimer = null;
    }
    captionEl.textContent = text;
    captionFullyShown = true;
  }

  function startProgressiveCaption(beats) {
    let beatIdx = 0;

    const playBeat = (idx) => {
      const fullText = beats[idx] || '';
      if (reducedMotion) {
        captionEl.textContent = fullText;
        captionFullyShown = idx >= beats.length - 1;
        if (idx + 1 < beats.length) {
          const id = window.setTimeout(() => playBeat(idx + 1), 3000);
          sceneTimers.push(id);
        }
        return;
      }

      captionWords = fullText.split(' ');
      captionWordPos = 0;
      captionEl.textContent = '';
      captionFullyShown = false;

      if (captionTimer !== null) window.clearInterval(captionTimer);
      captionTimer = window.setInterval(() => {
        if (destroyed) return;
        captionWordPos += 1;
        captionEl.textContent = captionWords.slice(0, captionWordPos).join(' ');
        if (captionWordPos >= captionWords.length) {
          window.clearInterval(captionTimer);
          captionTimer = null;
          if (idx + 1 < beats.length) {
            const nextBeatTimer = window.setTimeout(() => {
              if (!destroyed && currentIndex === idxForBeatScene) {
                playBeat(idx + 1);
              }
            }, 1300);
            sceneTimers.push(nextBeatTimer);
          } else {
            captionFullyShown = true;
          }
        }
      }, 48);
    };

    const idxForBeatScene = currentIndex;
    playBeat(beatIdx);
  }

  function finishCinematic() {
    if (finishing || destroyed) return;
    finishing = true;
    clearSceneTimers();
    markIntroSeen();
    if (curtainEl) {
      curtainEl.classList.add('active');
    }
    window.setTimeout(() => {
      stopCinematicLoop();
      if (typeof onComplete === 'function') onComplete();
    }, reducedMotion ? 10 : 340);
  }

  function renderScene(index, useCurtain = false) {
    if (destroyed || finishing) return;
    const apply = () => {
      if (destroyed || finishing) return;
      clearSceneTimers();
      currentIndex = index;
      const scene = CINEMATIC_SCENES[index];
      canvasMode = scene.canvasMode;

      stageEl.className = `cine-stage scene-${scene.id}`;
      tagEl.textContent = scene.tag;
      speakerEl.textContent = scene.speaker;
      titleEl.textContent = scene.title;

      // Update top segmented progress bars
      document.querySelectorAll('#cine-progress .cine-seg').forEach((seg, sIdx) => {
        seg.className = `cine-seg ${sIdx < index ? 'done' : sIdx === index ? 'active' : ''}`;
      });

      // Inject scene visuals
      sceneLayerEl.innerHTML = buildSceneInnerHtml(scene);

      // Update caption beats
      const beats = scene.beatsByStance
        ? scene.beatsByStance[chosenStance] || scene.beatsByStance.default
        : scene.beats;
      startProgressiveCaption(beats);

      // Render interactive choices if Scene 4
      if (scene.choices) {
        choicesHostEl.innerHTML = `
          <div class="cine-choice-grid" role="group" aria-label="Analyst approach choice">
            ${scene.choices
              .map(
                (c) => `
              <button
                type="button"
                class="cine-choice-btn ${chosenStance === c.stance ? 'selected' : ''}"
                data-stance="${c.stance}"
              >
                <span class="cine-choice-key">${c.key}</span>
                <span>${c.label}</span>
              </button>
            `,
              )
              .join('')}
          </div>
        `;
        choicesHostEl.querySelectorAll('[data-stance]').forEach((btn) => {
          btn.addEventListener('click', () => {
            chosenStance = btn.getAttribute('data-stance');
            playKeyTap();
            if (typeof onStanceChosen === 'function') onStanceChosen(chosenStance);
            renderScene(index + 1, true);
          });
        });
        nextBtnEl.textContent = 'CONTINUE →';
      } else {
        choicesHostEl.innerHTML = '';
        nextBtnEl.textContent =
          index === CINEMATIC_SCENES.length - 1 ? '▶ OPEN MAIN MENU' : 'NEXT →';
      }

      // Scene-synchronized audio & progressive element reveals
      if (scene.id === 'desk_intro') {
        playPing();
      } else if (scene.id === 'the_threat') {
        const cardEls = sceneLayerEl.querySelectorAll('.cine-victim-card');
        scene.threats.forEach((t, idx) => {
          const tid = window.setTimeout(() => {
            if (destroyed) return;
            cardEls[idx]?.classList.add('revealed');
            playThreatPulse();
          }, reducedMotion ? 0 : t.delayMs);
          sceneTimers.push(tid);
        });
      } else if (scene.id === 'ai_system') {
        playAiPowerUp();
        const lineEls = sceneLayerEl.querySelectorAll('.boot-line');
        scene.bootLines.forEach((line, idx) => {
          const tid = window.setTimeout(() => {
            if (destroyed) return;
            lineEls[idx]?.classList.add('revealed');
            playKeyTap();
          }, reducedMotion ? 0 : line.delayMs);
          sceneTimers.push(tid);
        });
      } else if (scene.id === 'desk_transition') {
        playTitleReveal();
      }

      if (typeof scene.durationMs === 'number') {
        autoTimer = window.setTimeout(() => {
          advanceOrFinish();
        }, scene.durationMs);
      }

      if (curtainEl) {
        curtainEl.classList.remove('active');
      }
    };

    if (useCurtain && curtainEl && !reducedMotion) {
      curtainEl.classList.add('active');
      window.setTimeout(apply, 220);
    } else {
      apply();
    }
  }

  function advanceOrFinish() {
    if (finishing || destroyed) return;
    if (currentIndex + 1 < CINEMATIC_SCENES.length) {
      renderScene(currentIndex + 1, true);
    } else {
      finishCinematic();
    }
  }

  function handleNextClick() {
    const scene = CINEMATIC_SCENES[currentIndex];
    if (!captionFullyShown) {
      const beats = scene.beatsByStance
        ? scene.beatsByStance[chosenStance] || scene.beatsByStance.default
        : scene.beats;
      revealFullCaption(beats[beats.length - 1]);
      return;
    }
    advanceOrFinish();
  }

  nextBtnEl?.addEventListener('click', handleNextClick);
  skipBtnEl?.addEventListener('click', finishCinematic);
  muteBtnEl?.addEventListener('click', () => {
    if (typeof onMuteToggle === 'function') {
      onMuteToggle();
      refreshMuteButton();
    }
  });

  keyHandler = (e) => {
    if (destroyed || finishing) return;
    if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    const k = e.key.toLowerCase();
    if (k === 'm') {
      e.preventDefault();
      if (typeof onMuteToggle === 'function') {
        onMuteToggle();
        refreshMuteButton();
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      finishCinematic();
      return;
    }
    const scene = CINEMATIC_SCENES[currentIndex];
    if (scene?.choices) {
      if (k === '1') {
        e.preventDefault();
        chosenStance = 'instinct';
        playKeyTap();
        if (typeof onStanceChosen === 'function') onStanceChosen(chosenStance);
        renderScene(currentIndex + 1, true);
        return;
      }
      if (k === '2') {
        e.preventDefault();
        chosenStance = 'hybrid';
        playKeyTap();
        if (typeof onStanceChosen === 'function') onStanceChosen(chosenStance);
        renderScene(currentIndex + 1, true);
        return;
      }
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleNextClick();
    }
  };
  window.addEventListener('keydown', keyHandler);

  // Persistent Canvas 2D Atmospheric Particle & Lighting Loop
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

    const dustMotes = Array.from({ length: 46 }, (_, i) => ({
      x: (i * 97) % window.innerWidth,
      y: (i * 53) % window.innerHeight,
      z: 0.35 + ((i * 23) % 100) / 100,
      vx: ((i % 5) - 2) * 0.22,
      vy: -0.22 - (i % 4) * 0.14,
      warm: i % 3 !== 0,
    }));

    const startT = performance.now();
    const tick = (now) => {
      if (destroyed) return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const elapsed = (now - startT) / 1000;
      ctx.clearRect(0, 0, w, h);

      // Subtle mouse parallax damping on backdrop
      if (!reducedMotion && bgEl) {
        curPx += (targetPx - curPx) * 0.08;
        curPy += (targetPy - curPy) * 0.08;
        bgEl.style.transform = `translate3d(${curPx.toFixed(2)}px, ${curPy.toFixed(2)}px, 0)`;
      }

      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 1.4);

      if (canvasMode === 'lamp_dust' || canvasMode === 'desk_focus') {
        const warm = ctx.createRadialGradient(w * 0.16, h * 0.18, 12, w * 0.22, h * 0.28, w * 0.58);
        warm.addColorStop(0, `rgba(251, 191, 36, ${canvasMode === 'desk_focus' ? 0.22 : 0.16 + pulse * 0.05})`);
        warm.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = warm;
        ctx.fillRect(0, 0, w, h);
      }

      if (canvasMode === 'threat_net') {
        const threatGlow = ctx.createRadialGradient(w * 0.72, h * 0.48, 10, w * 0.68, h * 0.5, w * 0.52);
        threatGlow.addColorStop(0, `rgba(244, 63, 94, ${0.14 + pulse * 0.08})`);
        threatGlow.addColorStop(1, 'rgba(244, 63, 94, 0)');
        ctx.fillStyle = threatGlow;
        ctx.fillRect(0, 0, w, h);

        // Animated threat intercept arcs
        ctx.lineWidth = 1.4;
        for (let a = 0; a < 4; a += 1) {
          const prog = (elapsed * 0.42 + a * 0.27) % 1;
          const sx = w * (0.12 + a * 0.18);
          const sy = h * 0.78;
          const ex = w * (0.48 + a * 0.11);
          const ey = h * (0.24 + (a % 2) * 0.14);
          const cx = (sx + ex) * 0.5;
          const cy = Math.min(sy, ey) - 110;
          ctx.strokeStyle = `rgba(251, 113, 133, ${0.18 + 0.22 * Math.sin(prog * Math.PI)})`;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.quadraticCurveTo(cx, cy, ex, ey);
          ctx.stroke();

          // Travelling intercept dot
          const inv = 1 - prog;
          const px = inv * inv * sx + 2 * inv * prog * cx + prog * prog * ex;
          const py = inv * inv * sy + 2 * inv * prog * cy + prog * prog * ey;
          ctx.fillStyle = '#fb7185';
          ctx.beginPath();
          ctx.arc(px, py, 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (canvasMode === 'ai_scan') {
        // Cool cyan horizon grid
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.09)';
        ctx.lineWidth = 1;
        const horizon = h * 0.66;
        for (let gx = -6; gx <= 6; gx += 1) {
          ctx.beginPath();
          ctx.moveTo(w * 0.5 + gx * 44, horizon);
          ctx.lineTo(w * 0.5 + gx * 215, h);
          ctx.stroke();
        }
        const cool = ctx.createRadialGradient(w * 0.35, h * 0.45, 16, w * 0.35, h * 0.45, w * 0.45);
        cool.addColorStop(0, `rgba(56, 189, 248, ${0.14 + pulse * 0.06})`);
        cool.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = cool;
        ctx.fillRect(0, 0, w, h);
      }

      // Dust / atmospheric particles
      for (const p of dustMotes) {
        if (!reducedMotion) {
          p.x += p.vx * p.z;
          p.y += p.vy * p.z;
          if (p.y < -10) {
            p.y = h + 10;
            p.x = (p.x + w * 0.37) % w;
          }
          if (p.x < -10) p.x = w + 10;
          if (p.x > w + 10) p.x = -10;
        }
        if (canvasMode === 'threat_net') {
          ctx.fillStyle = p.warm
            ? `rgba(251, 113, 133, ${0.24 * p.z})`
            : `rgba(251, 191, 36, ${0.22 * p.z})`;
        } else if (canvasMode === 'ai_scan') {
          ctx.fillStyle = p.warm
            ? `rgba(52, 211, 153, ${0.24 * p.z})`
            : `rgba(125, 211, 252, ${0.32 * p.z})`;
        } else {
          ctx.fillStyle = p.warm
            ? `rgba(253, 230, 138, ${0.26 * p.z})`
            : `rgba(148, 163, 184, ${0.2 * p.z})`;
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, 1.3 + p.z * 2.1, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
  }

  activeCleanup = () => {
    destroyed = true;
    clearSceneTimers();
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (keyHandler !== null) {
      window.removeEventListener('keydown', keyHandler);
      keyHandler = null;
    }
    if (resizeHandler !== null) {
      window.removeEventListener('resize', resizeHandler);
      resizeHandler = null;
    }
    if (moveHandler !== null) {
      window.removeEventListener('mousemove', moveHandler);
      moveHandler = null;
    }
  };

  renderScene(0, false);
}
