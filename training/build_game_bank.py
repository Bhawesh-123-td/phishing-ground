"""Build curated game message pool (src/data/game_messages.json) from unseen test + wild sets."""

from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
OUT_PATH = ROOT / "src" / "data" / "game_messages.json"

REASON_BY_CLASS = {
    "safe_legit": "Legitimate alert or everyday message: warns never to share OTP/PIN or asks no payment/suspicious link.",
    "kyc_bank": "Fake bank/KYC urgency claiming your account or card will freeze unless you click a link or share OTP/PIN.",
    "upi_otp": "UPI/OTP trap: entering your UPI PIN or sharing an SMS OTP always sends money or gives away access—never receives funds.",
    "prize_loan_job": "Too-good-to-be-true prize, instant no-paperwork loan, or paid task scam asking for upfront processing/security fees.",
    "courier_authority": "Impersonates courier, utility, or officials with fake parcel holds, cutoff threats, or 'digital arrest' bonds.",
    "impersonation_urgent": "Impersonates a friend, relative, or boss from a 'new number' pushing urgent money transfers or OTP forwarding.",
}

BRAND_SENDERS = [
    ("ApnaBank", "APNABK-S"),
    ("NavBharat Bank", "NAVBK-S"),
    ("JanataFin", "JANFIN-S"),
    ("Sahyog Bank", "SAHYOG-S"),
    ("Nagarik Bank", "NAGRK-S"),
    ("SurakshaPay", "SURPAY-S"),
    ("KwikUPI", "KWKUPI-S"),
    ("RupeeMint", "RPMINT-S"),
    ("BharosaPay", "BHRPAY-S"),
    ("SwiftPost", "SWFPST-S"),
    ("TezParcel", "TEZPRC-S"),
    ("DakExpress", "DAKEXP-S"),
    ("MetroDrop", "MTRDRP-S"),
    ("DesiCart", "DSICRT-S"),
    ("MetroMart", "MTRMRT-S"),
    ("BijliBoard", "BIJLI-S"),
    ("VayuNet", "VAYUNT-S"),
    ("JeevanGas", "JVNGAS-S"),
    ("ArogyaCare", "AROGYA-S"),
]


def infer_sender(row: dict) -> str:
    text = row["text"]
    channel = row.get("channel", "sms")
    is_scam = row["label"] != "safe_legit"

    if channel == "email":
        for name, _ in BRAND_SENDERS:
            if name.lower() in text.lower():
                slug = re.sub(r"[^a-z0-9]", "", name.lower())
                if is_scam:
                    return f"alerts@{slug}-help.example.invalid"
                return f"noreply@{slug}.example.invalid"
        return "desk@notice.example.invalid" if is_scam else "updates@portal.example.invalid"

    if channel == "whatsapp":
        if row["label"] == "safe_legit":
            return "Saved Contact"
        phone_m = re.search(r"\+91-90000-\d{5}", text)
        return phone_m.group(0) if phone_m else "+91-90000-00912"

    # SMS
    for name, code in BRAND_SENDERS:
        if name.lower() in text.lower():
            return f"VD-{code}" if not is_scam else f"AX-{code[:4]}99"
    return "VM-INFO-S" if not is_scam else "+91-90000-00871"


def main() -> None:
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    test_rows = [
        json.loads(line)
        for line in (DATA_DIR / "test.jsonl").read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    wild_rows = json.loads((DATA_DIR / "wild_eval.json").read_text(encoding="utf-8"))

    # Take all 60 wild rows + up to 24 diverse unseen-template test rows per class = 204 curated msgs
    selected: list[dict] = []
    seen_texts: set[str] = set()

    for r in wild_rows:
        seen_texts.add(r["text"])
        selected.append(
            {
                "id": r["id"],
                "source": "wild",
                "family": r["label"],
                "is_scam": r["label"] != "safe_legit",
                "channel": r["channel"],
                "lang": r["lang"],
                "sender": infer_sender(r),
                "flags": r["flags"],
                "text": r["text"],
                "reason": REASON_BY_CLASS[r["label"]],
            }
        )

    per_cls_counts: dict[str, int] = {}
    seen_templates_per_cls: dict[str, set[str]] = {}
    for r in test_rows:
        cls = r["label"]
        if per_cls_counts.get(cls, 0) >= 24:
            continue
        if r["text"] in seen_texts:
            continue
        # Prefer spreading across unseen templates first
        tpl_set = seen_templates_per_cls.setdefault(cls, set())
        if len(tpl_set) < 9 and r["template_id"] in tpl_set:
            continue
        tpl_set.add(r["template_id"])
        seen_texts.add(r["text"])
        per_cls_counts[cls] = per_cls_counts.get(cls, 0) + 1
        selected.append(
            {
                "id": r["id"],
                "source": "unseen_test",
                "family": cls,
                "is_scam": cls != "safe_legit",
                "channel": r["channel"],
                "lang": r["lang"],
                "sender": infer_sender(r),
                "flags": r["flags"],
                "text": r["text"],
                "reason": REASON_BY_CLASS[cls],
            }
        )

    OUT_PATH.write_text(json.dumps(selected, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Wrote {len(selected)} curated messages to {OUT_PATH}")


if __name__ == "__main__":
    main()
