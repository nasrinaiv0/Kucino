"""Generate seamless material maps from compact, deterministic height fields."""

import numpy as np
from studio import TAU, Finish, mix, unit, vec


class Field:
    def __init__(self, width=256, height=None, seed=0):
        self.rng = np.random.default_rng(seed)
        self.x, self.y = np.meshgrid(
            (np.arange(width) + 0.5) / width,
            (np.arange(height or width) + 0.5) / (height or width),
        )

    def noise(self, nx, ny=None, x=None, y=None):
        """Tileable cubic-interpolated random lattice with unit standard deviation."""
        ny = ny or nx
        x = (self.x if x is None else x) * nx
        y = (self.y if y is None else y) * ny
        a, b = np.floor(x).astype(int), np.floor(y).astype(int)
        s, t = x - a, y - b
        s, t = s * s * (3 - 2 * s), t * t * (3 - 2 * t)
        field = self.rng.normal(0, 1.35, (ny, nx))
        return (1 - t) * ((1 - s) * field[b % ny, a % nx] + s * field[b % ny, (a + 1) % nx]) + t * (
            (1 - s) * field[(b + 1) % ny, a % nx] + s * field[(b + 1) % ny, (a + 1) % nx]
        )

    def fbm(self, scale=4, layers=5, stretch=1):
        return sum(
            self.noise(scale * 2**i, max(1, round(scale * 2**i * stretch))) * 0.56**i
            for i in range(layers)
        )

    def pores(self, nx, ny, sigma, jitter=0.25):
        """Jittered lattice of small dimples. Offset alternating rows."""
        y = self.y * ny
        x = self.x * nx + 0.5 * (np.floor(y) % 2)
        offset = self.rng.uniform(-jitter, jitter, (ny, nx, 2))
        dx, dy = np.moveaxis(offset[np.floor(y).astype(int), np.floor(x).astype(int) % nx], -1, 0)
        d = (x % 1 - 0.5 + dx) ** 2 + (y % 1 - 0.5 + dy) ** 2
        return np.exp(-d / (2 * sigma**2))

    def grit(self):
        return self.rng.normal(0, 1, self.x.shape)


def maps(name, albedo, height, rough):
    """Encode a tangent-space normal and, when varying, a green roughness channel."""
    dx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * 0.5
    dy = np.gradient(height, axis=0)
    normal = unit(vec(-dx, -dy, 1)) * 127.5 + 127.5
    if np.ndim(rough):
        return Finish(name, 1, albedo, normal, vec(1, np.clip(rough, 0.08, 1), 0) * 255)
    return Finish(name, rough, albedo, normal)


def ceramic():
    f = Field(384, 160, seed=4)
    cloud, grit = f.fbm(6, 4, 0.45), f.grit()
    freckle = np.maximum(0, f.noise(135, 54) - 2.6)
    height = 0.14 * cloud + 0.025 * grit - 0.32 * freckle + 0.025 * np.sin(f.y * TAU * 26)
    albedo = mix("8f654a", "fffdf8", 0.96 + 0.017 * cloud + 0.018 * grit - freckle * 1.1)
    # Ease detail out near the poles so the foot and bottom well stay clean.
    edge = np.clip((np.minimum(f.y, 1 - f.y) - 0.053) * 12, 0, 1)
    return maps("porcelain", mix("fbf7ee", albedo, edge), height * edge, 0.28)


def rind(name="rind", rough=0.43, strength=1, stretch=1, seed=1):
    f = Field(256, seed=seed)
    cloud, grit = f.fbm(4, 5, stretch), f.grit()
    pigment = 0.93 + (0.023 * cloud + 0.012 * grit) * strength
    normal = strength * (0.17 * cloud + 0.03 * grit)
    return maps(name, vec(pigment, pigment, pigment) * 255, normal, rough)


def fibre(name="fibre", rough=0.42, strength=1, seed=7):
    f = Field(256, seed=seed)
    cloud, grit = f.fbm(6, 4, 0.4), f.grit()
    x = f.x + 0.0035 * cloud
    streak = f.noise(60, 4, x=x) + 0.7 * f.noise(112, 9, x=x)
    pigment = 0.94 + (0.018 * cloud + 0.016 * streak + 0.014 * grit) * strength
    normal = strength * (0.1 * cloud + 0.05 * streak + 0.02 * grit)
    return maps(name, vec(pigment, pigment, pigment) * 255, normal, rough)
