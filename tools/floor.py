"""The floors the land specimens stand on, drawn piece by piece and seen from above.

    uv run --with numpy --with scipy --with pillow python tools/floor.py [preview.jpg]

Forest: crumbs of humus, flakes of rotten leaves, needles, splinters and grit. Scree: chips of
rock and gravel. Silt: grains, crusts of dried mud, a few pebbles and straws. The pieces are laid one over another on a tile that repeats, each with its
own thickness: colour and height come from the same pieces. Writes src/flora/floor/<name>.webp
(colour, with the light lost between the pieces) and <name>-relief.webp (slope in red and green,
height in blue).
"""
import pathlib
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

N = 2048
OUT = 1024
rng = np.random.default_rng(20261223)
height = np.zeros((N, N), np.float32)
colour = np.zeros((N, N, 3), np.float32)


def noise(size, beta, seed):
    """Tiling noise with a power-law spectrum, about -1 to 1."""
    r = np.random.default_rng(seed)
    f = np.hypot(np.fft.fftfreq(size)[:, None], np.fft.fftfreq(size)[None, :])
    f[0, 0] = 1
    spectrum = np.fft.fft2(r.normal(size=(size, size))) * f ** (-beta / 2)
    spectrum[0, 0] = 0
    out = np.fft.ifft2(spectrum).real
    return (out / (2.5 * out.std())).astype(np.float32)


broad, fine, streak = noise(N, 2.6, 1), noise(N, 1.4, 2), noise(N, 2.0, 3)


def srgb(h):
    c = np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(np.float32)


def lay(cx, cy, reach, shape, seat=0.55):
    """`shape(x, y, i, j)` gives cover (bool), thickness (px) and colour on a patch round (cx, cy)."""
    r = int(np.ceil(reach)) + 2
    span = np.arange(-r, r + 1)
    x, y = np.meshgrid(span + int(cx) - cx, span + int(cy) - cy)
    j, i = (span + int(cx)) % N, (span + int(cy)) % N
    at = np.ix_(i, j)
    cover, thick, tint = shape(x.astype(np.float32), y.astype(np.float32), i, j)
    if not cover.any():
        return
    under = height[at]
    # A piece rests on what lies under it, not on its lowest point.
    z = np.quantile(under[cover], seat) + thick
    top = cover & (z > under)
    under[top] = z[top]
    height[at] = under
    c = colour[at]
    c[top] = tint[top]
    colour[at] = c


def chip(least=5, most=95):
    """A flake of rock: a few straight breaks round a tilted, pitted face."""
    r = least + (most - least) * rng.random() ** 4
    count = rng.integers(5, 8)
    turns = np.sort(rng.random(count)) * 0.55 + np.arange(count)
    normals = np.stack([np.cos(turns / count * 6.283), np.sin(turns / count * 6.283)])
    reach = r * (0.6 + 0.4 * rng.random(count))
    k = rng.integers(0, N, 2)
    tone = srgb(rng.choice(['#6f6d6a', '#8a8782', '#55534f', '#9c968c', '#7b7066', '#44423f'])) * (0.65 + 0.6 * rng.random())
    lean, deep = (rng.random(2) - 0.5) * 0.45, 0.22 + 0.2 * rng.random()
    crust = rng.random() < 0.3 and r > 26

    def shape(x, y, i, j):
        at = np.ix_((i + k[0]) % N, (j + k[1]) % N)
        f, b = fine[at], broad[at]
        inside = (reach - (x[..., None] * normals[0] + y[..., None] * normals[1])).min(-1) + 0.06 * r * streak[at] + f
        bevel = np.minimum(1, inside / (0.16 * r + 1.5))
        z = r * deep * np.maximum(bevel, 0) ** 0.6 + lean[0] * x + lean[1] * y + 1.6 * f + 0.05 * r * b
        shade = 0.9 + 0.32 * f + 0.25 * b + 0.25 * (1 - bevel)
        c = tone * np.maximum(shade, 0.2)[..., None]
        if crust:
            grown = np.clip((streak[at] - 0.25) * 6, 0, 1)[..., None] * (0.75 + 0.3 * f[..., None])
            c = c * (1 - grown) + grown * srgb('#a9ac93')
        return inside > 0, z, c
    lay(*(rng.random(2) * N), r * 1.05, shape, 0.5)


