/**
 * Happy citizen celebration illustration shown after saving a citizen on Cipher Desk.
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
