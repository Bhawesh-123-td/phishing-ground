"""Generate synthetic training and unseen-template test datasets.

Outputs:
  data/train.jsonl (4,800 rows: 800 per class across 36 train templates/class)
  data/test.jsonl  (1,200 rows: 200 per class across 9 unseen test templates/class)
  data/summary.json
"""

from __future__ import annotations

import json
import random
import re
from collections import Counter
from pathlib import Path

from templates import CLASSES, SLOTS, TEMPLATES

DATA_DIR = Path(__file__).resolve().parent
URL_RE = re.compile(r"https?://[^\s,;]+", re.IGNORECASE)
FORBIDDEN_REAL_BRANDS = (
    "hdfc",
    "icici",
    "sbi",
    "paytm",
    "phonepe",
    "gpay",
    "google pay",
    "amazon",
    "flipkart",
    "fedex",
    "dhl",
    "bluedart",
    "whatsapp",
    "telegram",
    "youtube",
    "instagram",
    "anydesk",
    "quicksupport",
    "teamviewer",
    "yono",
    "skype",
    "slack",
    "bit.ly",
    "tinyurl",
)


def validate_templates() -> None:
    seen_ids: set[str] = set()
    for cls in CLASSES:
        tlist = TEMPLATES.get(cls, [])
        assert len(tlist) >= 40, f"Class {cls} has only {len(tlist)} templates (need >= 40)"
        for tpl in tlist:
            tid = tpl["template_id"]
            assert tid not in seen_ids, f"Duplicate template_id: {tid}"
            seen_ids.add(tid)
            low = tpl["text"].lower()
            for brand in FORBIDDEN_REAL_BRANDS:
                assert brand not in low, f"Forbidden real brand {brand!r} in template {tid}"


def validate_message_safety(text: str, tid: str) -> None:
    low = text.lower()
    for brand in FORBIDDEN_REAL_BRANDS:
        assert brand not in low, f"Forbidden real brand {brand!r} in generated {tid}: {text}"
    for url in URL_RE.findall(text):
        assert ".example.invalid" in url or ".example.test" in url, (
            f"URL without .example.invalid/.example.test in {tid}: {url}"
        )


def fill_template(tpl: dict, rng: random.Random) -> str:
    values = {k: rng.choice(v) for k, v in SLOTS.items()}
    text = tpl["text"]
    if "{scam_url}" in text:
        url_key = {
            "kyc_bank": "kyc_url",
            "upi_otp": "upi_url",
            "prize_loan_job": "prize_url",
            "courier_authority": "courier_url",
            "impersonation_urgent": "imp_url",
        }.get(tpl["family"], "kyc_url")
        values["scam_url"] = rng.choice(SLOTS[url_key])
    return text.format(**values)


def generate_split(
    seed: int = 20260401,
    train_per_class: int = 800,
    test_per_class: int = 200,
    train_template_ratio: float = 0.8,
) -> dict:
    validate_templates()
    rng = random.Random(seed)

    train_rows: list[dict] = []
    test_rows: list[dict] = []
    train_tids: set[str] = set()
    test_tids: set[str] = set()

    for label_id, cls in enumerate(CLASSES):
        tlist = list(TEMPLATES[cls])
        rng.shuffle(tlist)
        n_train_tpl = max(1, int(round(len(tlist) * train_template_ratio)))
        train_tpls = tlist[:n_train_tpl]
        test_tpls = tlist[n_train_tpl:]
        assert train_tpls and test_tpls, f"Empty split templates for {cls}"

        for t in train_tpls:
            train_tids.add(t["template_id"])
        for t in test_tpls:
            test_tids.add(t["template_id"])

        for idx in range(train_per_class):
            tpl = train_tpls[idx % len(train_tpls)]
            msg_text = fill_template(tpl, rng)
            validate_message_safety(msg_text, tpl["template_id"])
            train_rows.append(
                {
                    "id": f"{cls}_tr_{idx:04d}",
                    "text": msg_text,
                    "label": cls,
                    "label_id": label_id,
                    "is_scam": cls != "safe_legit",
                    "template_id": tpl["template_id"],
                    "channel": tpl["channel"],
                    "lang": tpl["lang"],
                    "flags": tpl["flags"],
                }
            )

        for idx in range(test_per_class):
            tpl = test_tpls[idx % len(test_tpls)]
            msg_text = fill_template(tpl, rng)
            validate_message_safety(msg_text, tpl["template_id"])
            test_rows.append(
                {
                    "id": f"{cls}_te_{idx:04d}",
                    "text": msg_text,
                    "label": cls,
                    "label_id": label_id,
                    "is_scam": cls != "safe_legit",
                    "template_id": tpl["template_id"],
                    "channel": tpl["channel"],
                    "lang": tpl["lang"],
                    "flags": tpl["flags"],
                }
            )

    overlap = train_tids & test_tids
    assert not overlap, f"Template leakage detected: {overlap}"

    rng.shuffle(train_rows)
    rng.shuffle(test_rows)

    (DATA_DIR / "train.jsonl").write_text(
        "\n".join(json.dumps(r, ensure_ascii=False) for r in train_rows) + "\n",
        encoding="utf-8",
    )
    (DATA_DIR / "test.jsonl").write_text(
        "\n".join(json.dumps(r, ensure_ascii=False) for r in test_rows) + "\n",
        encoding="utf-8",
    )

    summary = {
        "seed": seed,
        "classes": CLASSES,
        "templates_per_class": {c: len(TEMPLATES[c]) for c in CLASSES},
        "total_templates": sum(len(TEMPLATES[c]) for c in CLASSES),
        "train_templates": len(train_tids),
        "test_templates": len(test_tids),
        "template_overlap": len(overlap),
        "train_count": len(train_rows),
        "test_count": len(test_rows),
        "total_messages": len(train_rows) + len(test_rows),
        "train_class_counts": dict(Counter(r["label"] for r in train_rows)),
        "test_class_counts": dict(Counter(r["label"] for r in test_rows)),
    }
    (DATA_DIR / "summary.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    return summary


if __name__ == "__main__":
    info = generate_split()
    print(json.dumps(info, indent=2))
