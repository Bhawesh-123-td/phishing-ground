/**
 * Pure inline SVG illustrations & animations for Suraksha Desk:
 * - Clean classic landing desk illustration
 * - 3-scene animated backstory cutscene (Arjun working at Suraksha Desk)
 * - Live analyst-at-desk mood widget (working / scanning / happy / alert)
 * - Happy citizen celebration animation after solving a task or level
 *
 * Zero external assets or network requests.
 */

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function renderTitleDeskSvg() {
  return `
    <svg class="scene-svg title-svg" viewBox="0 0 420 210" role="img" aria-label="Analyst working at the Suraksha Desk under a warm desk lamp">
      <defs>
        <radialGradient id="lampGlow" cx="24%" cy="22%" r="65%">
          <stop offset="0%" stop-color="#fbbf24" stop-opacity="0.35" />
          <stop offset="60%" stop-color="#38bdf8" stop-opacity="0.08" />
          <stop offset="100%" stop-color="#050912" stop-opacity="0" />
        </radialGradient>
        <linearGradient id="screenGlow" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#0ea5e9" />
          <stop offset="100%" stop-color="#6366f1" />
        </linearGradient>
      </defs>
      <rect width="420" height="210" rx="16" fill="#091120" />
      <rect width="420" height="210" rx="16" fill="url(#lampGlow)" />

      <!-- Night window skyline -->
      <rect x="278" y="18" width="118" height="84" rx="8" fill="#0d1a30" stroke="#243a5e" stroke-width="2" />
      <rect x="290" y="54" width="18" height="46" fill="#152847" />
      <rect x="314" y="40" width="22" height="60" fill="#1b3358" />
      <rect x="342" y="60" width="16" height="40" fill="#152847" />
      <rect x="364" y="48" width="20" height="52" fill="#1b3358" />
      <circle cx="372" cy="34" r="6" fill="#fde68a" opacity="0.85" />
      <rect x="320" y="52" width="4" height="5" fill="#fbbf24" opacity="0.8" />
      <rect x="328" y="64" width="4" height="5" fill="#38bdf8" opacity="0.8" />
      <rect x="296" y="68" width="4" height="5" fill="#fbbf24" opacity="0.7" />

      <!-- Warm desk lamp -->
      <path d="M56 156 L56 88 L88 54" stroke="#64748b" stroke-width="4" fill="none" stroke-linecap="round" />
      <path d="M74 44 L106 58 L92 70 L66 56 Z" fill="#f59e0b" />
      <ellipse cx="90" cy="64" rx="10" ry="4" fill="#fef3c7" class="svg-pulse" />
      <rect x="42" y="152" width="28" height="6" rx="3" fill="#475569" />

      <!-- Analyst Arjun at Desk -->
      <g class="svg-float">
        <!-- Shoulders & hoodie -->
        <path d="M132 158 C136 122 156 112 182 112 C208 112 228 122 232 158 Z" fill="#1d4ed8" />
        <path d="M168 114 L182 134 L196 114" fill="#93c5fd" opacity="0.45" />
        <!-- Head -->
        <circle cx="182" cy="84" r="21" fill="#e0a97d" />
        <!-- Hair -->
        <path d="M161 81 C162 61 202 60 203 81 C196 71 168 71 161 81 Z" fill="#1e293b" />
        <!-- Headset -->
        <path d="M160 82 C160 58 204 58 204 82" stroke="#38bdf8" stroke-width="3.5" fill="none" />
        <rect x="156" y="78" width="7" height="14" rx="3" fill="#0ea5e9" />
        <rect x="201" y="78" width="7" height="14" rx="3" fill="#0ea5e9" />
        <path d="M204 89 Q198 98 188 97" stroke="#38bdf8" stroke-width="2" fill="none" />
        <!-- Eyes & friendly focus smile -->
        <circle cx="174" cy="84" r="2.2" fill="#0f172a" />
        <circle cx="190" cy="84" r="2.2" fill="#0f172a" />
        <path d="M176 93 Q182 97 188 93" stroke="#7c2d12" stroke-width="2" fill="none" stroke-linecap="round" />
      </g>

      <!-- Monitor on desk -->
      <rect x="228" y="96" width="84" height="52" rx="6" fill="#0f172a" stroke="#38bdf8" stroke-width="2" />
      <rect x="234" y="102" width="72" height="40" rx="3" fill="url(#screenGlow)" opacity="0.22" />
      <rect x="240" y="110" width="44" height="5" rx="2.5" fill="#38bdf8" class="svg-pulse" />
      <rect x="240" y="120" width="56" height="4" rx="2" fill="#34d399" opacity="0.85" />
      <rect x="240" y="129" width="34" height="4" rx="2" fill="#fb7185" opacity="0.85" />
      <rect x="263" y="148" width="14" height="10" fill="#475569" />
      <rect x="252" y="156" width="36" height="4" rx="2" fill="#64748b" />

      <!-- Desk surface & Suraksha Desk nameplate -->
      <rect x="18" y="158" width="384" height="16" rx="6" fill="#2c2420" stroke="#5c4738" stroke-width="1.5" />
      <rect x="34" y="174" width="352" height="24" rx="4" fill="#171311" />
      <!-- Nameplate -->
      <rect x="136" y="161" width="148" height="22" rx="5" fill="#0f172a" stroke="#f59e0b" stroke-width="1.5" />
      <text x="210" y="176" text-anchor="middle" fill="#fde68a" font-size="10.5" font-weight="800" letter-spacing="1.4">SURAKSHA DESK</text>

      <!-- Coffee mug -->
      <rect x="92" y="140" width="16" height="18" rx="3" fill="#e2e8f0" />
      <path d="M108 144 C114 144 114 153 108 153" stroke="#e2e8f0" stroke-width="2.5" fill="none" />
      <path d="M97 135 Q99 129 97 125 M103 135 Q105 129 103 125" stroke="#94a3b8" stroke-width="1.5" fill="none" class="svg-steam" />
    </svg>
  `;
}

