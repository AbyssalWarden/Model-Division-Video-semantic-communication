# modules/common_feature_extractor.py
import torch
import torch.nn as nn
import torch.nn.functional as F


class CommonFeatureExtractor(nn.Module):
    """
    Trainable GOP-level Common Feature Extractor
    Based on CIVC (CVPR 2022) + improvements from DCVC-FM & practice.
    """
    def __init__(self, channels=256, depth=3):
        super().__init__()
        self.channels = channels
        self.depth = depth

        # --- Learnable refinement blocks ---
        layers = []
        for i in range(depth):
            conv = nn.Conv2d(channels, channels, 3, padding=1, bias=True)
            # He initialization (important for deep residual blocks)
            nn.init.kaiming_normal_(conv.weight, mode='fan_out', nonlinearity='relu')
            if conv.bias is not None:
                nn.init.constant_(conv.bias, 0)
            layers.append(conv)
            layers.append(nn.ReLU(inplace=True))
        self.refine_blocks = nn.Sequential(*layers)

        # Optional: learnable scaling of the mean prior (helps a lot!)
        self.prior_scale = nn.Parameter(torch.ones(1, channels, 1, 1))

        # Optional: small head to predict per-channel importance (used in loss)
        self.importance_head = nn.Conv2d(channels, channels, 1)

    def forward(self, y_gop):
        """
        Args:
            y_gop: Tensor [B, C, H, W]  (B = GOP size, usually 8–16)
        Returns:
            common:     [1, C, H, W]
            individual: [B, C, H, W]
            importance: [1, C, H, W]  (optional auxiliary output)
        """
        B, C, H, W = y_gop.shape

        # 1. Statistical prior: temporal mean (very strong baseline)
        prior = y_gop.mean(dim=0, keepdim=True)  # [1, C, H, W]
        prior = prior * self.prior_scale  # Learnable scaling

        # 2. Refine with deep residual convs + skip connection from prior
        x = y_gop
        refined = self.refine_blocks(x)          # [B, C, H, W]
        refined = refined.mean(dim=0, keepdim=True)  # Force single common map

        # Residual connection: refined features + prior
        common = refined + prior

        # 3. Extract individual residuals
        individual = y_gop - common.repeat(B, 1, 1, 1)

        # 4. Optional: predict importance map (used in rate allocation)
        importance = torch.sigmoid(self.importance_head(common))

        return common, individual, importance