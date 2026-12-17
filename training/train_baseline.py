#!/usr/bin/env python3
"""Pawpularity baselines for a later Kaggle notebook.

This script does not download competition data and does not touch the shipped
weights in public/models. Point it at train.csv once you have the Pawpularity
files on disk.

    python training/train_baseline.py --train /path/to/train.csv

It reports, on a holdout split:

  * mean baseline RMSE
  * flags-only linear RMSE and Spearman
  * the same metrics are what the image model has to beat

A refit of the eight classical weights is not done here. Those measurements
are defined in src/model/features.ts, and a Python copy would drift. See
training/README.md before replacing appeal-v0.json.
"""

from __future__ import annotations

import argparse
import csv
from pathlib import Path

import numpy as np

FLAGS = [
    "Subject Focus",
    "Eyes",
    "Face",
    "Near",
    "Action",
    "Accessory",
    "Group",
    "Collage",
    "Human",
    "Occlusion",
    "Info",
    "Blur",
]


def rmse(pred: np.ndarray, target: np.ndarray) -> float:
    return float(np.sqrt(np.mean((pred - target) ** 2)))


def spearman(pred: np.ndarray, target: np.ndarray) -> float:
    def rank(values: np.ndarray) -> np.ndarray:
        order = np.argsort(values)
        ranks = np.empty(len(values), dtype=np.float64)
        ranks[order] = np.arange(len(values))
        return ranks

    if len(pred) < 3:
        return float("nan")
    rp = rank(pred)
    rt = rank(target)
    rp = rp - rp.mean()
    rt = rt - rt.mean()
    denom = float(np.sqrt(np.sum(rp**2) * np.sum(rt**2)))
    if denom == 0:
        return float("nan")
    return float(np.sum(rp * rt) / denom)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--train", type=Path, default=None, help="Pawpularity train.csv")
    parser.add_argument("--seed", type=int, default=7)
    args = parser.parse_args()
    if args.train is None or not args.train.is_file():
        print("No train.csv yet. This demo does not download PetFinder data.")
        print("When the file is on disk, rerun with --train path/to/train.csv.")
        print("Running the shipped ONNX smoke check.")
        from smoke_test import main as smoke

        smoke()
        return

    from sklearn.linear_model import LinearRegression

    with args.train.open(newline="") as handle:
        rows = list(csv.DictReader(handle))
    if not rows:
        raise SystemExit("train.csv has no rows")
    missing = [name for name in FLAGS + ["Pawpularity"] if name not in rows[0]]
    if missing:
        raise SystemExit(f"train.csv is missing columns: {missing}")
    x = np.array([[float(row[name]) for name in FLAGS] for row in rows], dtype=np.float64)
    y = np.array([float(row["Pawpularity"]) for row in rows], dtype=np.float64)
    rng = np.random.default_rng(args.seed)
    order = rng.permutation(len(y))
    cut = int(len(y) * 0.8)
    train_idx, hold_idx = order[:cut], order[cut:]
    mean = float(y[train_idx].mean())
    model = LinearRegression()
    model.fit(x[train_idx], y[train_idx])
    pred = model.predict(x[hold_idx])
    target = y[hold_idx]
    print(f"rows {len(y)}  holdout {len(hold_idx)}")
    print(f"mean baseline RMSE {rmse(np.full_like(target, mean), target):.3f}")
    print(f"flags-only linear RMSE {rmse(pred, target):.3f}")
    print(f"flags-only Spearman {spearman(pred, target):.3f}")
    print("These numbers are for this file and this split. They are not the demo score.")
    print("Shipped weights in public/models were not changed.")


if __name__ == "__main__":
    main()