def crumb():
    r = 3 + 26 * rng.random() ** 3
    sx, sy, a = 0.8 + 0.5 * rng.random(), 0.8 + 0.5 * rng.random(), rng.random() * 6.28
    k = rng.integers(0, N, 2)
    base = srgb(rng.choice(['#1d130c', '#2f2117', '#3d2b1c', '#241a14', '#4a3524'])) * (0.7 + 0.6 * rng.random())

    def shape(x, y, i, j):
        f = fine[np.ix_((i + k[0]) % N, (j + k[1]) % N)]
        u, v = x * np.cos(a) + y * np.sin(a), -x * np.sin(a) + y * np.cos(a)
        d = np.hypot(u / sx, v / sy) / r + 0.28 * f
        return d < 1, r * 0.75 * np.sqrt(np.maximum(0, 1 - d * d)) + 2 * f, base * (1 + 0.5 * f[..., None])
    lay(*(rng.random(2) * N), r * 1.6, shape)


def needle():
    length, w = 120 + 210 * rng.random(), 3.2 + 2.6 * rng.random()
    a, bend = rng.random() * 6.28, (rng.random() - 0.5) * 0.0016
    tone = srgb(rng.choice(['#8a5a2c', '#6f4520', '#a87a45', '#4d321b', '#b08a58', '#35241a'])) * (0.7 + 0.5 * rng.random())
    tilt = (rng.random() - 0.5) * 0.1

    def shape(x, y, i, j):
        u, v = x * np.cos(a) + y * np.sin(a), -x * np.sin(a) + y * np.cos(a)
        v = v - bend * u * u
        half = w * np.clip((length / 2 - np.abs(u)) / (6 * w), 0.25, 1) ** 0.6
        q = np.abs(v) / half
        band = 0.82 + 0.3 * (q < 0.25) + 0.15 * np.sin(u * 0.05 + a)
        return (q < 1) & (np.abs(u) < length / 2), w * 1.5 * np.sqrt(np.maximum(0, 1 - q * q)) + tilt * u + 2, tone * band[..., None]
    lay(*(rng.random(2) * N), length / 2 + 26, shape, 0.7)


def flake():
    r = 45 + 110 * rng.random() ** 1.4
    a, long = rng.random() * 6.28, 0.5 + 0.4 * rng.random()
    k = rng.integers(0, N, 2)
    curl = 0.12 + 0.3 * rng.random()
    tone = srgb(rng.choice(['#6b4526', '#8c6238', '#4f3522', '#7d6a50', '#3a281b', '#9a7a4e'])) * (0.65 + 0.5 * rng.random())
    rot = 0.15 + 0.6 * rng.random()

    def shape(x, y, i, j):
        at = np.ix_((i + k[0]) % N, (j + k[1]) % N)
        b, f = broad[at], fine[at]
        u, v = x * np.cos(a) + y * np.sin(a), -x * np.sin(a) + y * np.cos(a)
        edge = np.hypot(u / r, v / (r * long)) + 0.35 * b + 0.08 * f
        rib = np.exp(-(v / 3.2) ** 2)
        side = np.abs(((u + 0.9 * np.abs(v)) / 21) % 1 - 0.5)
        vein = np.exp(-(side * 21 / 2.0) ** 2) * np.exp(-np.abs(v) / (r * long) * 0.6)
        hole = streak[at] > 1.05 - 0.45 * rot
        z = 5 + curl * (v * v) / (r * long) + 0.1 * curl * (u * u) / r + 3 * rib + 1.6 * vein + 1.2 * f
        shade = 0.8 + 0.35 * f - 0.4 * rot * np.maximum(b, 0) + 0.25 * vein + 0.3 * rib - 0.5 * np.clip((edge - 0.86) / 0.14, 0, 1)
        return (edge < 1) & ~hole, z, tone * np.maximum(shade, 0.15)[..., None]
    lay(*(rng.random(2) * N), r * 1.25, shape, 0.6)


