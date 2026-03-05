import torch.nn as nn
import torch.nn.functional as F

class LatentTransformer(nn.Module):
    def __init__(self):
        super().__init__()
        self.conv1 = nn.Conv2d(3, 128, kernel_size=5, padding=2)
        self.res1 = nn.Sequential(
            nn.Conv2d(128, 128, 3, padding=1), nn.ReLU(),
            nn.Conv2d(128, 128, 3, padding=1), nn.ReLU()
        )
        self.res2 = self.res1
        self.res3 = self.res1
        self.down = nn.Conv2d(128, 128, 3, stride=16, padding=1)  # Matches paper downsampling

    def forward(self, x):
        x = F.relu(self.conv1(x))
        x = x + self.res1(x)
        x = x + self.res2(x)
        x = x + self.res3(x)
        return self.down(x)  # [1,128,16,16]