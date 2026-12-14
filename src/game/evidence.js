/**
 * Active Forensic Evidence Extraction Engine.
 * Turns raw message metadata + body indicators into inspectable clues with clear explanations.
 */

export function extractMessageClues(message, displayText) {
  if (!message) return [];
  const text = String(displayText || message.text || '');
  const sender = String(message.sender || '');
  const clues = [];

  // 1. Sender Origin Clue
  if (sender.startsWith('+91-') || /^\+?\d[\d-]{7,}$/.test(sender)) {
    clues.push({
      id: `${message.id}:sender_mobile`,
      source: 'sender',
      category: 'Sender Origin',
      label: 'Personal Mobile Number Sender',
      detail: sender,
      whyItMatters:
        'Banks, tax agencies, and couriers do not dispatch official freeze or customs notices from personal mobile numbers.',
      severity: 'danger',
    });
  } else if (sender.includes('.example.invalid') || sender.includes('.example.test')) {
    const looksSpoofed =
      /support|verify|alert|kyc|tax|prize|parcel|helpdesk|claim/i.test(sender) &&
      Boolean(message.is_scam);
    clues.push({
      id: `${message.id}:sender_email`,
      source: 'sender',
      category: 'Email Domain',
      label: looksSpoofed ? 'Unverified Lookalike Sender Domain' : 'Institutional Sender Header',
      detail: sender,
      whyItMatters: looksSpoofed
        ? 'Check the exact domain spelling—attackers register lookalike domains to impersonate trusted institutions.'
        : 'Matches an official notification header format; still cross-check links inside the message body.',
      severity: looksSpoofed ? 'danger' : 'safe',
    });
  } else {
    clues.push({
      id: `${message.id}:sender_shortcode`,
      source: 'sender',
      category: 'SMS Header',
      label: 'Alphanumeric Shortcode Header',
      detail: sender,
      whyItMatters:
        'Header codes help verify the carrier route, but scammers still spoof messages—always inspect what the body demands.',
      severity: 'safe',
    });
  }

  // 2. Suspicious URL / Shortener Clues
  const urls = text.match(/(?:https?:\/\/)?[a-z0-9.-]+\.example\.(?:invalid|test)(?:\/[^\s,;]*)?/gi) || [];
  if (urls.length > 0) {
    clues.push({
      id: `${message.id}:links_url`,
      source: 'links',
      category: 'External Link',
      label: message.is_scam ? 'Unverified / Shortened Action Link' : 'Reference Portal Mention',
      detail: urls[0],
      whyItMatters: message.is_scam
        ? 'Tapping external verification or tracking links bypasses official apps and leads to credential-stealing forms.'
        : 'Verify whether the message asks you to tap a raw URL or navigate independently via your official app.',
      severity: message.is_scam ? 'danger' : 'safe',
    });
  }

  // 3. Callback Phone Clue
  const phones = text.match(/\+91-\d{5}-\d{5}/g) || [];
  if (phones.length > 0) {
    clues.push({
      id: `${message.id}:links_phone`,
      source: 'links',
      category: 'Callback Trap',
      label: 'Embedded Unverified Helpline Number',
      detail: phones[0],
      whyItMatters:
        'Attackers embed their own phone numbers so panicked victims dial the scammer instead of the official helpline on their card.',
      severity: 'danger',
    });
  }

  // 4. Legitimate Safety Disclaimer vs Credential Demand
  if (/never share|do not share|do not disclose/i.test(text)) {
    clues.push({
      id: `${message.id}:links_safety_cue`,
      source: 'links',
      category: 'Safety Policy Cue',
      label: 'Explicit "Never Share OTP/PIN" Warning',
      detail: 'Warned recipient not to disclose codes',
      whyItMatters:
        'Genuine alerts often remind you never to share OTP or PIN and avoid pushing suspicious payment links.',
      severity: 'safe',
    });
  } else if (/\b(otp|pin|cvv|kyc|aadhaar|pan|qr)\b/i.test(text)) {
    clues.push({
      id: `${message.id}:links_credential`,
      source: 'links',
      category: 'Credential Trap',
      label: 'Sensitive Credential / OTP / PIN Request',
      detail: 'Requests OTP, UPI PIN, KYC, or QR confirmation',
      whyItMatters:
        'Sharing an OTP or entering your UPI PIN authorizes outgoing access or money transfers—never needed to receive funds.',
      severity: 'danger',
    });
  }

  // 5. Money / Upfront Fee Demand
  if (/\b(pay|fee|charge|deposit|bond|transfer|collect|processing|rs\.?\s*\d+)\b/i.test(text) && message.is_scam) {
    clues.push({
      id: `${message.id}:links_money`,
      source: 'links',
      category: 'Financial Pressure',
      label: 'Upfront Payment / Fee / Collect Demand',
      detail: 'Pressures victim to pay fee, bond, or collect prompt',
      whyItMatters:
        'Genuine refunds, job offers, couriers, and prizes never demand upfront processing fees or escrow deposits.',
      severity: 'danger',
    });
  }

  // 6. Urgency / Coercion
  if (/\b(urgent|blocked|freeze|frozen|suspend|suspended|immediately|within\s+\d+|arrest|warrant|seized|band ho|ruk gaya)\b/i.test(text)) {
    clues.push({
      id: `${message.id}:links_urgency`,
      source: 'links',
      category: 'Psychological Trigger',
      label: 'Artificial Urgency / Fear Coercion',
      detail: 'Threatens immediate block, seizure, or cutoff',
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