export function renderIntroSceneSvg(step) {
  if (step === 0) {
    return renderTitleDeskSvg();
  }

  if (step === 1) {
    return `
      <svg class="scene-svg" viewBox="0 0 420 210" role="img" aria-label="Scam alerts flooding into the Suraksha Desk">
        <rect width="420" height="210" rx="16" fill="#0b1020" />
        <!-- Desk & worried analyst -->
        <g class="svg-float">
          <path d="M162 162 C166 128 186 118 210 118 C234 118 254 128 258 162 Z" fill="#1d4ed8" />
          <circle cx="210" cy="90" r="20" fill="#e0a97d" />
          <path d="M190 87 C191 67 229 66 230 87 C222 77 198 77 190 87 Z" fill="#1e293b" />
          <path d="M188 88 C188 64 232 64 232 88" stroke="#38bdf8" stroke-width="3.5" fill="none" />
          <circle cx="202" cy="90" r="2.3" fill="#0f172a" />
          <circle cx="218" cy="90" r="2.3" fill="#0f172a" />
          <path d="M203 100 Q210 97 217 100" stroke="#7c2d12" stroke-width="2" fill="none" stroke-linecap="round" />
        </g>

        <!-- Floating scam alerts -->
        <g class="svg-pop-1">
          <rect x="24" y="28" width="136" height="44" rx="10" fill="#2a121d" stroke="#fb7185" stroke-width="2" />
          <text x="38" y="47" fill="#fb7185" font-size="10" font-weight="800">⚠ FAKE KYC FREEZE</text>
          <text x="38" y="62" fill="#fecdd3" font-size="9">"Click now or A/c blocked!"</text>
        </g>
        <g class="svg-pop-2">
          <rect x="260" y="24" width="138" height="44" rx="10" fill="#2a121d" stroke="#fbbf24" stroke-width="2" />
          <text x="274" y="43" fill="#fbbf24" font-size="10" font-weight="800">⚠ UPI COLLECT TRAP</text>
          <text x="274" y="58" fill="#fef3c7" font-size="9">"Enter PIN to receive Rs.5,000"</text>
        </g>
        <g class="svg-pop-3">
          <rect x="266" y="88" width="132" height="42" rx="10" fill="#112922" stroke="#34d399" stroke-width="2" />
          <text x="280" y="106" fill="#34d399" font-size="10" font-weight="800">✓ REAL BANK ALERT</text>
          <text x="280" y="121" fill="#d1fae5" font-size="9">"Never share OTP with anyone"</text>
        </g>
        <rect x="18" y="160" width="384" height="16" rx="6" fill="#2c2420" stroke="#5c4738" stroke-width="1.5" />
      </svg>
    `;
  }

  // Step 2: AI Shield online + ready
  return `
    <svg class="scene-svg" viewBox="0 0 420 210" role="img" aria-label="Arjun powering up the on-device AI defense shield at Suraksha Desk">
      <rect width="420" height="210" rx="16" fill="#081322" />
      <circle cx="210" cy="94" r="64" fill="#0ea5e9" opacity="0.12" class="svg-pulse" />
      <circle cx="210" cy="94" r="46" fill="none" stroke="#38bdf8" stroke-width="2" stroke-dasharray="6 5" />
      <!-- Shield emblem -->
      <path d="M210 42 L252 60 V98 C252 126 232 144 210 154 C188 144 168 126 168 98 V60 Z" fill="#0f2540" stroke="#38bdf8" stroke-width="3" />
      <path d="M194 98 L205 110 L228 84" stroke="#34d399" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round" />
      <text x="210" y="182" text-anchor="middle" fill="#7dd3fc" font-size="12" font-weight="800" letter-spacing="1.4">ON-DEVICE AI SHIELD ONLINE</text>
    </svg>
  `;
}

