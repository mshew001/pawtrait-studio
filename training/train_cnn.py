#!/usr/bin/env python3
"""Optional MobileNetV3-small Pawpularity regressor for a Kaggle GPU notebook.

The demo does not need this script. It does not download ImageNet weights.
The default is random initialization (`--no-pretrained` is implied). Pass
`--pretrained` only on a machine where you accept torchvision's weight license,
and do not commit those weights.

Export contract, consumed by src/model/runtime.ts when the file is placed at
public/models/appeal-image.onnx (keep it under 25 MiB):

    input  name=image  float32  [1, 3, 224, 224]
           stretched to 224, ImageNet mean/std
    output name=score  float32  [1, 1]   values in 0..100
    optional name=flags float32 [1, 12]  Pawpularity flag order

    python training/train_cnn.py --train /path/to/train.csv --images /path/to/train
"""

from __future__ import annotations

import argparse
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "training" / "out" / "appeal-image.onnx"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--train", type=Path, default=None)
    parser.add_argument("--images", type=Path, default=None)
    parser.add_argument("--epochs", type=int, default=8)
    parser.add_argument("--batch", type=int, default=32)
    parser.add_argument("--pretrained", action="store_true", help="Download ImageNet weights. Off by default.")
    parser.add_argument("--export-only", action="store_true", help="Write an untrained graph so the contract can be inspected.")
    args = parser.parse_args()

    try:
        import torch
        import torch.nn as nn
        from torchvision.models import mobilenet_v3_small
    except ImportError:
        print("torch and torchvision are not installed. That is expected outside Kaggle.")
        print("The browser demo uses the classical ONNX head and does not need this script.")
        return

    weights = None
    if args.pretrained:
        from torchvision.models import MobileNet_V3_Small_Weights

        weights = MobileNet_V3_Small_Weights.IMAGENET1K_V1
        print("Loading ImageNet weights. Do not commit them. They are not part of the demo.")
    else:
        print("Random initialization. No ImageNet file will be downloaded.")

    backbone = mobilenet_v3_small(weights=weights)
    in_features = backbone.classifier[-1].in_features
    backbone.classifier[-1] = nn.Linear(in_features, 1)

    if args.export_only or args.train is None or args.images is None:
        if not args.export_only:
            print("No train.csv or image folder. Pass --train and --images on Kaggle to fit the model.")
        export(backbone, torch)
        return

    fit(backbone, torch, nn, args)
    export(backbone, torch)


def fit(backbone, torch, nn, args) -> None:
    from PIL import Image
    from torch.utils.data import DataLoader, Dataset
    import pandas as pd

    mean = torch.tensor([0.485, 0.456, 0.406]).view(3, 1, 1)
    std = torch.tensor([0.229, 0.224, 0.225]).view(3, 1, 1)

    class Pets(Dataset):
        def __init__(self, frame, folder: Path):
            self.frame = frame.reset_index(drop=True)
            self.folder = folder

        def __len__(self) -> int:
            return len(self.frame)

        def __getitem__(self, index: int):
            row = self.frame.iloc[index]
            path = self.folder / f"{row['Id']}.jpg"
            image = Image.open(path).convert("RGB").resize((224, 224), Image.BILINEAR)
            array = torch.from_numpy(
                __import__("numpy").asarray(image, dtype="float32").transpose(2, 0, 1) / 255.0
            )
            array = (array - mean) / std
            target = torch.tensor([float(row["Pawpularity"])], dtype=torch.float32)
            return array, target

    frame = pd.read_csv(args.train)
    if "Id" not in frame.columns or "Pawpularity" not in frame.columns:
        raise SystemExit("train.csv needs Id and Pawpularity columns")
    loader = DataLoader(Pets(frame, args.images), batch_size=args.batch, shuffle=True, num_workers=2)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    backbone.to(device)
    opt = torch.optim.Adam(backbone.parameters(), lr=1e-3)
    loss_fn = nn.MSELoss()
    backbone.train()
    for epoch in range(args.epochs):
        total = 0.0
        seen = 0
        for batch, target in loader:
            batch = batch.to(device)
            target = target.to(device)
            opt.zero_grad()
            pred = backbone(batch).view(-1, 1)
            loss = loss_fn(pred, target)
            loss.backward()
            opt.step()
            total += float(loss.item()) * len(batch)
            seen += len(batch)
        print(f"epoch {epoch + 1}  train MSE {total / max(seen, 1):.2f}")
    print("Training RMSE is not a holdout number. Split the CSV before you quote one.")


def export(backbone, torch) -> None:
    backbone.eval()
    backbone.cpu()
    dummy = torch.zeros(1, 3, 224, 224)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    torch.onnx.export(
        backbone,
        dummy,
        OUT,
        input_names=["image"],
        output_names=["score"],
        opset_version=17,
    )
    size = OUT.stat().st_size
    print(f"wrote {OUT} ({size} bytes)")
    if size > 25 * 1024 * 1024:
        print("This file is over 25 MiB. Quantize it before placing it in public/models.")
    else:
        print("Copy it to public/models/appeal-image.onnx to let the page prefer it.")
        print("The page still uses the classical crop. It does not treat the bars as this model's internals.")


if __name__ == "__main__":
    main()
