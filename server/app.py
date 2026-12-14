"""Optional local OpenVINO CPU inference server for Phishing Ground.

Run locally:
  .\.venv\Scripts\python.exe server/app.py

Binds only to 127.0.0.1:8765 so messages stay strictly on-device.
"""

from __future__ import annotations

import json
import sys
import time
from pathlib import Path

import numpy as np
import openvino as ov
import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

ROOT = Path(__file__).resolve().parent.parent
META_PATH = ROOT / "public" / "models" / "model_meta.json"
IR_XML = ROOT / "intel" / "ir" / "scam_detector.xml"
ONNX_PATH = ROOT / "public" / "models" / "scam_detector.onnx"

sys.path.insert(0, str(ROOT / "training"))
from features import featurize_batch  # noqa: E402

meta = json.loads(META_PATH.read_text(encoding="utf-8"))
core = ov.Core()
cpu_name = str(core.get_property("CPU", "FULL_DEVICE_NAME"))
model_source = IR_XML if IR_XML.exists() else ONNX_PATH
compiled_model = core.compile_model(core.read_model(str(model_source)), "CPU")
input_name = meta["input_name"]
prob_output = compiled_model.output(meta["prob_output_name"])

app = FastAPI(title="Phishing Ground Local OpenVINO Server", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


class ScoreRequest(BaseModel):
    texts: list[str]


@app.get("/health")
def health() -> dict:
    return {
        "status": "ok",
        "engine": "openvino",
        "device": "CPU",
        "cpu_name": cpu_name,
        "openvino_version": ov.__version__,
        "model_source": model_source.name,
    }


@app.post("/score")
def score(req: ScoreRequest) -> dict:
    texts = req.texts or [""]
    X = featurize_batch(texts)
    infer_req = compiled_model.create_infer_request()
    t0 = time.perf_counter_ns()
    out = infer_req.infer({input_name: X})
    latency_ms = (time.perf_counter_ns() - t0) / 1e6
    probs = np.asarray(out[prob_output], dtype=np.float32).tolist()
    return {
        "probs": probs,
        "classes": meta["classes"],
        "safe_class_index": meta["safe_class_index"],
        "latency_ms": round(latency_ms, 4),
        "batch_size": len(texts),
        "engine": "openvino",
        "cpu_name": cpu_name,
    }


if __name__ == "__main__":
    print(f"Starting local OpenVINO server on http://127.0.0.1:8765 using {model_source.name} ({cpu_name})")
    uvicorn.run(app, host="127.0.0.1", port=8765, log_level="warning")
