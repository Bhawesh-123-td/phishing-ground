"""Write Python ONNX Runtime reference probabilities for the wild set (used by test_ortweb_node.mjs)."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import onnxruntime as ort

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "training"))
from features import featurize_batch  # noqa: E402

rows = json.loads((ROOT / "data" / "wild_eval.json").read_text(encoding="utf-8"))
texts = [r["text"] for r in rows]
sess = ort.InferenceSession(str(ROOT / "public" / "models" / "scam_detector.onnx"), providers=["CPUExecutionProvider"])
_, probs = sess.run(None, {"float_input": featurize_batch(texts)})

out = {"texts": texts, "probs": [[float(p) for p in row] for row in probs]}
(ROOT / "training" / "ort_reference.json").write_text(json.dumps(out, ensure_ascii=False) + "\n", encoding="utf-8")
print(f"Wrote Python ORT reference probabilities for {len(texts)} wild messages")
