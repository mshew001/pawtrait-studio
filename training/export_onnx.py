#!/usr/bin/env python3
"""Build the shipped linear ONNX head from public/models/appeal-v0.json.

The graph is:

    score = 100 * sum(features * weights * mask) / sum(weights * mask)

Low-confidence features are masked to 0 by the app before this runs, and the
remaining weights are renormalized. Replacing `weights` is how a later
Pawpularity fit drops in without changing the app.
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import onnx
from onnx import TensorProto, helper, numpy_helper

ROOT = Path(__file__).resolve().parents[1]
SPEC_PATH = ROOT / "public" / "models" / "appeal-v0.json"
OUT_PATH = ROOT / "public" / "models" / "appeal-linear-v0.onnx"


def build(spec: dict) -> onnx.ModelProto:
    weights = np.array(spec["weights"], dtype=np.float32)
    if weights.shape != (8,):
        raise SystemExit(f"expected 8 weights, got {weights.shape}")
    features = helper.make_tensor_value_info("features", TensorProto.FLOAT, [1, 8])
    mask = helper.make_tensor_value_info("mask", TensorProto.FLOAT, [1, 8])
    score = helper.make_tensor_value_info("score", TensorProto.FLOAT, [1, 1])
    initializers = [
        numpy_helper.from_array(weights, name="weights"),
        numpy_helper.from_array(np.array([1], dtype=np.int64), name="axes"),
        numpy_helper.from_array(np.array([1e-6], dtype=np.float32), name="eps"),
        numpy_helper.from_array(np.array([100.0], dtype=np.float32), name="hundred"),
    ]
    nodes = [
        helper.make_node("Mul", ["features", "weights"], ["weighted"]),
        helper.make_node("Mul", ["weighted", "mask"], ["masked"]),
        helper.make_node("ReduceSum", ["masked", "axes"], ["numerator"], keepdims=1),
        helper.make_node("Mul", ["weights", "mask"], ["wmask"]),
        helper.make_node("ReduceSum", ["wmask", "axes"], ["denominator"], keepdims=1),
        helper.make_node("Max", ["denominator", "eps"], ["den_safe"]),
        helper.make_node("Div", ["numerator", "den_safe"], ["ratio"]),
        helper.make_node("Mul", ["ratio", "hundred"], ["score"]),
    ]
    graph = helper.make_graph(nodes, "appeal-linear-v0", [features, mask], [score], initializers)
    model = helper.make_model(graph, opset_imports=[helper.make_opsetid("", 17)])
    model.ir_version = 8
    model.doc_string = spec["description"]
    meta = model.metadata_props.add()
    meta.key = "model_id"
    meta.value = spec["id"]
    meta = model.metadata_props.add()
    meta.key = "feature_order"
    meta.value = ",".join(spec["featureOrder"])
    onnx.checker.check_model(model)
    return model


def main() -> None:
    spec = json.loads(SPEC_PATH.read_text())
    model = build(spec)
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    onnx.save(model, OUT_PATH)
    print(f"wrote {OUT_PATH} ({OUT_PATH.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
