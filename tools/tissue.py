"""Turns photographed tissues into the tileable detail maps of src/flora/tissue/.

    python3 tools/tissue.py <folder with <name>-1.png>

Each map keeps the photograph's detail around middle grey (the shading of the whole picture and
its colour are divided out, so a specimen brings its own colour) and closes on itself on every side.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

SIZE, BLEND = 512, 96
NAMES = ["vein", "velvet", "skin", "bark", "paper", "thallus", "stone", "wax"]
source, out = Path(sys.argv[1]), Path(__file__).parent.parent / "src/flora/tissue"


def closed(a, axis):
    """Fades the last BLEND rows over the first ones, so the far edge meets the near one."""
    a = np.moveaxis(a, axis, 0)
    n = a.shape[0] - BLEND
    t = np.linspace(0, 1, BLEND)[:, None, None]
    t = t * t * (3 - 2 * t)
    head = a[:BLEND] * t + a[n:] * (1 - t)
    return np.moveaxis(np.concatenate([head, a[BLEND:n]]), 0, axis)


for name in NAMES:
    image = Image.open(source / f"{name}-1.png").convert("RGB").resize((SIZE + BLEND,) * 2, Image.LANCZOS)
    a = np.asarray(image, float) / 255
    broad = np.asarray(image.filter(ImageFilter.GaussianBlur(90)), float) / 255
    a = np.clip(0.5 * a / np.maximum(broad, 0.02), 0, 1)
    a = closed(closed(a, 0), 1)
    Image.fromarray((a * 255).astype("uint8")).save(out / f"{name}.webp", quality=72, method=6)
