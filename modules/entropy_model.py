# modules/entropy_model.py
import torch                  
import torch.nn as nn
import torch.nn.functional as F

class EntropyModel(nn.Module):
    def __init__(self):
        super().__init__()
        self.hyper_enc = nn.Sequential(
            nn.Conv2d(256, 128, 3, stride=2, padding=1), nn.ReLU(),
            nn.Conv2d(128, 64, 3, stride=2, padding=1), nn.ReLU()
        )
        self.hyper_dec = nn.Sequential(
            nn.ConvTranspose2d(64, 128, 3, stride=2, padding=1, output_padding=1), nn.ReLU(),
            nn.ConvTranspose2d(128, 256, 3, stride=2, padding=1, output_padding=1), nn.ReLU()
        )

    def forward(self, w):
        side_info = self.hyper_enc(w)  # Compress to side info
        variance = F.softplus(self.hyper_dec(side_info)) + 1e-6  # Variance for Gaussian
        entropy = torch.log(variance) + 1.0  # Approx entropy (paper uses for importance)
        return entropy  # [B,256,H,W]