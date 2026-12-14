"""Convert ONNX model to OpenVINO IR, verify parity vs ONNX Runtime, and benchmark CPU performance.

Usage:
  .\.venv\Scripts\python.exe intel/benchmark_openvino.py

Outputs:
  intel/ir/scam_detector.xml & .bin
  public/benchmarks.json
"""

from __future__ import annotations

import json
import platform
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import onnxruntime as ort
import openvino as ov

ROOT = Path(__file__).resolve().parent.parent
MODEL_PATH = ROOT / "public" / "models" / "scam_detector.onnx"
META_PATH = ROOT / "public" / "models" / "model_meta.json"
WILD_PATH = ROOT / "data" / "wild_eval.json"
IR_DIR = ROOT / "intel" / "ir"
IR_XML = IR_DIR / "scam_detector.xml"
OUT_JSON = ROOT / "public" / "benchmarks.json"

sys.path.insert(0, str(ROOT / "training"))
from features import HASH_DIM, featurize_batch  # noqa: E402


def percentile_ms(samples: list[float], p: float) -> float:
    return float(np.percentile(samples, p))


def bench_ort(sess: ort.InferenceSession, input_name: str, batch: np.ndarray, warmup: int, reps: int) -> dict:
    for _ in range(warmup):
        sess.run(None, {input_name: batch})
    times_ms: list[float] = []
    for _ in range(reps):
        t0 = time.perf_counter_ns()
        sess.run(None, {input_name: batch})
        times_ms.append((time.perf_counter_ns() - t0) / 1e6)
    p50 = percentile_ms(times_ms, 50)
    p95 = percentile_ms(times_ms, 95)
    mean = float(np.mean(times_ms))
    bs = int(batch.shape[0])
    return {
        "warmup": warmup,
        "reps": reps,
        "p50_ms": round(p50, 4),
        "p95_ms": round(p95, 4),
        "mean_ms": round(mean, 4),
        "throughput_p50_msgs_per_sec": round(bs / (p50 / 1000.0), 1),
        "throughput_mean_msgs_per_sec": round(bs / (mean / 1000.0), 1),
    }


def bench_openvino(compiled_model: ov.CompiledModel, input_name: str, batch: np.ndarray, warmup: int, reps: int) -> dict:
    infer_req = compiled_model.create_infer_request()
    feed = {input_name: batch}
    for _ in range(warmup):
        infer_req.infer(feed)
    times_ms: list[float] = []
    for _ in range(reps):
        t0 = time.perf_counter_ns()
        infer_req.infer(feed)
        times_ms.append((time.perf_counter_ns() - t0) / 1e6)
    p50 = percentile_ms(times_ms, 50)
    p95 = percentile_ms(times_ms, 95)
    mean = float(np.mean(times_ms))
    bs = int(batch.shape[0])
    return {
        "warmup": warmup,
        "reps": reps,
        "p50_ms": round(p50, 4),
        "p95_ms": round(p95, 4),
        "mean_ms": round(mean, 4),
        "throughput_p50_msgs_per_sec": round(bs / (p50 / 1000.0), 1),
        "throughput_mean_msgs_per_sec": round(bs / (mean / 1000.0), 1),
    }