def splinter():
    length = 90 + 260 * rng.random() ** 1.6
    w = length * (0.035 + 0.05 * rng.random())
    a = rng.random() * 6.28
    k = rng.integers(0, N, 2)
    tone = srgb(rng.choice(['#8f7656', '#6d5439', '#b09a78', '#4b3826', '#a3825a'])) * (0.7 + 0.45 * rng.random())

    def shape(x, y, i, j):
        f = fine[np.ix_((i + k[0]) % N, (j + k[1]) % N)]
        u, v = x * np.cos(a) + y * np.sin(a), -x * np.sin(a) + y * np.cos(a)
        t = streak[(np.int32(v * 3 + k[0]) % N), (np.int32(u * 0.12 + k[1]) % N)]
        grain = np.clip(0.5 + 0.6 * t, 0, 1)
        end = length / 2 * (0.86 + 0.25 * t) * (1 - 0.35 * np.abs(v) / w * (u > 0))
        q = np.abs(v + 2 * f) / (w * np.clip((end - np.abs(u)) / (2.5 * w), 0.2, 1) ** 0.5)
        return (q < 1) & (np.abs(u) < end), w * 0.55 * (1 - q ** 3) + 2.2 * grain, tone * (0.68 + 0.5 * grain + 0.25 * f)[..., None]
    lay(*(rng.random(2) * N), length / 2 + 26, shape, 0.6)


def grit():
    r = 2.5 + 6 * rng.random() ** 2
    tone = srgb(rng.choice(['#b9b1a2', '#8d8478', '#d8d0bf', '#6d6862', '#a0815f'])) * (0.5 + 0.5 * rng.random())
    k = rng.integers(0, N, 2)

    def shape(x, y, i, j):
        f = fine[np.ix_((i + k[0]) % N, (j + k[1]) % N)]
        d = np.hypot(x, y * 1.25) / r + 0.2 * f
        return d < 1, r * np.sqrt(np.maximum(0, 1 - d * d)), np.broadcast_to(tone, (*d.shape, 3))
    lay(*(rng.random(2) * N), r * 1.6, shape, 0.7)


