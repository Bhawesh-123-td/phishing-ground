"""Shared deterministic text feature extractor for Phishing Ground.

Pipeline (must stay 100% identical to src/ai/features.js):
1. Lowercase text and collapse whitespace (`" ".join(lower.split())`).
2. Extract word 1-2 grams matching `[a-z0-9]+` (prefixed with `"w:"`).
3. Extract char 3-4 grams over Unicode code points (prefixed with `"c:"`).
4. Hash each token via FNV-1a 32-bit over UTF-8 bytes into 8192 buckets.
5. Apply log1p(tf), then L2-normalize and cast to float32.
"""

from __future__ import annotations

import math
import re
from typing import Iterable

import numpy as np

HASH_DIM = 8192
HASH_MASK = HASH_DIM - 1
FNV_OFFSET_BASIS = 0x811C9DC5
FNV_PRIME = 0x01000193
WORD_RE = re.compile(r"[a-z0-9]+")


def fnv1a_32(text: str) -> int:
    """Compute unsigned 32-bit FNV-1a hash of a UTF-8 string."""
    h = FNV_OFFSET_BASIS
    for b in text.encode("utf-8"):
        h = ((h ^ b) * FNV_PRIME) & 0xFFFFFFFF
    return h


def iter_tokens(text: str) -> list[str]:
    """Extract word 1-2 grams and char 3-4 grams from raw text."""
    if not text:
        return []
    lower = text.lower()
    norm = " ".join(lower.split())
    if not norm:
        return []

    tokens: list[str] = []
    words = WORD_RE.findall(norm)
    n_words = len(words)
    for i, w in enumerate(words):
        tokens.append(f"w:{w}")
        if i + 1 < n_words:
            tokens.append(f"w:{w} {words[i + 1]}")

    n_chars = len(norm)
    if n_chars >= 3:
        for i in range(n_chars - 2):
            tokens.append(f"c:{norm[i:i + 3]}")
    if n_chars >= 4:
        for i in range(n_chars - 3):
            tokens.append(f"c:{norm[i:i + 4]}")

    return tokens


def featurize(text: str | None) -> np.ndarray:
    """Vectorize a single text string into an L2-normalized float32[8192] vector."""
    counts = np.zeros(HASH_DIM, dtype=np.float64)
    if text:
        for tok in iter_tokens(text):
            bucket = fnv1a_32(tok) & HASH_MASK
            counts[bucket] += 1.0

    nz = counts > 0.0
    if not np.any(nz):
        return np.zeros(HASH_DIM, dtype=np.float32)

    vec = np.zeros(HASH_DIM, dtype=np.float64)
    vec[nz] = np.log1p(counts[nz])
    norm_val = math.sqrt(float(np.dot(vec, vec)))
    if norm_val > 0.0:
        vec /= norm_val
    return vec.astype(np.float32)


def featurize_batch(texts: Iterable[str | None]) -> np.ndarray:
    """Vectorize a sequence of strings into shape (N, 8192) float32 array."""
    text_list = list(texts)
    out = np.zeros((len(text_list), HASH_DIM), dtype=np.float32)
    for idx, text in enumerate(text_list):
        out[idx] = featurize(text)
    return out
