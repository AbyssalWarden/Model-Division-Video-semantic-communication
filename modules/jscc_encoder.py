import torch.nn as nn
import torch.nn.functional as F

class JSCCEncoder(nn.Module):
    def __init__(self):
        super().__init__()
        def block():
            return nn.Sequential(
                nn.Conv2d(128, 128, 3, stride=2, padding=1), nn.ReLU(),
                nn.Conv2d(128, 128, 3, padding=1), nn.ReLU(),
                nn.Conv2d(128, 128, 3, padding=1), nn.ReLU(),
                nn.Conv2d(128, 128, 3, padding=1), nn.ReLU()
            )
        self.block1 = block()
        self.block2 = block()
        self.block3 = nn.Conv2d(128, 256, 3, padding=1)  # Final to 256 channels

    def forward(self, x):
        x = self.block1(x)
        x = self.block2(x)
        return self.block3(x)  