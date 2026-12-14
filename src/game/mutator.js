/**
 * Scammer AI — Adaptive Mutation Engine (intensity m in [0, 1]).
 *
 * Applies realistic adversarial text obfuscations to scam messages:
 * - urgency rewording
 * - link-shortener style (strictly .example.invalid / .example.test)
 * - Hinglish (Roman script) rewording
 * - emoji padding
 * - leetspeak
 * - letter spacing on high-signal keywords
 *
 * Higher m makes the on-device hashed-ngram Co-pilot less reliable,
 * encouraging players to rely on reasoning rather than blindly trusting Scan.
 */

export function createSeededRng(seed = 20260401) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const URGENCY_SWAPS = [
  [/\bURGENT\b/gi, ['Quick note', 'Friendly reminder', 'Priority update']],
  [/\bimmediately\b/gi, ['shortly', 'at your earliest', 'asap']],
  [/\bexpires today\b/gi, ['closes soon', 'ends this evening', 'lapses shortly']],
  [/\bwithin \d+ (hours?|mins?|minutes?)\b/gi, ['before day end', 'shortly', 'soon']],
  [/\bFINAL WARNING\b/gi, ['Last reminder', 'Status follow-up']],
  [/\bFINAL CALL\b/gi, ['Closing reminder', 'Quick follow-up']],
  [/\bALERT\b/gi, ['Update', 'Notice']],
];

const HINGLISH_SWAPS = [
  [/\bverify\b/gi, 'verify karein'],
  [/\bblocked\b/gi, 'band ho jayega'],
  [/\bsuspended\b/gi, 'ruk gaya hai'],
  [/\bshare OTP\b/gi, 'OTP batayein'],
  [/\benter your UPI PIN\b/gi, 'apna UPI PIN daalein'],
  [/\btransfer\b/gi, 'bhej dein'],
  [/\bpay\b/gi, 'jama karein'],
  [/\bclick\b/gi, 'yahan dabao'],
  [/\baccount\b/gi, 'khata'],
  [/\brefund\b/gi, 'wapas paisa'],
  [/\bparcel\b/gi, 'delivery box'],
];

const LEET_MAP = {
  a: '4',
  e: '3',
  i: '1',
  o: '0',
  s: '5',
  t: '7',
};

const SENSITIVE_WORDS_RE =
  /\b(otp|kyc|pin|upi|cvv|bank|blocked|freeze|frozen|urgent|verify|refund|collect|lottery|jackpot|loan|prize|customs|arrest|warrant|claim|cashback|deposit|transfer|password|click|link|bonus|reward|pan|aadhaar)\b/gi;

const SHORTENER_SLUGS = [
  'go.example.invalid/x7k',
  'clk.example.test/m2p',
  'tiny-go.example.invalid/r9q',
  'lnk.example.test/v4n',
];

const PADDING_EMOJIS = ['🔔', '📩', '✨', '📌', '⚡', '🛡️'];

function toLeetspeak(word) {
  return word
    .split('')
    .map((ch, idx) => {
      const low = ch.toLowerCase();
      if (idx > 0 && LEET_MAP[low]) return LEET_MAP[low];
      return ch;
    })
    .join('');
}

function toSpaced(word) {
  return word.split('').join(' ');
}

/**
 * Mutate a scam message with intensity m in [0, 1].
 * Never mutates safe_legit messages when isScam === false.
 */
