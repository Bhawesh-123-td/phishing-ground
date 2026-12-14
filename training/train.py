"""Train scam classifier, export ONNX (dynamic batch, zipmap disabled, pure ai.onnx ops), and evaluate.

Outputs:
  public/models/scam_detector.onnx
  public/models/model_meta.json
  eval/results.json
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import onnx
import onnxruntime as ort
from skl2onnx import convert_sklearn
from skl2onnx.common.data_types import FloatTensorType
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, f1_score
from sklearn.neural_network import MLPClassifier

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
MODEL_DIR = ROOT / "public" / "models"
EVAL_DIR = ROOT / "eval"

sys.path.insert(0, str(ROOT / "training"))
from features import HASH_DIM, featurize_batch  # noqa: E402

sys.path.insert(0, str(DATA_DIR))
from templates import CLASSES  # noqa: E402


def load_jsonl(path: Path) -> list[dict]:
    rows = []
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.strip():
            rows.append(json.loads(line))
    return rows


def strip_identity_array_feature_extractor(model: onnx.ModelProto, num_classes: int) -> onnx.ModelProto:
    """Replace trivial ArrayFeatureExtractor([0..K-1], argmax_out) so graph uses pure core ai.onnx ops."""
    nodes = list(model.graph.node)
    afe_idx = None
    for idx, node in enumerate(nodes):
        if node.domain == "ai.onnx.ml" and node.op_type == "ArrayFeatureExtractor":
            afe_idx = idx
            break
    if afe_idx is None:
        return model

    afe_node = nodes[afe_idx]
    classes_name, argmax_out = afe_node.input[0], afe_node.input[1]
    afe_out = afe_node.output[0]

    # Verify classes initializer is literally [0, 1, ..., num_classes - 1]
    classes_arr = None
    for init in model.graph.initializer:
        if init.name == classes_name:
            classes_arr = onnx.numpy_helper.to_array(init).tolist()
            break
    if classes_arr != list(range(num_classes)):
        return model

    # Rewire downstream consumer of afe_out to directly consume argmax_out
    for node in nodes:
        for i, inp in enumerate(node.input):
            if inp == afe_out:
                node.input[i] = argmax_out

    del model.graph.node[afe_idx]
    # Remove unused classes initializer and ai.onnx.ml opset import
    for i in range(len(model.graph.initializer) - 1, -1, -1):
        if model.graph.initializer[i].name == classes_name:
            del model.graph.initializer[i]
    for i in range(len(model.opset_import) - 1, -1, -1):
        if model.opset_import[i].domain == "ai.onnx.ml":
            del model.opset_import[i]
    return model


def compute_eval_block(
    rows: list[dict],
    y_true: np.ndarray,
    probs: np.ndarray,
    classes: list[str],
    include_errors: bool = True,
) -> dict:
    y_pred = np.argmax(probs, axis=1)
    safe_idx = classes.index("safe_legit")

    acc_6 = float(accuracy_score(y_true, y_pred))
    macro_f1_6 = float(f1_score(y_true, y_pred, average="macro"))

    true_scam = y_true != safe_idx
    pred_scam = y_pred != safe_idx
    bin_acc = float(accuracy_score(true_scam, pred_scam))
    bin_f1 = float(f1_score(true_scam, pred_scam))

    legit_mask = ~true_scam
    fpr_legit = float(np.mean(pred_scam[legit_mask])) if np.any(legit_mask) else 0.0
    evasion_rate = float(np.mean(~pred_scam[true_scam])) if np.any(true_scam) else 0.0

    report = classification_report(
        y_true,
        y_pred,
        labels=list(range(len(classes))),
        target_names=classes,
        output_dict=True,
        zero_division=0,
    )
    per_class = {
        cls: {
            "precision": round(float(report[cls]["precision"]), 4),
            "recall": round(float(report[cls]["recall"]), 4),
            "f1": round(float(report[cls]["f1-score"]), 4),
            "support": int(report[cls]["support"]),
        }
        for cls in classes
    }

    cm = confusion_matrix(y_true, y_pred, labels=list(range(len(classes)))).tolist()

    errors = []
    if include_errors:
        for i, row in enumerate(rows):
            if int(y_pred[i]) != int(y_true[i]):
                scam_risk = float(1.0 - probs[i, safe_idx])
                errors.append(
                    {
                        "id": row["id"],
                        "true_label": classes[int(y_true[i])],
                        "pred_label": classes[int(y_pred[i])],
                        "scam_risk": round(scam_risk, 4),
                        "text": row["text"],
                    }
                )

    return {
        "count": len(rows),
        "accuracy_6class": round(acc_6, 4),
        "macro_f1_6class": round(macro_f1_6, 4),
        "binary_scam_accuracy": round(bin_acc, 4),
        "binary_scam_f1": round(bin_f1, 4),
        "false_positive_rate_legit": round(fpr_legit, 4),
        "evasion_rate_m0": round(evasion_rate, 4),
        "per_class": per_class,
        "confusion_matrix": cm,
        "error_count": len(errors),
        "sample_errors": errors[:15],
    }


def main() -> None:
    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    EVAL_DIR.mkdir(parents=True, exist_ok=True)

    train_rows = load_jsonl(DATA_DIR / "train.jsonl")
    test_rows = load_jsonl(DATA_DIR / "test.jsonl")
    wild_rows = json.loads((DATA_DIR / "wild_eval.json").read_text(encoding="utf-8"))

    label_to_idx = {cls: i for i, cls in enumerate(CLASSES)}
    safe_idx = label_to_idx["safe_legit"]

    print(f"Vectorizing {len(train_rows)} train, {len(test_rows)} test, {len(wild_rows)} wild messages...")
    X_train = featurize_batch([r["text"] for r in train_rows])
    y_train = np.array([label_to_idx[r["label"]] for r in train_rows], dtype=np.int64)

    X_test = featurize_batch([r["text"] for r in test_rows])
    y_test = np.array([label_to_idx[r["label"]] for r in test_rows], dtype=np.int64)

    X_wild = featurize_batch([r["text"] for r in wild_rows])
    y_wild = np.array([label_to_idx[r["label"]] for r in wild_rows], dtype=np.int64)

    # Oversample safe_legit 4x during training so Safe vs Scam (3200 vs 4000) is balanced
    # instead of 1:5 skewed toward scam classes.
    safe_mask = y_train == safe_idx
    X_fit = np.vstack([X_train] + [X_train[safe_mask]] * 3)
    y_fit = np.concatenate([y_train] + [y_train[safe_mask]] * 3)
    rng = np.random.default_rng(42)
    perm = rng.permutation(len(y_fit))
    X_fit = X_fit[perm]
    y_fit = y_fit[perm]

    clf = MLPClassifier(
        hidden_layer_sizes=(64,),
        activation="relu",
        alpha=0.1,
        learning_rate_init=0.002,
        max_iter=45,
        tol=1e-3,
        early_stopping=False,
        random_state=42,
    )
    print(f"Training MLPClassifier on {len(y_fit)} balanced samples...")
    clf.fit(X_fit, y_fit)
    print(f"Finished training in {clf.n_iter_} iterations (loss={clf.loss_:.4f})")

    initial_types = [("float_input", FloatTensorType([None, HASH_DIM]))]
    options = {id(clf): {"zipmap": False}}
    onnx_model = convert_sklearn(
        clf,
        initial_types=initial_types,
        options=options,
        target_opset=15,
    )
    onnx_model = strip_identity_array_feature_extractor(onnx_model, len(CLASSES))
    onnx.checker.check_model(onnx_model)

    onnx_path = MODEL_DIR / "scam_detector.onnx"
    onnx_path.write_bytes(onnx_model.SerializeToString())

    ops = sorted({f"{n.domain or 'ai.onnx'}:{n.op_type}" for n in onnx_model.graph.node})
    print("Exported ONNX ops:", ops)

    sess = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    input_name = sess.get_inputs()[0].name
    output_names = [o.name for o in sess.get_outputs()]

    max_prob_diff = 0.0
    for bs in (1, 8, 32):
        sk_p = clf.predict_proba(X_test[:bs]).astype(np.float32)
        ort_l, ort_p = sess.run(None, {input_name: X_test[:bs]})
        assert ort_p.shape == (bs, len(CLASSES)), f"Unexpected batch shape for bs={bs}: {ort_p.shape}"
        assert np.array_equal(ort_l, clf.predict(X_test[:bs])), f"Label mismatch at bs={bs}"
        max_prob_diff = max(max_prob_diff, float(np.max(np.abs(sk_p - ort_p))))

    test_ort_labels, test_ort_probs = sess.run(None, {input_name: X_test})
    wild_ort_labels, wild_ort_probs = sess.run(None, {input_name: X_wild})
    max_prob_diff = max(
        max_prob_diff,
        float(np.max(np.abs(clf.predict_proba(X_test).astype(np.float32) - test_ort_probs))),
        float(np.max(np.abs(clf.predict_proba(X_wild).astype(np.float32) - wild_ort_probs))),
    )
    print(f"sklearn vs ONNX max prob diff: {max_prob_diff:.2e}")
    assert max_prob_diff < 1e-4, f"ONNX parity error too large: {max_prob_diff}"

    test_eval = compute_eval_block(test_rows, y_test, test_ort_probs, CLASSES)
    wild_eval = compute_eval_block(wild_rows, y_wild, wild_ort_probs, CLASSES)

    meta = {
        "model_file": "scam_detector.onnx",
        "model_type": "MLPClassifier",
        "hidden_layer_sizes": [64],
        "alpha": 0.1,
        "safe_oversample_factor": 4,
        "input_dim": HASH_DIM,
        "input_name": input_name,
        "label_output_name": output_names[0],
        "prob_output_name": output_names[1],
        "classes": CLASSES,
        "safe_class_index": safe_idx,
        "onnx_bytes": onnx_path.stat().st_size,
        "onnx_ops": ops,
    }
    (MODEL_DIR / "model_meta.json").write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")

    results = {
        "model": meta,
        "sklearn_vs_onnx_max_prob_diff": float(f"{max_prob_diff:.3e}"),
        "dataset": json.loads((DATA_DIR / "summary.json").read_text(encoding="utf-8")),
        "unseen_template_test": test_eval,
        "wild_eval": wild_eval,
        "evasion_by_mutation": {
            "m_0.0_unseen_test": test_eval["evasion_rate_m0"],
            "m_0.0_wild_eval": wild_eval["evasion_rate_m0"],
            "note": "Evasion sweep at m = 0, 0.5, 1.0 will be populated in P4 once the mutation engine is built.",
        },
    }
    (EVAL_DIR / "results.json").write_text(
        json.dumps(results, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )

    print("\n=== Unseen-Template Test (n=1200) ===")
    print(
        f"6-class Acc: {test_eval['accuracy_6class']:.4f} | "
        f"Macro-F1: {test_eval['macro_f1_6class']:.4f} | "
        f"Binary Acc: {test_eval['binary_scam_accuracy']:.4f} | "
        f"Legit FPR: {test_eval['false_positive_rate_legit']:.4f} | "
        f"Scam Evasion (m=0): {test_eval['evasion_rate_m0']:.4f}"
    )
    print("\n=== Hand-Written Wild Eval (n=60) ===")
    print(
        f"6-class Acc: {wild_eval['accuracy_6class']:.4f} | "
        f"Macro-F1: {wild_eval['macro_f1_6class']:.4f} | "
        f"Binary Acc: {wild_eval['binary_scam_accuracy']:.4f} | "
        f"Legit FPR: {wild_eval['false_positive_rate_legit']:.4f} | "
        f"Scam Evasion (m=0): {wild_eval['evasion_rate_m0']:.4f}"
    )


if __name__ == "__main__":
    main()
