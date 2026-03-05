# modules/latent_inversion.py
import torch                    
import torch.nn as nn
import torch.nn.functional as F

class LatentInversion(nn.Module):
    def __init__(self):
        super().__init__()
        self.up = nn.ConvTranspose2d(128, 128, 3, stride=16, padding=1, output_padding=15)
        self.res1 = nn.Sequential(
            nn.Conv2d(128, 128, 3, padding=1), nn.ReLU(),
            nn.Conv2d(128, 128, 3, padding=1), nn.ReLU()
        )
        self.res2 = self.res1
        self.res3 = self.res1
        self.conv_out = nn.Conv2d(128, 3, 5, padding=2)

    def forward(self, y_hat):
        x = self.up(y_hat)
        x = x + self.res1(x)
        x = x + self.res2(x)
        x = x + self.res3(x)
        x = self.conv_out(x)
        x = torch.tanh(x)                    
        return x.clamp(min=0.0, max=1.0)     