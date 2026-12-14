export const RED_FLAGS = [
  'Urgency',
  'Suspicious link',
  'Asks OTP/PIN',
  'Impersonation',
  'Too good to be true',
  'Money request',
];

export const FAMILY_LABELS = {
  safe_legit: 'Legitimate',
  kyc_bank: 'Fake KYC / Bank Alert',
  upi_otp: 'UPI Collect / OTP Theft',
  prize_loan_job: 'Prize, Loan & Job-Task',
  courier_authority: 'Courier / Authority Scam',
  impersonation_urgent: 'Urgent Impersonation',
};

export const FAMILY_ADVICE = {
  kyc_bank:
    'Banks do not freeze accounts via random SMS links. Check KYC status only inside your official banking app or branch.',
  upi_otp:
    'Entering your UPI PIN or sharing an OTP only sends money or grants access—never required to receive refunds or payments.',
  prize_loan_job:
    'Legitimate lotteries, lenders, and employers never demand upfront processing, GST, or "task recharge" fees.',
  courier_authority:
    'Real couriers and officials do not threaten immediate "digital arrest", SIM cutoffs, or demand escrow transfers over chat.',
  impersonation_urgent:
    'Always call back a friend, relative, or manager on their previously saved number before sending emergency money or codes.',
};

export const LEVELS = [
  {
    id: 1,
    title: 'Fake KYC & Bank Alerts',
    personaName: 'Meera Devi',
    personaRole: 'Retired School Teacher',
    personaBio: 'Receives frequent bank SMS alerts and pension updates; worried about account freezes.',
    startingSavings: 50000,
    scamPenalty: 8000,
    falseAlarmPenalty: 1500,
    roundSize: 10,
    safeCount: 3,
    primaryFamily: 'kyc_bank',
    activeScamFamilies: ['kyc_bank'],
    scanBudget: 3,
    secondsPerMessage: 24,
    baseMutation: 0.0,
    learnCard: {
      title: 'Learn Card — Spotting Fake Bank & KYC Alerts',
      tips: [
        'Never share your OTP, ATM PIN, CVV, or netbanking password—even if the caller claims to be from your bank.',
        'Ignore urgent KYC or card-block links; verify directly by opening your official bank app or calling the number on the back of your card.',
        'If you suspect financial fraud, report promptly at cybercrime.gov.in or call the national helpline 1930.',
      ],
    },
  },
  {
    id: 2,
    title: 'UPI Collect & OTP Traps',
    personaName: 'Aarav Verma',
    personaRole: 'College Student',
    personaBio: 'Sells used textbooks online and splits hostel bills daily on UPI apps.',
    startingSavings: 15000,
    scamPenalty: 5000,
    falseAlarmPenalty: 1000,
    roundSize: 10,
    safeCount: 3,
    primaryFamily: 'upi_otp',
    activeScamFamilies: ['upi_otp', 'kyc_bank'],
    scanBudget: 3,
    secondsPerMessage: 22,
    baseMutation: 0.15,
    learnCard: {
      title: 'Learn Card — Defending Against UPI Collect & OTP Theft',
      tips: [
        'You NEVER need to enter your UPI PIN, scan a QR code, or share an OTP to receive money or a refund.',
        'Verify any buyer or support refund request inside the official app rather than tapping collect prompts or links.',
        'If money is debited fraudulently, contact your bank immediately and report at cybercrime.gov.in or helpline 1930.',
      ],
    },
  },
  {
    id: 3,
    title: 'Prize, Loan & Job-Task Scams',
    personaName: 'Ramesh Gupta',
    personaRole: 'Neighborhood Shopkeeper',
    personaBio: 'Looking for working-capital credit and side income during slow afternoons.',
    startingSavings: 30000,
    scamPenalty: 7500,
    falseAlarmPenalty: 1500,
    roundSize: 10,
    safeCount: 3,
    primaryFamily: 'prize_loan_job',
    activeScamFamilies: ['prize_loan_job', 'upi_otp', 'kyc_bank'],
    scanBudget: 3,
    secondsPerMessage: 20,
    baseMutation: 0.3,
    learnCard: {
      title: 'Learn Card — Avoiding Prize, Loan-App & Job-Task Traps',
      tips: [
        'Be wary of "guaranteed daily income", zero-paperwork loan APKs, or prizes that ask for upfront processing fees or OTP/PIN.',
        'Verify loan providers and job offers through official websites or apps—never install APKs sent over chat.',
        'Report suspicious financial schemes or losses at cybercrime.gov.in or by calling helpline 1930.',
      ],
    },
  },
  {
    id: 4,
    title: 'Courier, Customs & Authority Scams',
    personaName: 'Farhan Shaikh',
    personaRole: 'Gig Delivery Worker',
    personaBio: 'Handles dozens of parcel notifications daily and cannot afford SIM or utility disruptions.',
    startingSavings: 20000,
    scamPenalty: 6000,
    falseAlarmPenalty: 1200,
    roundSize: 10,
    safeCount: 3,
    primaryFamily: 'courier_authority',
    activeScamFamilies: ['courier_authority', 'impersonation_urgent', 'upi_otp'],
    scanBudget: 3,
    secondsPerMessage: 20,
    baseMutation: 0.45,
    learnCard: {
      title: 'Learn Card — Handling Fake Courier & Authority Threats',
      tips: [
        'Never share OTP/PIN or transfer "verification bonds" to callers threatening arrest, parcel seizure, or sudden utility/SIM cutoffs.',
        'Verify parcel status, utility bills, or notices only through the official app or official helpline—never numbers inside the alert.',
        'Report impersonation attempts or fraud at cybercrime.gov.in or helpline 1930.',
      ],
    },
  },
  {
    id: 5,
    title: 'Mixed Boss Level — All Scam Families',
    personaName: 'Lakshmi Nair',
    personaRole: 'First-Time UPI User',
    personaBio: 'Recently started using digital banking and receives a mix of real alerts and adaptive scams.',
    startingSavings: 40000,
    scamPenalty: 8500,
    falseAlarmPenalty: 1500,
    roundSize: 10,
    safeCount: 3,
    primaryFamily: 'impersonation_urgent',
    activeScamFamilies: [
      'kyc_bank',
      'upi_otp',
      'prize_loan_job',
      'courier_authority',
      'impersonation_urgent',
    ],
    scanBudget: 3,
    secondsPerMessage: 18,
    baseMutation: 0.6,
    learnCard: {
      title: 'Learn Card — Everyday Cyber Safety Habits',
      tips: [
        'Never share OTP, UPI PIN, ATM PIN, or CVV with anyone—no legitimate bank, courier, or official asks for them.',
        'Pause on urgency and verify through the official app or a previously saved phone number before acting.',
        'Report suspected scams or unauthorized transactions at cybercrime.gov.in or helpline 1930.',
      ],
    },
  },
];
