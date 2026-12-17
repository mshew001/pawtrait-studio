#!/usr/bin/env python3
"""Check the shipped linear ONNX head against the published formula.

No images and no competition data. Run from the repo root:

    python training/smoke_test.py
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import onnxruntime as ort

ROOT = Path(__file__).resolve().parents[1]
SPEC_PATH = ROOT / "public" / "models" / "appeal-v0.json"
MODEL_PATH = ROOT / "public" / "models" / "appeal-linear-v0.onnx"


def formula(values: np.ndarray, mask: np.ndarray, weights: np.ndarray) -> float:
    use = (mask >= 0.5).astype(np.float32)
    numerator = float(np.sum(values * weights * use))
    denominator = float(np.sum(weights * use))
    if denominator <= 1e-8:
        return 0.0
    return 100.0 * numerator / denominator


def main() -> None:
    spec = json.loads(SPEC_PATH.read_text())
    weights = np.array(spec["weights"], dtype=np.float32)
    if list(spec["featureOrder"]) != [
        "sharpness",
        "exposure",
        "contrast",
        "color",
        "size",
        "centering",
        "eyes",
        "background",
    ]:
        raise SystemExit("feature order in appeal-v0.json does not match the app")
    if abs(float(weights.sum()) - 1.0) > 1e-6:
        raise SystemExit(f"weights sum to {weights.sum()}, expected 1")

    session = ort.InferenceSession(str(MODEL_PATH), providers=["CPUExecutionProvider"])
    cases = [
        (np.ones(8, dtype=np.float32), np.ones(8, dtype=np.float32)),
        (np.array([0.8, 0.6, 0.55, 0.4, 0.7, 0.5, 0.3, 0.9], dtype=np.float32), np.ones(8, dtype=np.float32)),
        (np.full(8, 0.8, dtype=np.float32), np.array([0, 0, 1, 1, 1, 1, 1, 1], dtype=np.float32)),
        (np.ones(8, dtype=np.float32), np.zeros(8, dtype=np.float32)),
    ]
    for values, mask in cases:
        expected = formula(values, mask, weights)
        result = session.run(
            ["score"],
            {"features": values.reshape(1, 8), "mask": mask.reshape(1, 8)},
        )[0]
        got = float(result.reshape(-1)[0])
        if abs(got - expected) > 1e-4:
            raise SystemExit(f"ONNX {got} != formula {expected}")
        print(f"ok  score={got:.5f}")
    print("linear ONNX matches the formula")


if __name__ == "__main__":
    main()