export function renderDeskAnalystSvg(mood = 'working') {
  const accent =
    mood === 'happy'
      ? '#34d399'
      : mood === 'alert'
        ? '#fb7185'
        : mood === 'scanning'
          ? '#38bdf8'
          : '#60a5fa';

  const mouth =
    mood === 'happy'
      ? '<path d="M74 64 Q82 72 90 64" stroke="#7c2d12" stroke-width="2.4" fill="none" stroke-linecap="round" />'
      : mood === 'alert'
        ? '<circle cx="82" cy="66" r="3" fill="#7c2d12" />'
        : '<path d="M76 65 Q82 68 88 65" stroke="#7c2d12" stroke-width="2" fill="none" stroke-linecap="round" />';

  const statusText =
    mood === 'happy'
      ? 'SAFE!'
      : mood === 'alert'
        ? 'ALERT!'
        : mood === 'scanning'
          ? 'SCANNING'
          : 'ON DUTY';

  return `
    <svg class="desk-mini-svg" viewBox="0 0 220 112" role="img" aria-label="Arjun working at the Suraksha Desk">
      <rect width="220" height="112" rx="12" fill="#0a1324" stroke="${accent}" stroke-opacity="0.45" />
      <!-- Lamp glow -->
      <circle cx="34" cy="36" r="28" fill="#fbbf24" opacity="0.12" />
      <path d="M20 92 L20 46 L38 30" stroke="#64748b" stroke-width="3" fill="none" stroke-linecap="round" />
      <path d="M31 24 L48 33 L40 41 L26 32 Z" fill="#f59e0b" />

      <!-- Arjun -->
      <g class="${mood === 'happy' ? 'svg-bounce' : 'svg-float'}">
        <path d="M52 94 C55 72 68 68 82 68 C96 68 109 72 112 94 Z" fill="#1d4ed8" />
        <circle cx="82" cy="54" r="15" fill="#e0a97d" />
        <path d="M67 52 C68 37 96 36 97 52 C92 44 72 44 67 52 Z" fill="#1e293b" />
        <path d="M66 53 C66 36 98 36 98 53" stroke="#38bdf8" stroke-width="2.5" fill="none" />
        <circle cx="77" cy="54" r="1.8" fill="#0f172a" />
        <circle cx="87" cy="54" r="1.8" fill="#0f172a" />
        ${mouth}
      </g>

      <!-- Desk Monitor -->
      <rect x="130" y="42" width="72" height="44" rx="5" fill="#0f172a" stroke="${accent}" stroke-width="2" />
      <text x="166" y="67" text-anchor="middle" fill="${accent}" font-size="9.5" font-weight="800">${statusText}</text>
      <rect x="160" y="86" width="12" height="7" fill="#475569" />

      <!-- Desk edge -->
      <rect x="8" y="92" width="204" height="10" rx="4" fill="#2c2420" stroke="#5c4738" />
    </svg>
  `;
}

export function renderHappyCitizenSvg(personaName, quote, isLevelWin = false) {
  const safeName = escapeHtml(personaName);
  const safeQuote = escapeHtml(quote);
  return `
    <div class="happy-scene ${isLevelWin ? 'happy-scene-lg' : ''}" role="status" aria-live="polite">
      <svg class="happy-svg" viewBox="0 0 110 100" aria-hidden="true">
        <!-- Confetti / sparkles -->
        <circle cx="18" cy="22" r="4" fill="#fbbf24" class="confetti-1" />
        <circle cx="92" cy="18" r="4" fill="#34d399" class="confetti-2" />
        <circle cx="88" cy="48" r="3" fill="#38bdf8" class="confetti-3" />
        <circle cx="20" cy="50" r="3" fill="#a78bfa" class="confetti-2" />
        <path d="M55 8 L57 14 L63 14 L58 18 L60 24 L55 20 L50 24 L52 18 L47 14 L53 14 Z" fill="#fbbf24" class="confetti-1" />

        <!-- Bouncing happy citizen -->
        <g class="svg-bounce">
          <!-- Torso -->
          <path d="M30 92 C33 68 44 64 55 64 C66 64 77 68 80 92 Z" fill="#10b981" />
          <!-- Raised cheering arms -->
          <path d="M34 74 Q20 56 26 42" stroke="#10b981" stroke-width="7" fill="none" stroke-linecap="round" />
          <path d="M76 74 Q90 56 84 42" stroke="#10b981" stroke-width="7" fill="none" stroke-linecap="round" />
          <circle cx="26" cy="40" r="4.5" fill="#e0a97d" />
          <circle cx="84" cy="40" r="4.5" fill="#e0a97d" />
          <!-- Head -->
          <circle cx="55" cy="46" r="16" fill="#e0a97d" />
          <path d="M39 44 C40 28 70 27 71 44 C64 36 46 36 39 44 Z" fill="#1e293b" />
          <!-- Happy curved eyes ^ ^ -->
          <path d="M46 45 Q49 41 52 45" stroke="#0f172a" stroke-width="2.2" fill="none" stroke-linecap="round" />
          <path d="M58 45 Q61 41 64 45" stroke="#0f172a" stroke-width="2.2" fill="none" stroke-linecap="round" />
          <!-- Big joyful smile -->
          <path d="M47 52 Q55 61 63 52 Z" fill="#ffffff" stroke="#7c2d12" stroke-width="1.5" />
        </g>
      </svg>
      <div class="happy-copy">
        <span class="happy-badge">✨ ${safeName} is Safe & Happy!</span>
        <p class="happy-quote">"${safeQuote}"</p>
      </div>
    </div>
  `;
}
