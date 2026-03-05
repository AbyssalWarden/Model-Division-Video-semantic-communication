# modules/jscc_decoder.py
import torch                    
import torch.nn as nn
import torch.nn.functional as F

class JSCCDecoder(nn.Module):
    def __init__(self):
        super().__init__()
        def block():
            return nn.Sequential(
                nn.ConvTranspose2d(128, 128, 3, stride=2, padding=1, output_padding=1), nn.ReLU(),
                nn.Conv2d(128, 128, 3, padding=1), nn.ReLU(),
                nn.Conv2d(128, 128, 3, padding=1), nn.ReLU(),
                nn.Conv2d(128, 128, 3, padding=1), nn.ReLU()
            )
        self.block1 = nn.ConvTranspose2d(256, 128, 3, padding=1)
        self.block2 = block()
        self.block3 = block()

    def forward(self, s_noisy, importance):
        x = self.block1(s_noisy) / (importance + 1e-6)
        x = self.block2(x)
        return self.block3(x)