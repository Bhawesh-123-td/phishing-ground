"""Python parity test for shared FNV-1a 8192-bucket feature extraction.

Usage:
  python training/test_parity.py              # verify Python features against shared fixtures
  python training/test_parity.py --write-ref  # populate reference_vectors in parity_fixtures.json
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np

from features import HASH_DIM, featurize, featurize_batch, fnv1a_32, iter_tokens

FIXTURES_PATH = Path(__file__).resolve().parent / "parity_fixtures.json"


def check_known_vectors(fixtures: dict) -> None:
    for item in fixtures["fnv1a_known_vectors"]:
        got = fnv1a_32(item["input"])
        expected = item["expected_u32"]
        if got != expected:
            raise AssertionError(
                f"FNV-1a mismatch for {item['input']!r}: got {got}, expected {expected}"
            )


def sparse_repr(vec: np.ndarray) -> dict[str, float]:
    nz = np.nonzero(vec)[0]
    return {str(int(idx)): float(vec[idx]) for idx in nz}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--write-ref", action="store_true")
    args = parser.parse_args()

    fixtures = json.loads(FIXTURES_PATH.read_text(encoding="utf-8"))

    # Verify standard FNV-1a test vectors first (empty, 'a', 'foobar' are standard spec vectors)
    assert fnv1a_32("") == 0x811C9DC5
    assert fnv1a_32("a") == 0xE40C292C
    assert fnv1a_32("foobar") == 0xBF9CF968

    if args.write_ref:
        for item in fixtures["fnv1a_known_vectors"]:
            item["expected_u32"] = fnv1a_32(item["input"])
        refs = []
        for msg in fixtures["messages"]:
            tokens = iter_tokens(msg)
            vec = featurize(msg)
            refs.append(
                {
                    "text": msg,
                    "token_count": len(tokens),
                    "tokens_head": tokens[:8],
                    "l2_norm": float(np.linalg.norm(vec)),
                    "sparse": sparse_repr(vec),
                }
            )
        fixtures["reference_vectors"] = refs
        FIXTURES_PATH.write_text(json.dumps(fixtures, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"Updated {FIXTURES_PATH} with {len(refs)} reference vectors.")
        return 0

    check_known_vectors(fixtures)
    refs = fixtures.get("reference_vectors", [])
    if not refs:
        raise AssertionError("reference_vectors is empty; run with --write-ref first.")

    batch = featurize_batch([r["text"] for r in refs])
    assert batch.shape == (len(refs), HASH_DIM)
    assert batch.dtype == np.float32

    max_diff = 0.0
    for i, ref in enumerate(refs):
        tokens = iter_tokens(ref["text"])
        assert len(tokens) == ref["token_count"], f"token_count mismatch at {i}"
        assert tokens[:8] == ref["tokens_head"], f"tokens_head mismatch at {i}"

        expected_vec = np.zeros(HASH_DIM, dtype=np.float32)
        for k, v in ref["sparse"].items():
            expected_vec[int(k)] = np.float32(v)

        diff = float(np.max(np.abs(batch[i] - expected_vec)))
        max_diff = max(max_diff, diff)
        assert diff <= 1e-6, f"vector mismatch at {i}: max_diff={diff}"

    print(f"Python feature parity PASS ({len(refs)} messages, max_diff={max_diff:.2e})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
