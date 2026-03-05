"""Semantic importance map generator.

This module returns an importance map that can be used to weight
latents or features. It supports two calling styles:
- forward(w, entropy=None): compute a fallback importance from the input tensor `w`.
- forward(w, entropy, threshold=...): derive a binary mask from `entropy`.

The returned tensor is broadcastable across the channel dimension (shape [B,1,H,W]
or [B,C,H,W]) so it can be used with existing decoder code which divides by
importance (broadcasting will apply across channels).
"""
import torch
import torch.nn as nn
import torch.nn.functional as F


class SemanticImportance(nn.Module):
    def __init__(self):
        super().__init__()

    def forward(self, w, entropy=None, threshold: float = 0.5):
        """Return an importance map.

        Args:
            w: input tensor (e.g., image or feature map) with shape [B,C,H,W].
            entropy: optional entropy map; if provided a binary mask is produced
                by thresholding it and applied to `w`.
            threshold: threshold for entropy when entropy is provided.

        Returns:
            importance: tensor broadcastable to `w` (shape [B,1,H,W] or [B,C,H,W]).
        """
        if entropy is not None:
            # If an entropy map is supplied, use it to create a soft mask
            try:
                mask = (entropy > threshold).float()
            except Exception:
                # Fallback: if entropy shape doesn't match, compute a simple map
                entropy = entropy.mean(dim=1, keepdim=True)
                mask = (entropy > threshold).float()
            # Apply mask to w by returning the mask itself (broadcasting expected)
            return mask

        # Fallback behavior: compute a simple importance from the magnitude of w
        # Reduce across channels to produce a spatial importance map
        mag = torch.mean(torch.abs(w), dim=1, keepdim=True)
        # Normalize to 0..1 to avoid division by tiny values later
        max_val = mag.amax(dim=(2, 3), keepdim=True)
        max_val = torch.where(max_val <= 0, torch.tensor(1.0, device=max_val.device), max_val)
        importance = mag / max_val
        return importance