"""Unified training harness for MDVSC modules (excluding frame_converter).

Usage examples:

    python train_modules.py --data-dir data/train_images --train-modules latent_transformer jscc_encoder \
        --epochs 5 --batch-size 4 --lr 1e-4

By default all modules are frozen. Pass the module names you want to fine-tune via
`--train-modules`. Checkpoints are written to `checkpoints/mdvsc_epoch_<n>.pt`.
"""
from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
from typing import Dict, Iterable, List

import torch
import torch.nn as nn
import torch.nn.functional as F
from torch.utils.data import DataLoader
from torchvision import datasets, transforms

from modules.latent_transformer import LatentTransformer
from modules.jscc_encoder import JSCCEncoder
from modules.common_feature_extractor import CommonFeatureExtractor
from modules.entropy_model import EntropyModel
from modules.semantic_importance import SemanticImportance
from modules.jscc_decoder import JSCCDecoder
from modules.latent_inversion import LatentInversion

DEVICE = torch.device("cuda" if torch.cuda.is_available() else "cpu")

TRAINABLE_MODULES = {
    "latent_transformer": LatentTransformer,
    "jscc_encoder": JSCCEncoder,
    "common_feature_extractor": CommonFeatureExtractor,
    "entropy_model": EntropyModel,
    "semantic_importance": SemanticImportance,
    "jscc_decoder": JSCCDecoder,
    "latent_inversion": LatentInversion,
}


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Train MDVSC modules")
    parser.add_argument("--data-dir", type=Path, default=Path("data/train_images"),
                        help="Root directory with images (ImageFolder layout)")
    parser.add_argument("--epochs", type=int, default=1, help="Number of epochs")
    parser.add_argument("--batch-size", type=int, default=2, help="Batch size")
    parser.add_argument("--lr", type=float, default=1e-4, help="Learning rate")
    parser.add_argument("--train-modules", nargs="*", default=list(TRAINABLE_MODULES.keys()),
                        help="List of module names to fine-tune")
    parser.add_argument("--checkpoint-dir", type=Path, default=Path("checkpoints"),
                        help="Directory to save checkpoints")
    parser.add_argument("--num-workers", type=int, default=4, help="Dataloader workers")
    parser.add_argument("--log-interval", type=int, default=10, help="Batch logging interval")
    return parser.parse_args()


def build_dataloader(data_dir: Path, batch_size: int, num_workers: int) -> DataLoader:
    if not data_dir.exists():
        raise FileNotFoundError(f"Dataset path not found: {data_dir}")
    transform = transforms.Compose([
        transforms.Resize((256, 256)),
        transforms.ToTensor(),
    ])
    dataset = datasets.ImageFolder(str(data_dir), transform=transform)
    if len(dataset) == 0:
        raise RuntimeError(f"No images found in {data_dir}. Ensure ImageFolder layout with subdirectories.")
    return DataLoader(dataset, batch_size=batch_size, shuffle=True,
                      num_workers=num_workers, pin_memory=True)


def instantiate_modules() -> Dict[str, nn.Module]:
    instances: Dict[str, nn.Module] = {}
    for name, cls in TRAINABLE_MODULES.items():
        instances[name] = cls().to(DEVICE)
    return instances


def set_trainable_flags(modules: Dict[str, nn.Module], train_list: Iterable[str]) -> List[str]:
    trainable = set(train_list)
    unknown = trainable.difference(TRAINABLE_MODULES.keys())
    if unknown:
        raise ValueError(f"Unknown module names: {sorted(unknown)}")
    for name, module in modules.items():
        requires = name in trainable
        for param in module.parameters():
            param.requires_grad = requires
        module.train(requires)
    return sorted(trainable)


def collect_trainable_parameters(modules: Dict[str, nn.Module]) -> List[nn.Parameter]:
    params: List[nn.Parameter] = []
    for module in modules.values():
        params.extend([p for p in module.parameters() if p.requires_grad])
    if not params:
        raise RuntimeError("No parameters selected for training. Use --train-modules to enable modules.")
    return params


def forward_pipeline(modules: Dict[str, nn.Module], batch: torch.Tensor) -> torch.Tensor:
    latent_tf = modules["latent_transformer"]
    jscc_enc = modules["jscc_encoder"]
    cfe = modules["common_feature_extractor"]
    entropy_model = modules["entropy_model"]
    semantic_importance = modules["semantic_importance"]
    jscc_dec = modules["jscc_decoder"]
    latent_inv = modules["latent_inversion"]

    Lg = latent_tf(batch)
    Yg = jscc_enc(Lg)
    _, _, _ = cfe(Yg)  # Common/individual outputs not needed for basic trainer
    em = entropy_model(Yg)
    importance = semantic_importance(Yg, em)
    Sg = F.normalize(Yg * (importance + 1e-6), p=2, dim=1)
    Sg_noisy = Sg + torch.randn_like(Sg) * 0.05
    Y_hat = jscc_dec(Sg_noisy, importance)
    x_hat = latent_inv(Y_hat)
    return x_hat


def save_checkpoint(modules: Dict[str, nn.Module], checkpoint_dir: Path, epoch: int, meta: dict) -> None:
    checkpoint_dir.mkdir(parents=True, exist_ok=True)
    state = {
        "epoch": epoch,
        "meta": meta,
        "modules": {name: module.state_dict() for name, module in modules.items()}
    }
    ckpt_path = checkpoint_dir / f"mdvsc_epoch_{epoch:03d}.pt"
    torch.save(state, ckpt_path)
    with open(checkpoint_dir / "last_checkpoint.json", "w", encoding="utf-8") as fh:
        json.dump({"path": str(ckpt_path)}, fh, indent=2)


def train() -> None:
    args = parse_args()
    dataloader = build_dataloader(args.data_dir, args.batch_size, args.num_workers)
    modules = instantiate_modules()
    trainable_modules = set_trainable_flags(modules, args.train_modules)
    optimizer = torch.optim.Adam(collect_trainable_parameters(modules), lr=args.lr)

    print(f"Training modules: {trainable_modules}")
    print(f"Dataset size: {len(dataloader.dataset)} samples")
    print(f"Device: {DEVICE}")

    global_step = 0
    for epoch in range(1, args.epochs + 1):
        running_loss = 0.0
        for batch_idx, (images, _) in enumerate(dataloader, start=1):
            images = images.to(DEVICE)
            optimizer.zero_grad(set_to_none=True)
            recon = forward_pipeline(modules, images)
            loss = F.mse_loss(recon, images)
            loss.backward()
            optimizer.step()

            running_loss += loss.item()
            global_step += 1

            if batch_idx % args.log_interval == 0:
                avg_loss = running_loss / args.log_interval
                print(f"Epoch {epoch} [{batch_idx}/{len(dataloader)}] - Loss: {avg_loss:.4f}")
                running_loss = 0.0

        meta = {
            "train_modules": trainable_modules,
            "epochs_completed": epoch,
            "global_steps": global_step,
            "loss": loss.item(),
        }
        save_checkpoint(modules, args.checkpoint_dir, epoch, meta)
        print(f"Epoch {epoch} complete. Checkpoint saved.")

    print("Training finished.")


if __name__ == "__main__":
    train()
