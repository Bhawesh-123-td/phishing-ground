/**
 * Active Forensic Evidence Extraction Engine (100% Observable, Zero Ground-Truth Leakage).
 * Turns raw message metadata + body text into inspectable clues strictly from observable
 * headers, domains, URLs, callback numbers, and phrasing — NEVER reading `message.is_scam`.
 */

const SUSPICIOUS_EMAIL_RE =
  /-help\.|@notice\.|support|verify|kyc|tax|prize|parcel|helpdesk|claim|refund|bonus/i;

const SUSPICIOUS_URL_RE =
  /tiny-go|clk\.|rekyc|ckyc|kyc|claim|pin|fee|loan|win|pay|auth|fix|\/go\b|refund|verify|bonus|sim|bind|settle|dormant|task|earn|vip|apk|customs|challan|clip-check|drop/i;

const SAFETY_DISCLAIMER_RE =
  /never share|do not share|do not disclose|never ask for|share na karein|bilkul share na/i;

const CREDENTIAL_DEMAND_RE =
  /\b(share|send|enter|submit|reply|tell|bhej|batao|confirm|verify|scan|upload|update|re-?kyc|link)\b[^.]{0,42}\b(otp|pin|mpin|cvv|kyc|aadhaar|pan|qr|code|password)\b|\b(otp|pin|mpin|cvv|kyc|aadhaar|pan|qr)\b[^.]{0,34}\b(share|send|enter|submit|immediately|turant|bhej|required|needed|to receive|to claim|now|within)\b/i;

const FEE_COLLECT_RE =
  /\b(processing fee|gst fee|customs fee|clearance fee|registration fee|verification fee|security deposit|escrow|bond|upfront|task recharge|collect request|approve collect|pay\s+(?:rs\.?|₹)|transfer\s+(?:rs\.?|₹)|send\s+(?:me\s+)?(?:rs\.?|₹)|deposit\s+(?:rs\.?|₹)|fee\s+of\s+(?:rs\.?|₹)|rs\.?\s*[\d,]+\s+(?:fee|deposit|bond|charge|processing|gst|recharge|customs|fine|penalty)|bhej\s*do|bhejo|transfer\s+kar|pay\s+now|pay\s+immediately)\b/i;

const COERCION_URGENCY_RE =
  /\b(account\s+(?:will be\s+|is\s+)?(?:blocked|frozen|suspended|deactivated|closed)|kyc\s+(?:expired|blocked|suspended|pending)|sim\s+(?:will be\s+|gets?\s+)?(?:blocked|deactivated|disconnected|cut)|digital arrest|arrest warrant|warrant|parcel\s+(?:seized|held|detained|blocked)|electricity\s+(?:will be\s+)?(?:cut|disconnected)|within\s+\d+\s*(?:mins?|minutes?|hrs?|hours?)|band ho|ruk jayega|final warning|last chance|urgent action|immediate suspension|seized by customs|legal action|police case)\b/i;