def main() -> None:
    meta = json.loads(META_PATH.read_text(encoding="utf-8"))
    input_name = meta["input_name"]
    prob_name = meta["prob_output_name"]

    IR_DIR.mkdir(parents=True, exist_ok=True)
    print(f"Converting {MODEL_PATH.name} to OpenVINO IR (FP32)...")
    ov_model = ov.convert_model(str(MODEL_PATH))
    ov.save_model(ov_model, str(IR_XML), compress_to_fp16=False)

    core = ov.Core()
    available_devices = list(core.available_devices)
    cpu_name = str(core.get_property("CPU", "FULL_DEVICE_NAME"))
    print(f"OpenVINO CPU: {cpu_name} | Available devices: {available_devices}")

    ir_model = core.read_model(str(IR_XML))
    compiled_ov = core.compile_model(ir_model, "CPU")
    ort_sess = ort.InferenceSession(str(MODEL_PATH), providers=["CPUExecutionProvider"])

    # 1. Parity check on the 60 wild eval messages
    wild_rows = json.loads(WILD_PATH.read_text(encoding="utf-8"))
    X_wild = featurize_batch([r["text"] for r in wild_rows])

    ort_labels, ort_probs = ort_sess.run(None, {input_name: X_wild})
    ov_req = compiled_ov.create_infer_request()
    ov_out = ov_req.infer({input_name: X_wild})
    ov_probs = np.asarray(ov_out[compiled_ov.output(prob_name)], dtype=np.float32)

    max_prob_diff = float(np.max(np.abs(ort_probs - ov_probs)))
    argmax_mismatches = int(np.sum(np.argmax(ort_probs, axis=1) != np.argmax(ov_probs, axis=1)))
    print(f"Parity check (60 wild msgs): max_prob_diff={max_prob_diff:.2e}, argmax_mismatches={argmax_mismatches}")
    assert max_prob_diff < 1e-4, f"OpenVINO vs ORT parity exceeded 1e-4: {max_prob_diff}"
    assert argmax_mismatches == 0, f"Argmax mismatch count: {argmax_mismatches}"

    # 2. Benchmarks at batch sizes 1, 8, 32
    batch_configs = [
        (1, 50, 400),
        (8, 40, 300),
        (32, 30, 200),
    ]
    batch_results = []
    for bs, warmup, reps in batch_configs:
        X_batch = np.ascontiguousarray(X_wild[:bs], dtype=np.float32)
        assert X_batch.shape == (bs, HASH_DIM)

        # Verify batch output parity before timing
        _, b_ort_p = ort_sess.run(None, {input_name: X_batch})
        b_ov_p = np.asarray(ov_req.infer({input_name: X_batch})[compiled_ov.output(prob_name)], dtype=np.float32)
        b_diff = float(np.max(np.abs(b_ort_p - b_ov_p)))
        assert b_diff < 1e-4, f"Batch {bs} parity failed: {b_diff}"

        ort_m = bench_ort(ort_sess, input_name, X_batch, warmup, reps)
        ov_m = bench_openvino(compiled_ov, input_name, X_batch, warmup, reps)
        speedup_p50 = round(ort_m["p50_ms"] / ov_m["p50_ms"], 2) if ov_m["p50_ms"] > 0 else 0.0
        speedup_mean = round(ort_m["mean_ms"] / ov_m["mean_ms"], 2) if ov_m["mean_ms"] > 0 else 0.0

        print(
            f"Batch {bs:2d} | ORT p50={ort_m['p50_ms']:.3f}ms p95={ort_m['p95_ms']:.3f}ms "
            f"| OV p50={ov_m['p50_ms']:.3f}ms p95={ov_m['p95_ms']:.3f}ms | OV speedup(p50)={speedup_p50:.2f}x"
        )
        batch_results.append(
            {
                "batch_size": bs,
                "onnxruntime_cpu": ort_m,
                "openvino_cpu": ov_m,
                "openvino_speedup_p50": speedup_p50,
                "openvino_speedup_mean": speedup_mean,
            }
        )

    faster_batches = [r["batch_size"] for r in batch_results if r["openvino_speedup_p50"] > 1.0]
    slower_batches = [r["batch_size"] for r in batch_results if r["openvino_speedup_p50"] < 1.0]
    if len(faster_batches) == len(batch_results):
        summary_note = (
            "Measured on this machine: OpenVINO CPU was faster than ONNX Runtime CPU "
            f"at all tested batch sizes ({', '.join(map(str, faster_batches))}) on p50 latency."
        )
    elif len(faster_batches) == 0:
        summary_note = (
            "Measured on this machine: OpenVINO CPU was NOT faster than ONNX Runtime CPU on p50 latency "
            "for this small 2-layer dynamic-batch MLP (dispatch overhead dominates tiny MatMuls), "
            "though both run in ~0.1–1.5 ms per batch on Intel CPU."
        )
    else:
        summary_note = (
            f"Measured on this machine: OpenVINO CPU was faster at batch sizes {faster_batches} "
            f"and slower/equal at batch sizes {slower_batches} on p50 latency."
        )

    payload = {
        "measured_at_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "machine_label": "Measured on developer laptop (Intel CPU)",
        "hardware": {
            "cpu_name_openvino": cpu_name,
            "openvino_available_devices": available_devices,
            "os": platform.platform(),
            "python_version": platform.python_version(),
        },
        "versions": {
            "openvino": ov.__version__,
            "onnxruntime": ort.__version__,
            "numpy": np.__version__,
        },
        "model": {
            "onnx_file": MODEL_PATH.name,
            "onnx_bytes": MODEL_PATH.stat().st_size,
            "ir_xml_bytes": IR_XML.stat().st_size,
            "ir_bin_bytes": IR_XML.with_suffix(".bin").stat().st_size,
            "input_dim": HASH_DIM,
            "num_classes": len(meta["classes"]),
        },
        "parity": {
            "wild_messages_checked": len(wild_rows),
            "max_prob_abs_diff": float(f"{max_prob_diff:.3e}"),
            "argmax_mismatches": argmax_mismatches,
        },
        "benchmarks": batch_results,
        "honest_summary": summary_note,
    }

    OUT_JSON.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    print(f"\nWrote {OUT_JSON}")
    print(summary_note)


if __name__ == "__main__":
    main()
