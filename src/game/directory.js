/**
 * Official Verified Institution Directory & Inline Clickable Evidence Parser.
 *
 * True Papers, Please-style cross-reference rulebook:
 * - Zero ground-truth leakage: NEVER reads `message.is_scam`.
 * - Lets players compare an incoming message's sender, URLs, and helplines
 *   directly against official fictional bank, UPI, courier, and portal records.
 * - Tokenizes clickable forensic spans directly inside message text so players
 *   investigate words, links, and numbers inside the actual message.
 */

export const OFFICIAL_DIRECTORY = [
  {
    id: 'apnabank',
    name: 'ApnaBank',
    category: 'Bank',
    aliases: ['apnabank', 'apna bank', 'apna-rekyc', 'apna'],
    smsHeaders: ['VD-APNABK-S'],
    officialEmails: ['noreply@apnabank.example.invalid'],
    officialHelplines: ['1800-000-0101'],
    policy: 'Never sends clickable KYC/unblock links or requests OTP/PIN.',
  },
  {
    id: 'navbharat',
    name: 'NavBharat Bank',
    category: 'Bank',
    aliases: ['navbharat', 'nav-secure', 'navbk'],
    smsHeaders: ['VD-NAVBK-S'],
    officialEmails: ['noreply@navbharat.example.invalid'],
    officialHelplines: ['1800-000-0102'],
    policy: 'Official alerts end in -S and advise never to disclose login OTPs.',
  },
  {
    id: 'sahyog',
    name: 'Sahyog Bank',
    category: 'Bank',
    aliases: ['sahyog', 'sahyogbank'],
    smsHeaders: ['VD-SAHYOG-S'],
    officialEmails: ['noreply@sahyogbank.example.invalid'],
    officialHelplines: ['1800-000-0103'],
    policy: 'Never asks for remote screen access, card CVV, or SMS OTP.',
  },
  {
    id: 'janatafin',
    name: 'JanataFin',
    category: 'Bank / Finance',
    aliases: ['janatafin', 'janata-sim', 'janata'],
    smsHeaders: ['VD-JANFIN-S'],
    officialEmails: ['noreply@janatafin.example.invalid'],
    officialHelplines: ['1800-000-0104'],
    policy: 'Directs users to the official JanataFin app; never sends SIM-bind links.',
  },
  {
    id: 'nagarik',
    name: 'Nagarik Bank',
    category: 'Bank',
    aliases: ['nagarik', 'nagarikbank'],
    smsHeaders: ['VD-NAGRK-S'],
    officialEmails: ['noreply@nagarikbank.example.invalid'],
    officialHelplines: ['1800-000-0105'],
    policy: 'Never uses "-help" email domains or personal mobile numbers.',
  },
  {
    id: 'surakshapay',
    name: 'SurakshaPay',
    category: 'UPI / Payments',
    aliases: ['surakshapay', 'surpay'],
    smsHeaders: ['VD-SURPAY-S'],
    officialEmails: ['noreply@surakshapay.example.invalid'],
    officialHelplines: ['1800-000-0101', '1800-000-0199'],
    policy: 'UPI PIN is never required to receive money or refunds.',
  },
  {
    id: 'kwikupi',
    name: 'KwikUPI',
    category: 'UPI / Payments',
    aliases: ['kwikupi', 'kwik-bonus', 'kwik'],
    smsHeaders: ['VD-KWKUPI-S'],
    officialEmails: ['noreply@kwikupi.example.invalid'],
    officialHelplines: ['1800-000-0106'],
    policy: 'Manage AutoPay inside the app; never tap bonus claim links.',
  },
  {
    id: 'rupeemint',
    name: 'RupeeMint',
    category: 'UPI / Payments',
    aliases: ['rupeemint', 'rpmint'],
    smsHeaders: ['VD-RPMINT-S'],
    officialEmails: ['noreply@rupeemint.example.invalid'],
    officialHelplines: ['1800-000-0199'],
    policy: 'PIN change alerts include official 1800 toll-free helpline only.',
  },
  {
    id: 'swiftpost',
    name: 'SwiftPost',
    category: 'Courier',
    aliases: ['swiftpost', 'swfpst'],
    smsHeaders: ['VD-SWFPST-S'],
    officialEmails: ['noreply@swiftpost.example.invalid'],
    officialHelplines: ['1800-000-0107'],
    policy: 'Never demands customs bonds or redelivery fees over SMS links.',
  },
  {
    id: 'dakexpress',
    name: 'DakExpress',
    category: 'Courier',
    aliases: ['dakexpress', 'dakexp'],
    smsHeaders: ['VD-DAKEXP-S'],
    officialEmails: ['noreply@dakexpress.example.invalid'],
    officialHelplines: ['1800-000-0108'],
    policy: 'Parcel updates come from VD-DAKEXP-S with zero payment URLs.',
  },
  {
    id: 'portals',
    name: 'MetroMart / BazaarDirect / ArogyaCare',
    category: 'Retail & Clinic Portals',
    aliases: ['metromart', 'bazaardirect', 'arogyacare', 'desicart', 'portal'],
    smsHeaders: ['VM-INFO-S'],
    officialEmails: [
      'noreply@metromart.example.invalid',
      'noreply@arogyacare.example.invalid',
      'updates@portal.example.invalid',
    ],
    officialHelplines: ['1800-000-0101'],
    policy: 'Order & appointment receipts come from VM-INFO-S or noreply@/updates@.',
  },
];

/**
 * Pure Papers, Please cross-check comparing an incoming message's observable
 * sender, embedded URLs, and callback numbers against a chosen Directory entry.
 * NEVER reads `message.is_scam`.
 */