export function extractMessageClues(message, displayText) {
  if (!message) return [];
  const text = String(displayText || message.text || '');
  const sender = String(message.sender || '');
  const clues = [];

  // 1. Sender Origin Clue (strictly from sender string format)
  if (sender.startsWith('+91-') || /^\+?\d[\d-]{7,}$/.test(sender)) {
    clues.push({
      id: `${message.id}:sender_mobile`,
      source: 'sender',
      category: 'Sender Origin',
      label: 'Personal Mobile Number Sender',
      detail: sender,
      whyItMatters:
        'Banks, couriers, and authorities do not dispatch official account-freeze or customs demands from personal mobile numbers.',
      severity: 'danger',
    });
  } else if (sender.includes('@')) {
    const looksSpoofed = SUSPICIOUS_EMAIL_RE.test(sender);
    clues.push({
      id: `${message.id}:sender_email`,
      source: 'sender',
      category: 'Email Domain',
      label: looksSpoofed ? 'Unverified Lookalike Sender Domain' : 'Standard Service Email Header',
      detail: sender,
      whyItMatters: looksSpoofed
        ? 'Check the exact domain spelling—attackers register lookalike "-help" or generic "notice" domains to impersonate institutions.'
        : 'Matches a standard no-reply service header format; still cross-check links and requests inside the body.',
      severity: looksSpoofed ? 'danger' : 'safe',
    });
  } else if (/^saved contact$/i.test(sender.trim())) {
    clues.push({
      id: `${message.id}:sender_contact`,
      source: 'sender',
      category: 'Chat Identity',
      label: 'Saved Contact Display Label',
      detail: sender,
      whyItMatters:
        'Chat display names can belong to a compromised account or impersonator—verify any urgent money or OTP plea with a direct voice call.',
      severity: 'safe',
    });
  } else if (/-S$/i.test(sender)) {
    clues.push({
      id: `${message.id}:sender_service_shortcode`,
      source: 'sender',
      category: 'SMS Header',
      label: 'Service Shortcode Header (-S)',
      detail: sender,
      whyItMatters:
        'Standard service notification header format; still verify that the message does not demand OTPs, PINs, or sketchy links.',
      severity: 'safe',
    });
  } else if (/\d{2,}$/.test(sender)) {
    clues.push({
      id: `${message.id}:sender_irregular_shortcode`,
      source: 'sender',
      category: 'SMS Header',
      label: 'Irregular / Numeric Spoof Header',
      detail: sender,
      whyItMatters:
        'Unregistered or numeric-suffixed sender headers often imitate real bank or courier tags—inspect the body for traps.',
      severity: 'danger',
    });
  } else {
    clues.push({
      id: `${message.id}:sender_shortcode`,
      source: 'sender',
      category: 'SMS Header',
      label: 'Alphanumeric Sender Header',
      detail: sender,
      whyItMatters:
        'Header codes help trace the carrier route, but scammers still spoof alerts—always inspect what the body asks you to do.',
      severity: 'safe',
    });
  }

  // 2. Suspicious URL / Shortener Clues (observable domain/path inspection)
  const urls = text.match(/(?:https?:\/\/)?[a-z0-9.-]+\.example\.(?:invalid|test)(?:\/[^\s,;]*)?/gi) || [];
  if (urls.length > 0) {
    const rawUrl = urls[0];
    const suspiciousUrl = SUSPICIOUS_URL_RE.test(rawUrl) || /^https?:\/\//i.test(rawUrl);
    clues.push({
      id: `${message.id}:links_url`,
      source: 'links',
      category: 'External Link',
      label: suspiciousUrl ? 'Unverified / Shortened Action Link' : 'External Portal Reference',
      detail: rawUrl,
      whyItMatters: suspiciousUrl
        ? 'Tapping external verification, shortener, or tracking links bypasses official apps and leads to credential-stealing forms.'
        : 'Navigate independently via your official app or bookmarked portal instead of tapping embedded URLs.',
      severity: suspiciousUrl ? 'danger' : 'safe',
    });
  }

  // 3. Embedded Personal Callback Mobile Number Clue
  const phones = text.match(/\+91-\d{5}-\d{5}/g) || [];
  if (phones.length > 0) {
    clues.push({
      id: `${message.id}:links_phone`,
      source: 'links',
      category: 'Callback Trap',
      label: 'Embedded Personal Callback Number',
      detail: phones[0],
      whyItMatters:
        'Attackers embed personal mobile numbers so panicked victims dial the scammer instead of the official helpline on their card.',
      severity: 'danger',
    });
  }

  // 4. Legitimate Safety Disclaimer vs Active Credential Demand
  if (SAFETY_DISCLAIMER_RE.test(text)) {
    clues.push({
      id: `${message.id}:links_safety_cue`,
      source: 'links',
      category: 'Safety Policy Cue',
      label: 'Explicit "Never Share OTP/PIN" Advisory',
      detail: 'Reminds recipient never to disclose codes',
      whyItMatters:
        'Genuine alerts commonly remind you never to share OTP or PIN and direct you to official apps instead of raw links.',
      severity: 'safe',
    });
  } else if (CREDENTIAL_DEMAND_RE.test(text)) {
    clues.push({
      id: `${message.id}:links_credential`,
      source: 'links',
      category: 'Credential Trap',
      label: 'Sensitive Credential / OTP / PIN Request',
      detail: 'Prompts for OTP, UPI PIN, KYC, or QR confirmation',
      whyItMatters:
        'Sharing an OTP or entering your UPI PIN authorizes outgoing access or money transfers—never required to receive funds.',
      severity: 'danger',
    });
  }

  // 5. Upfront Payment / Fee / Collect Demand
  if (FEE_COLLECT_RE.test(text)) {
    clues.push({
      id: `${message.id}:links_money`,
      source: 'links',
      category: 'Financial Pressure',
      label: 'Upfront Payment / Fee / Collect Demand',
      detail: 'Pressures victim to pay fee, bond, deposit, or collect prompt',
      whyItMatters:
        'Genuine refunds, job offers, couriers, and prizes never demand upfront processing fees, bonds, or collect-PIN approvals.',
      severity: 'danger',
    });
  }

  // 6. Urgency / Fear Coercion
  if (COERCION_URGENCY_RE.test(text)) {
    clues.push({
      id: `${message.id}:links_urgency`,
      source: 'links',
      category: 'Psychological Trigger',
      label: 'Artificial Urgency / Fear Coercion',
      detail: 'Threatens immediate block, seizure, legal action, or cutoff',
      whyItMatters:
        'Panic deadlines stop people from pausing to verify through their official bank, carrier, or 1930 helpline.',
      severity: 'danger',
    });
  }

  return clues;
}

export function discoverCluesForSource(allClues, alreadyFoundIds, source) {
  const seen = new Set(alreadyFoundIds || []);
  const discoveredNow = [];
  for (const clue of allClues || []) {
    if (clue.source === source && !seen.has(clue.id)) {
      discoveredNow.push(clue);
    }
  }
  return discoveredNow;
}