def small(a):
    return a.reshape(OUT, N // OUT, OUT, N // OUT, -1).mean((1, 3))


def write(name):
    # Light lost between the pieces: how far each point lies under its surroundings, at four widths.
    shut = np.zeros_like(height)
    for reach, share in ((4, 0.9), (11, 0.9), (28, 0.8), (70, 0.5)):
        around = gaussian_filter(height, reach, mode='wrap')
        shut += share * np.maximum(0, around - height) / reach
    light = np.exp(-1.5 * shut) * (1 + 0.25 * np.clip((height - gaussian_filter(height, 28, mode='wrap')) / 28, 0, 1))
    lit = small(np.clip(colour * light[..., None], 0, 1))
    print(name, 'mean linear colour', lit.mean((0, 1)))
    shown = np.where(lit <= 0.0031308, lit * 12.92, 1.055 * np.maximum(lit, 1e-6) ** (1 / 2.4) - 0.055)
    h = small(height)[..., 0]
    h = h - gaussian_filter(h, 60, mode='wrap')
    gx, gy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 4, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 4
    slope = np.stack([np.tanh(gx * 0.7), np.tanh(gy * 0.7), np.clip(h / 45, -1, 1)], -1) * 0.5 + 0.5
    to = pathlib.Path(__file__).resolve().parent.parent / 'src/flora/floor'
    to.mkdir(parents=True, exist_ok=True)
    for picture, end, quality in ((shown, '', 80), (slope, '-relief', 50)):
        f = to / f'{name}{end}.webp'
        Image.fromarray((picture * 255 + 0.5).astype(np.uint8)).save(f, quality=quality, method=6)
        print(f.name, f.stat().st_size // 1024, 'KB')
    sun = np.clip(0.75 - 0.9 * gx * 0.6 - 0.5 * gy * 0.6, 0.12, 2.2)
    return np.concatenate([shown, np.clip((lit * sun[..., None] * 1.6) ** (1 / 2.2), 0, 1)], 1)


sheets = []
# Leaves and wood rot first and go down first; needles and grit keep falling on top.
rank = {crumb: 0.45, flake: 0.35, splinter: 0.55, needle: 0.62, grit: 0.6}
height += 14 * broad + 3 * fine
colour[:] = srgb('#2b1e14') * (1 + 0.35 * fine[..., None])
pieces = [crumb] * 5200 + [needle] * 520 + [flake] * 170 + [splinter] * 110 + [grit] * 1100
for piece in sorted(pieces, key=lambda p: rank[p] + 0.42 * rng.random()):
    piece()
sheets.append(write('litter'))

height[:] = 20 * broad + 5 * fine
colour[:] = srgb('#6a6560') * (0.9 + 0.4 * fine[..., None] + 0.2 * broad[..., None])
for piece in rng.permutation([0] * 5200 + [1] * 2600 + [2] * 900):
    (chip, grit, lambda: chip(3, 16))[piece]()
sheets.append(write('scree'))

def grain():
    r = 1.8 + 3.4 * rng.random() ** 2.5
    tone = srgb(rng.choice(['#b08a68', '#9a7656', '#c8a988', '#7f6048', '#d9c4a4', '#8d6a55', '#5d4a3e'], p=[.24, .22, .18, .14, .1, .08, .04])) * (0.75 + 0.45 * rng.random())

    def shape(x, y, i, j):
        d = np.hypot(x, y * 1.2) / r
        return d < 1, r * np.sqrt(np.maximum(0, 1 - d * d)), np.broadcast_to(tone, (*d.shape, 3))
    lay(*(rng.random(2) * N), r * 1.2, shape, 0.5)


def pebble():
    r = 8 + 26 * rng.random() ** 2.5
    a, sx = rng.random() * 6.28, 0.62 + 0.3 * rng.random()
    k = rng.integers(0, N, 2)
    tone = srgb(rng.choice(['#8a5f4a', '#a78c74', '#6d5b50', '#c2ab92', '#74503f'])) * (0.7 + 0.5 * rng.random())

    def shape(x, y, i, j):
        at = np.ix_((i + k[0]) % N, (j + k[1]) % N)
        f, b = fine[at], broad[at]
        u, v = x * np.cos(a) + y * np.sin(a), -x * np.sin(a) + y * np.cos(a)
        d = np.hypot(u, v / sx) / r + 0.22 * b
        return d < 1, r * 0.55 * np.maximum(0, 1 - d * d) ** 0.6 + f, tone * (0.95 + 0.25 * f + 0.3 * b)[..., None]
    lay(*(rng.random(2) * N), r * 1.5, shape, 0.3)


def crustlet():
    # A flake of dried mud, its edges lifted.
    r = 26 + 60 * rng.random() ** 2
    count = rng.integers(4, 7)
    turns = (np.arange(count) + 0.5 * rng.random(count)) / count * 6.283
    reach = r * (0.6 + 0.4 * rng.random(count))
    k = rng.integers(0, N, 2)
    tone = srgb(rng.choice(['#a68163', '#95735a', '#b79478'])) * (0.8 + 0.3 * rng.random())

    def shape(x, y, i, j):
        at = np.ix_((i + k[0]) % N, (j + k[1]) % N)
        f = fine[at]
        inside = (reach - (x[..., None] * np.cos(turns) + y[..., None] * np.sin(turns))).min(-1) + 0.12 * r * streak[at]
        z = 3 + 5 * np.exp(-np.maximum(inside, 0) / (0.14 * r)) + 1.5 * f
        return inside > 0, z, tone * (0.95 + 0.3 * f)[..., None]
    lay(*(rng.random(2) * N), r * 1.2, shape, 0.7)


ripple = np.sin((np.arange(N)[None, :] / N * 9 + 0.35 * broad + 0.1 * streak) * 6.283)
height[:] = 16 * broad + 5 * ripple + 4 * fine
colour[:] = srgb('#94714f') * (0.95 + 0.25 * fine[..., None] + 0.12 * ripple[..., None])
order = rng.permutation([0] * 26000 + [1] * 420 + [2] * 60 + [3] * 34)
for piece in order:
    (grain, pebble, crustlet, needle)[piece]()
sheets.append(write('silt'))

if len(sys.argv) > 1:
    Image.fromarray((np.concatenate(sheets) * 255).astype(np.uint8)).save(sys.argv[1], quality=90)