export function crossCheckWithDirectory(sender, displayText, entry) {
  const s = String(sender || '').trim();
  const sLower = s.toLowerCase();
  const text = String(displayText || '');
  const textLower = text.toLowerCase();

  const senderMatchesOfficial =
    entry.smsHeaders.some((h) => h.toLowerCase() === sLower) ||
    entry.officialEmails.some((e) => e.toLowerCase() === sLower);

  const mentionsInstitution =
    senderMatchesOfficial ||
    entry.aliases.some((a) => textLower.includes(a) || sLower.includes(a));

  if (!mentionsInstitution) {
    return {
      status: 'unrelated',
      severity: 'neutral',
      headline: `Not Listed Under ${entry.name}`,
      detail: `This alert does not mention ${entry.name} or its identifiers. Pick the institution named in the message.`,
      clue: null,
    };
  }

  const urls = text.match(/(?:https?:\/\/)?[a-z0-9.-]+\.example\.(?:invalid|test)(?:\/[^\s,;]*)?/gi) || [];
  const personalPhones = text.match(/\+91-\d{5}-\d{5}/g) || [];
  const issues = [];

  if (!senderMatchesOfficial) {
    const expected = s.includes('@') ? entry.officialEmails.join(' / ') : entry.smsHeaders.join(' / ');
    issues.push(`Sender "${s}" does NOT match ${entry.name}'s official header (${expected})`);
  }
  if (urls.length > 0) {
    issues.push(`Embeds unauthorized action URL (${urls[0]}) violating ${entry.name}'s no-link policy`);
  }
  if (personalPhones.length > 0) {
    issues.push(
      `Lists personal mobile callback (${personalPhones[0]}) instead of official helpline (${entry.officialHelplines.join(' / ')})`,
    );
  }

  if (issues.length > 0) {
    return {
      status: 'mismatch',
      severity: 'danger',
      headline: `DISCREPANCY · Spoofed ${entry.name}`,
      detail: issues.join(' · '),
      clue: {
        id: `dir_mismatch:${entry.id}:${sLower}`,
        source: 'directory',
        category: 'Directory Discrepancy',
        label: `Directory Mismatch (${entry.name})`,
        detail: issues[0],
        whyItMatters: `Cross-checking ${entry.name}'s Official Directory record exposes an impersonation or policy violation.`,
        severity: 'danger',
      },
    };
  }

  return {
    status: 'verified',
    severity: 'safe',
    headline: `VERIFIED · Matches ${entry.name}`,
    detail: `Sender "${s}" matches ${entry.name}'s official directory entry with no unauthorized links or mobile callbacks.`,
    clue: {
      id: `dir_match:${entry.id}:${sLower}`,
      source: 'directory',
      category: 'Directory Verification',
      label: `Verified Official Header (${entry.name})`,
      detail: s,
      whyItMatters: `Confirmed "${s}" against ${entry.name}'s official Cipher Desk directory record.`,
      severity: 'safe',
    },
  };
}

/**
 * Splits message text into plain segments and directly clickable forensic spans
 * (URLs, phone numbers, credential prompts, payment fees, coercion phrases, safety cues).
 * Zero ground-truth leakage: strictly observable pattern matching.
 */
const INLINE_SPAN_RE =
  /((?:https?:\/\/)?[a-z0-9.-]+\.example\.(?:invalid|test)(?:\/[^\s,;)]*)?|\+91-\d{5}-\d{5}|1800-000-\d{4}|never share[^.,;\n]*|do not share[^.,;\n]*|do not disclose[^.,;\n]*|share na karein|\b(?:processing fee|gst fee|customs fee|clearance fee|security deposit|escrow|task recharge|collect request|digital arrest|arrest warrant|final warning|account\s+(?:will be\s+|is\s+)?(?:blocked|frozen|suspended)|kyc\s+(?:expired|blocked|suspended)|sim\s+(?:will be\s+)?(?:blocked|deactivated|disconnected)|within\s+\d+\s*(?:mins?|minutes?|hrs?|hours?)|upi\s*pin|otp|cvv|aadhaar|qr\s*code)\b)/gi;

export function tokenizeClickableMessage(text) {
  const str = String(text || '');
  const segments = [];
  let lastIdx = 0;

  INLINE_SPAN_RE.lastIndex = 0;
  let match = INLINE_SPAN_RE.exec(str);
  while (match !== null) {
    if (match.index > lastIdx) {
      segments.push({ type: 'text', text: str.slice(lastIdx, match.index) });
    }
    const raw = match[0];
    const lower = raw.toLowerCase();
    let kind = 'trigger';
    let source = 'links';
    if (lower.includes('.example.invalid') || lower.includes('.example.test')) {
      kind = 'url';
    } else if (/^\+91-/.test(raw)) {
      kind = 'phone_mobile';
    } else if (/^1800-/.test(raw)) {
      kind = 'phone_tollfree';
    } else if (/never share|do not share|do not disclose|share na karein/.test(lower)) {
      kind = 'safety_cue';
    } else if (/otp|pin|cvv|aadhaar|qr/.test(lower)) {
      kind = 'credential';
    } else if (/fee|deposit|escrow|recharge|collect/.test(lower)) {
      kind = 'money';
    } else {
      kind = 'urgency';
    }
    segments.push({ type: 'clue', text: raw, kind, source });
    lastIdx = match.index + raw.length;
    match = INLINE_SPAN_RE.exec(str);
  }

  if (lastIdx < str.length) {
    segments.push({ type: 'text', text: str.slice(lastIdx) });
  }
  return segments;
}