export function mutateMessage(text, m = 0, { isScam = true, rng = Math.random } = {}) {
  const intensity = Math.max(0, Math.min(1, Number(m) || 0));
  if (!isScam || intensity <= 0.01) {
    return { text, intensity: 0, applied: [] };
  }

  let out = String(text);
  const applied = [];

  // 1. Link-shortener style (always stays on .example.invalid / .example.test)
  if (intensity >= 0.2 && /https?:\/\/[^\s,;]+/i.test(out) && rng() < 0.4 + 0.5 * intensity) {
    out = out.replace(/https?:\/\/[^\s,;]+/gi, () => {
      const slug = SHORTENER_SLUGS[Math.floor(rng() * SHORTENER_SLUGS.length)];
      return slug;
    });
    applied.push('link-shortener');
  }

  // 2. Urgency rewording
  if (intensity >= 0.15) {
    let urgencyChanged = false;
    for (const [pattern, options] of URGENCY_SWAPS) {
      if (pattern.test(out) && rng() < 0.35 + 0.55 * intensity) {
        out = out.replace(pattern, () => options[Math.floor(rng() * options.length)]);
        urgencyChanged = true;
      }
    }
    if (urgencyChanged) applied.push('urgency-reword');
  }

  // 3. Hinglish rewording
  if (intensity >= 0.35) {
    let hinglishChanged = false;
    for (const [pattern, repl] of HINGLISH_SWAPS) {
      if (pattern.test(out) && rng() < 0.25 + 0.55 * intensity) {
        out = out.replace(pattern, repl);
        hinglishChanged = true;
      }
    }
    if (hinglishChanged) applied.push('hinglish-reword');
  }

  // 4. Emoji padding
  if (intensity >= 0.25 && rng() < 0.4 + 0.5 * intensity) {
    const e1 = PADDING_EMOJIS[Math.floor(rng() * PADDING_EMOJIS.length)];
    const e2 = PADDING_EMOJIS[Math.floor(rng() * PADDING_EMOJIS.length)];
    out = `${e1} ${out} ${e2}`;
    applied.push('emoji-padding');
  }

  // Protect fictional URLs from leetspeak / letter-spacing mangling
  const protectedUrls = [];
  out = out.replace(/(?:https?:\/\/)?[a-z0-9.-]+\.example\.(?:invalid|test)(?:\/[^\s,;]*)?/gi, (mUrl) => {
    const token = `__URL${protectedUrls.length}__`;
    protectedUrls.push(mUrl);
    return token;
  });

  // 5. Leetspeak on scam trigger words
  if (intensity >= 0.45) {
    let leetChanged = false;
    out = out.replace(SENSITIVE_WORDS_RE, (match) => {
      if (rng() < (intensity - 0.2) * 0.95) {
        leetChanged = true;
        return toLeetspeak(match);
      }
      return match;
    });
    if (leetChanged) applied.push('leetspeak');
  }

  // 6. Letter spacing on scam trigger words (strongest disruption to hashed n-grams)
  if (intensity >= 0.65) {
    let spaceChanged = false;
    out = out.replace(SENSITIVE_WORDS_RE, (match) => {
      if (rng() < (intensity - 0.35) * 1.1) {
        spaceChanged = true;
        return toSpaced(match);
      }
      return match;
    });
    // Also space out short leetspeak/brand tokens at very high m (>= 0.85)
    if (intensity >= 0.85) {
      const words = out.split(' ');
      out = words
        .map((w) => {
          if (w.length >= 4 && w.length <= 9 && /^[a-zA-Z0-9]+$/.test(w) && rng() < 0.45) {
            spaceChanged = true;
            return toSpaced(w);
          }
          return w;
        })
        .join(' ');
    }
    if (spaceChanged) applied.push('letter-spacing');
  }

  // Restore protected fictional URLs intact
  for (let i = 0; i < protectedUrls.length; i += 1) {
    out = out.replace(`__URL${i}__`, protectedUrls[i]);
  }

  return { text: out, intensity, applied };
}

/**
 * Adapt mutation intensity m in [0, 1] from player's recent accuracy window.
 * Rises when recent accuracy > 80%, falls when < 50%.
 */
export function updateMutationIntensity(currentM, recentOutcomes, windowSize = 5) {
  if (!recentOutcomes || recentOutcomes.length < 3) {
    return currentM;
  }
  const slice = recentOutcomes.slice(-windowSize);
  const acc = slice.filter(Boolean).length / slice.length;
  if (acc > 0.8) {
    return Math.min(1.0, Math.round((currentM + 0.15) * 100) / 100);
  }
  if (acc < 0.5) {
    return Math.max(0.0, Math.round((currentM - 0.15) * 100) / 100);
  }
  return currentM;
}
