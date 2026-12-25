"""Turn a specimen plate into the skin of a swimming fish.

    uv run --with numpy --with scipy --with pillow python tools/specimen.py <plates-dir> [id ...]

Reads tools/specimens/<id>.json (landmarks in plate pixels, 1536 x 1024) and the plate it names.
Writes  public/aquarium/skin/<id>.avif         pigment, colour bled past every margin
        public/aquarium/skin/<id>-relief.avif  slope along the body, slope upward, coverage
        public/aquarium/skin/light/<id>*.avif  the same two at 640 pixels, for the first picture of a tank
        src/aquarium/specimens/<id>.json       outline and fin rays in body lengths
Needs avifenc. --check <dir> also writes an overlay to inspect the landmarks.
--muzzle only measures the lips again and leaves the pictures as they are.
--light  only makes the light versions, of the ids named or of every skin there is (no plates needed).
"""
import json, subprocess, sys, tempfile
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

W, H = 1536, 1024
STALK = 0.785  # station of the caudal peduncle, shared by every species (see swimVertex.ts)
root = Path(__file__).resolve().parent.parent
args = sys.argv[1:]
check = None
if '--check' in args:
    i = args.index('--check'); check = Path(args[i + 1]); del args[i:i + 2]; check.mkdir(parents=True, exist_ok=True)
skins = root / 'public/aquarium/skin'

def light(name):
    """A sixth of the weight: a fish seen through the glass covers fewer pixels than this."""
    (skins / 'light').mkdir(exist_ok=True)
    sizes = []
    with tempfile.TemporaryDirectory() as tmp:
        for suffix, quality in (('', '50'), ('-relief', '40')):
            png, out = Path(tmp) / f'{name}{suffix}.png', skins / 'light' / f'{name}{suffix}.avif'
            Image.open(skins / f'{name}{suffix}.avif').convert('RGB').resize((640, 427), Image.LANCZOS).save(png)
            subprocess.run(['avifenc', '-q', quality, '-y', '444', '-s', '4', '-j', '2', str(png), str(out)], check=True, stdout=subprocess.DEVNULL)
            sizes.append(out.stat().st_size // 1024)
    return name, sizes

if '--light' in args:
    args.remove('--light')
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(3) as pool:
        for name, sizes in pool.map(light, args or sorted(p.stem for p in skins.glob('*.avif') if not p.stem.endswith('-relief'))):
            print(name, 'light KiB', sizes)
    sys.exit()

only_muzzle = '--muzzle' in args
if only_muzzle: args.remove('--muzzle')
plates = Path(args[0])
ids = args[1:] or sorted(p.stem for p in (root / 'tools/specimens').glob('*.json'))


def matte(path, key):
    """Chroma key with partial coverage: the membranes of a fin are genuinely translucent."""
    c = np.asarray(Image.open(path).convert('RGB').resize((W, H), Image.LANCZOS), np.float32) / 255
    k = {'red': 0, 'green': 1, 'blue': 2}[key]
    a, b = [i for i in range(3) if i != k]
    # An orange membrane holds almost no blue of its own: judge what is left against its warmth.
    own = c[..., 1] * np.clip(c[..., 1] / np.maximum(c[..., 0], 1e-3), 0, 1) ** 2 if key == 'blue' else np.maximum(c[..., a], c[..., b])
    spill = np.clip(c[..., k] - own, 0, 1)
    alpha = np.clip((1 - spill - 0.03) / 0.94, 0, 1)
    back = np.zeros(3, np.float32); back[k] = 1
    f = (c - (1 - alpha[..., None]) * back) / np.maximum(alpha[..., None], 0.08)
    # Residual key light can only raise the key channel above its neighbours.
    f[..., k] = np.minimum(f[..., k], own / np.maximum(alpha, .3) if key == 'blue' else np.maximum(f[..., a], f[..., b]))
    return c, np.clip(f, 0, 1), alpha


def bleed(colour, mask):
    """Continue the nearest trustworthy pigment outward, so mipmaps never mix in the backdrop."""
    near = nd.distance_transform_edt(~mask, return_distances=False, return_indices=True)
    out = colour[near[0], near[1]]
    soft = np.stack([nd.gaussian_filter(out[..., i], 3) for i in range(3)], -1)
    return np.where(mask[..., None], colour, soft)


def slopes(colour, scale=1.0):
    """Relief of scales and rays from fine tonal detail, normalised so dark skins keep theirs."""
    tone = np.log(colour @ np.array([0.3, 0.55, 0.15], np.float32) + 0.05)
    band = nd.gaussian_filter(tone, 0.8) - nd.gaussian_filter(tone, 7)
    level = np.sqrt(nd.gaussian_filter(band ** 2, 24) + 0.0012)
    height = np.tanh(band / level * 0.8) * np.clip(level * 6, 0.35, 1)
    return nd.sobel(height, 1) / 8 * 2.6 * scale, nd.sobel(height, 0) / 8 * 2.6 * scale


def fan(alpha):
    """Outline of an isolated paired fin: rays from the base at the right of its cell."""
    solid = nd.binary_opening(alpha > 0.12, iterations=1)
    labels, n = nd.label(nd.binary_dilation(solid, iterations=5))
    if n > 1:
        labels = labels == 1 + np.argmax(nd.sum(solid, labels, range(1, n + 1)))
    solid &= labels > 0
    ys, xs = np.nonzero(solid)
    x1 = xs.max(); near = xs > x1 - 14
    base = np.array([x1 - 6, ys[near].mean()])
    half = max(5, (ys[near].max() - ys[near].min()) / 2 * 0.8)
    d = np.stack([xs - base[0], ys - base[1]], 1).astype(float)
    d = d[xs < x1 - 24]
    angle = np.arctan2(d[:, 1], -d[:, 0]); r = np.hypot(d[:, 0], d[:, 1])
    lo, hi = np.percentile(angle[r > r.max() * .35], [0.2, 99.8])
    rays = []
    for q in np.linspace(lo - 0.06, hi + 0.06, 15):
        take = np.abs(angle - q) < 0.075
        rays.append([q, float(r[take].max() * 1.05 + 4) if take.any() else r.max() * .5])
    return base, half, rays, (xs.min() - 6, ys.min() - 6, x1 + 7, ys.max() + 7)


def fanned(fin, alpha):
    """Fin landmarks as written, or {base, tip, count}: two polylines, trimmed here to the true margin.
    trim: false keeps the tips as written, for filaments that stand clear of their fin."""
    if isinstance(fin, list): return fin
    n = fin.get('count', 14)
    def at(line, f):
        line = np.array(line, float); q = f * (len(line) - 1); i = min(len(line) - 2, int(q))
        return line[i] + (line[i + 1] - line[i]) * (q - i)
    ribs = []
    for f in np.linspace(0, 1, n):
        root, tip = at(fin['base'], f), at(fin['tip'], f)
        if not fin.get('trim', True):
            ribs.append([*map(float, root), *map(float, tip)]); continue
        steps = np.linspace(.6, 1.22, 160)
        line = root + (tip - root) * steps[:, None]
        x, y = np.clip(line[:, 0].round().astype(int), 0, W - 1), np.clip(line[:, 1].round().astype(int), 0, H - 1)
        seen = alpha[y, x] > .12
        # Stop at the first real gap: beyond it lies another fin.
        end, void = 0, 0
        for i, hit in enumerate(seen):
            void = 0 if hit else void + 1
            if hit: end = i
            if void > 14: break
        margin = root + (tip - root) * (steps[end] if seen.any() else 1)
        margin += (margin - root) / max(1, np.hypot(*(margin - root))) * 7
        ribs.append([*map(float, root), *map(float, margin)])
    if not fin.get('trim', True): return ribs
    # Neighbouring rays must enclose the scalloped edge between them.
    size = np.array([np.hypot(r[2] - r[0], r[3] - r[1]) for r in ribs])
    grown = np.maximum(size, nd.gaussian_filter1d(nd.maximum_filter1d(size, 3), .8))
    return [[r[0], r[1], r[0] + (r[2] - r[0]) * g / max(a, 1), r[1] + (r[3] - r[1]) * g / max(a, 1)] for r, a, g in zip(ribs, size, grown)]


def thin(line, slack):
    """Fewest points that stay within slack pixels of a polyline (Douglas and Peucker)."""
    a, b = line[0], line[-1]
    n = np.array([a[1] - b[1], b[0] - a[0]]) / max(1e-6, np.hypot(*(b - a)))
    off = np.abs((line - a) @ n); i = int(off.argmax())
    return [a, b] if off[i] < slack or len(line) < 3 else thin(line[:i + 1], slack)[:-1] + thin(line[i:], slack)


def muzzle(alpha, spec, unit):
    """The two lips in profile, each from the front of the mouth out to where it joins the forehead or the chin.
    The outline of the body is read upright, station by station, and so cuts them off: they are read row by row."""
    sx, r = spec['snout'][0], spec.get('spur', max(2, round(.0032 * unit)))
    disc = np.hypot(*np.mgrid[-r:r + 1, -r:r + 1]) <= r
    # Opening removes barbels, tentacles and stray strands of the matte, never a lip.
    flesh = nd.binary_opening(nd.binary_fill_holes(alpha > .5), disc)
    labels, n = nd.label(flesh); flesh = labels == 1 + np.argmax(nd.sum(flesh, labels, range(1, n + 1)))
    (cx, cy), corner = spec['mouth'][0], spec['mouth'][-1]
    lips = {}
    for side, way in (('upper', -1), ('lower', 1)):
        line = [[cx, cy]]
        # Under a low mouth hang the barbels: there the outline of the body goes straight to it.
        if way > 0 and 'barbels' in spec: lips[side] = line; continue
        for y in range(cy + way, H if way > 0 else -1, way):
            row = np.nonzero(flesh[y])[0]
            if not len(row): break
            x = float(row.max())
            # The profile turns level here: the outline of the body takes over.
            if sx - x > .034 * unit or (len(line) > 4 and line[-1][0] - x > .006 * unit): break
            line.append([x, y])
        line = np.array(line, float)
        if way < 0 and 'lower' not in lips and 'barbels' in spec:
            # The snout rounds under to a low mouth. Its painted barbels hide that.
            t = np.clip((cy - line[:, 1]) / (.024 * unit), 0, 1)
            line[:, 0] = np.minimum(line[:, 0], sx - (sx - cx) * (1 - np.sqrt(1 - (1 - t) ** 2)))
        if len(line) > 6: line[1:, 0] = nd.gaussian_filter1d(line[1:, 0], 1.6, mode='nearest')
        lips[side] = thin(line, .7)
    return lips, corner


def face(alpha, spec, unit):
    """Mouth and nostril in body lengths, as the mesh wants them."""
    if 'mouth' not in spec: return {}
    lips, corner = muzzle(alpha, spec, unit)
    at = lambda p: [round(float(spec['snout'][0] - p[0]) / unit, 4), round(float(spec['axis'] - p[1]) / unit, 4)]
    return {'mouth': {'corner': at(corner), 'lips': [round(v / unit, 4) for v in spec['lips']],
                      **{k: [at(p) for p in line] for k, line in lips.items()}},
            **({'nostril': at(spec['nostril'])} if 'nostril' in spec else {})}


for name in ids:
    spec = json.loads((root / f'tools/specimens/{name}.json').read_text())
    raw, colour, alpha = matte(plates / f"{spec['image']}.png", spec['key'])
    if 'verdant' in spec:
        # Pale green marks of its own on the fins: greener than their neighbours, far less than the key.
        own = (raw[..., 1] - np.maximum(raw[..., 0], raw[..., 2]) < spec['verdant']) & ~nd.binary_dilation(alpha < .12, iterations=5)
        alpha = np.where(own, 1, alpha).astype(np.float32); colour = np.where(own[..., None], raw, colour)
    else: own = np.zeros((H, W), bool)
    if 'fill' in spec:
        # Skin too close to the key for the matte, outlined by hand.
        patch = Image.new('L', (W, H)); ImageDraw.Draw(patch).polygon([tuple(v) for v in spec['fill']], fill=255)
        alpha = np.maximum(alpha, np.asarray(patch, np.float32) / 255)
    if only_muzzle:
        path = root / f'src/aquarium/specimens/{name}.json'
        data = json.loads(path.read_text()); data.update(face(alpha, spec, (spec['snout'][0] - spec['tail']) / STALK))
        data.update({k: spec[k] for k in ('skull', 'barbels') if k in spec})
        path.write_text(json.dumps(data, separators=(',', ':')) + '\n')
        print(name, data.get('mouth', {}).get('corner'))
        continue
    spec['dorsal'] = [fanned(f, alpha) for f in spec['dorsal']]
    for k in ('anal', 'caudal', 'pelvic', 'adipose'):
        if k in spec: spec[k] = fanned(spec[k], alpha)
    sx, sy = spec['snout']; axis = spec['axis']
    unit = (sx - spec['tail']) / STALK
    fins = {k: v for k, v in spec.items() if k in ('anal', 'caudal', 'pelvic', 'adipose')}
    tops = [*spec['dorsal'], *([spec['adipose']] if 'adipose' in spec else []), *spec.get('over', [])]
    lows = [spec['anal'], *([spec['pelvic']] if 'pelvic' in spec else []), *spec.get('under', [])]
    solid = nd.binary_fill_holes(alpha > 0.72)
    # The body ends where a fin begins: along its rays' roots, and at the silhouette elsewhere.
    stations = np.concatenate([[0, .004, .01, .02, .034, .05, .07], np.linspace(.09, .8, 50)])
    upper, lower = [], []
    for u in stations:
        x = sx - u * unit
        ix = int(np.clip(round(x), 0, W - 1))
        middle = sy + (axis - sy) * min(1, u / 0.3)
        def edge(groups, sign):
            y = int(middle)
            while 0 < y < H - 1 and solid[y, ix]: y += sign
            y -= 1.6 * sign
            for ribs in groups:
                r = np.array([q[:2] for q in ribs], float); r = r[np.argsort(r[:, 0])]
                if r[0, 0] <= x <= r[-1, 0]:
                    root_y = float(np.interp(x, r[:, 0], r[:, 1]))
                    y = max(y, root_y) if sign < 0 else min(y, root_y)
            return y
        upper.append(edge(tops, -1)); lower.append(edge(lows, 1))
    upper, lower = [np.concatenate([[v[0]], nd.gaussian_filter1d(nd.median_filter(np.array(v), 3), .7)[1:]]) for v in (upper, lower)]
    # Past the peduncle the outline would climb the tail fin: hold its height there.
    stalk = int(np.argmin(abs(stations - spec.get('stalk', .765))))
    upper[stalk:] = np.maximum(upper[stalk:], upper[stalk]); lower[stalk:] = np.minimum(lower[stalk:], lower[stalk])
    # At the lips both profiles meet.
    upper[0] = lower[0] = sy
    body = Image.new('L', (W, H)); xs = sx - stations * unit
    ImageDraw.Draw(body).polygon([*zip(xs, upper), *zip(xs[::-1], lower[::-1])], fill=255)
    inside = np.asarray(body) > 0
    # A steep forehead is cut by the straight line between two stations: that sliver is backdrop, never skin.
    void = nd.binary_dilation(alpha < .1, iterations=3)
    snouted = face(alpha, spec, unit)
    if 'mouth' in spec:
        # Read upright, the outline cuts the lips off. They are flesh too, but not the backdrop between them.
        lips, _ = muzzle(alpha, spec, unit)
        snout = Image.new('L', (W, H)); ImageDraw.Draw(snout).polygon([tuple(q) for q in [*lips['upper'][::-1], *lips['lower']]], fill=255)
        snout = np.asarray(snout) > 0
        k = {'red': 0, 'green': 1, 'blue': 2}[spec['key']]
        gap = nd.binary_dilation(raw[..., k] > np.delete(raw, k, 2).max(-1) + spec.get('slit', .3), iterations=2)
        void |= snout & gap; inside |= snout
    alpha = np.where(inside, np.maximum(alpha, .999), alpha)
    colour = np.where(inside[..., None], np.where(alpha[..., None] > .97, colour, raw), colour)
    # Opaque flesh carries no backdrop: keep the hues that the key estimate removes.
    opaque = spec.get('opaque', spec['key'] == 'blue')
    core = nd.binary_erosion(inside, iterations=spec.get('rim', 5)) & ~void & bool(opaque); colour[core] = raw[core]
    k = {'red': 0, 'green': 1, 'blue': 2}[spec['key']]
    others = [i for i in range(3) if i != k]
    # White and silver skin may be a little bluer than grey. Only clip a real cast.
    level = np.maximum(colour[..., others[0]], colour[..., others[1]]) * (1.25 if k == 2 else 1.02)
    colour[..., k] = np.where((core | own) & (k != 2), colour[..., k], np.minimum(colour[..., k], level))
    sure = nd.binary_erosion(alpha > .96) | (alpha > .3) & ~nd.binary_dilation(inside, iterations=2)
    if 'mouth' in spec: sure |= snout & (alpha > .3)
    sure &= ~(void & inside)
    skin = bleed(colour, sure)
    if 'mute' in spec:
        # Generated yellows run hotter than xanthophores under water.
        warm = np.clip((np.minimum(skin[..., 0], skin[..., 1]) - skin[..., 2]) * 3, 0, 1)[..., None] * spec['mute']
        skin = skin * (1 - warm) + (skin @ np.array([.3, .59, .11], np.float32))[..., None] * warm
    if 'red' in spec:
        # Erythrophores under water read carmine, not rust.
        hot = np.clip((skin[..., 0] - np.maximum(skin[..., 1], skin[..., 2]) - .12) * 3, 0, 1)[..., None]
        skin = np.clip(skin * (1 + hot * (np.array([spec['red'], .9, 1.0]) - 1)) + hot * skin[..., :1] * np.array([0, 0, .1]), 0, 1).astype(np.float32)
    # Per species corrections against photographs, as gains on red, green and blue.
    flesh = nd.gaussian_filter(inside.astype(np.float32), 2)[..., None]
    gain = np.array(spec.get('body', [1, 1, 1]), np.float32) * flesh + np.array(spec.get('web', [1, 1, 1]), np.float32) * (1 - flesh)
    if spec.get('cool'):
        # Leave yellow fins alone: only bluish membranes take the correction.
        gain = 1 + (gain - 1) * np.clip((skin[..., 2] - np.minimum(skin[..., 0], skin[..., 1])) * 6 + .3, 0, 1)[..., None]
    skin = np.clip(skin * gain, 0, 1).astype(np.float32)
    for x, y, rx, ry, *tint in spec.get('marks', []):
        spot = np.clip(1.6 - 1.6 * np.hypot((np.arange(W) - x) / rx, (np.arange(H)[:, None] - y) / ry), 0, 1)[..., None] * (tint[3] if len(tint) > 3 else 1)
        skin = (skin * (1 - spot) + np.array(tint[:3], np.float32) * spot).astype(np.float32)
    gx, gy = slopes(skin)
    # Fine shading belongs to the light of the tank. Calm it in the pigment, keep the markings.
    tone = np.log(skin @ np.array([.3, .55, .15], np.float32) + .04)
    fine = tone - nd.gaussian_filter(tone, 4)
    calm = nd.gaussian_filter((nd.binary_erosion(inside, iterations=4) & (np.hypot(np.arange(W) - spec['eye'][0], np.arange(H)[:, None] - spec['eye'][1]) > spec['eye'][2] * 1.3)).astype(np.float32), 3)
    skin = np.clip(skin * np.exp(-np.clip(fine, -.3, .3) * calm * spec.get('calm', .62))[..., None], 0, 1).astype(np.float32)
    # A membrane is never a hole. How much of it shows between the rays depends on the species.
    gap = spec.get('gap', 8)
    reach = nd.distance_transform_edt(alpha < .5) <= gap
    span = nd.gaussian_filter((nd.distance_transform_edt(reach) > gap + 1).astype(np.float32), 1.5)
    cover = np.maximum(alpha, span * spec.get('veil', .12))
    def clear(rgb, mask, depth):
        # The hem beyond the last dark band is clear in life. Painted white, it reads as an outline.
        rim = np.clip((depth - nd.distance_transform_edt(mask > .3)) / 8, 0, 1)
        chroma = (rgb.max(-1) - rgb.min(-1)) / np.maximum(rgb.max(-1), .05)
        pale = np.clip((rgb @ np.array([.3, .59, .11], np.float32) - .3) * 5, 0, 1) * np.clip((.5 - chroma) * 5, 0, 1)
        return mask * (1 - nd.gaussian_filter(rim * pale, 1.2) * (1 - spec['hem']))
    if 'hem' in spec:
        cover = np.where(inside, cover, clear(skin, cover, 46)).astype(np.float32)
        # Bits of the hem that kept their colour hang loose in the water, like specks of dirt.
        parts, _ = nd.label((cover > .13) | inside)
        loose = (np.bincount(parts.ravel()) < 300)[parts] & (parts > 0)
        cover[nd.binary_dilation(loose, iterations=2) & ~nd.binary_dilation((parts > 0) & ~loose, iterations=2)] = 0
    for outline in spec.get('bare', []):
        # Stray strands between two fins, outlined by hand.
        patch = Image.new('L', (W, H)); ImageDraw.Draw(patch).polygon([tuple(v) for v in outline], fill=255)
        cover = np.where((np.asarray(patch) > 0) & ~inside, 0, cover).astype(np.float32)

    if 'clear' in spec:
        # Glass flesh between the gill and the tail. What shines or holds the gut stays solid.
        u = (sx - np.arange(W)) / unit
        window = np.interp(u, *zip(*spec.get('window', [[.2, 0], [.36, 1], [.72, 1], [.8, .6]])))
        dark = np.clip((.62 - skin @ np.array([.3, .59, .11], np.float32)) * 4, 0, 1)
        for x, y, rx, ry in spec.get('solid', []):
            dark = dark * np.clip(3 * np.hypot((np.arange(W) - x) / rx, (np.arange(H)[:, None] - y) / ry) - 2.4, 0, 1)
        flesh = nd.gaussian_filter((window * dark * inside).astype(np.float32), 2.5)
        cover = np.where(inside, 1 - spec['clear'] * flesh, cover).astype(np.float32)

    # The pectoral fin hid the flank, so it was photographed apart. Find it a free corner.
    p = spec['pectoral']; q = p['cell']
    _, fc, fa = matte(plates / f"{p['sheet']}.png", p.get('key', 'red' if 'alien' in p['sheet'] else 'green'))
    box = (slice(q[1] * 512, (q[1] + 1) * 512), slice(q[0] * 768, (q[0] + 1) * 768))
    fc, fa = fc[box], fa[box]
    base, half, rays, (l, t, r, b) = fan(fa)
    l, t = max(0, l), max(0, t); r, b = min(768, r), min(512, b)
    busy = nd.binary_dilation(alpha > .02, iterations=9)
    hull = Image.new('L', (W, H)); draw = ImageDraw.Draw(hull)
    for ribs in [*spec['dorsal'], *fins.values()]:
        for m, n in zip(ribs, ribs[1:]): draw.polygon([tuple(m[:2]), tuple(m[-2:]), tuple(n[-2:]), tuple(n[:2])], fill=255)
    busy |= nd.binary_dilation(np.asarray(hull) > 0, iterations=5)
    total = np.pad(busy.astype(np.int32).cumsum(0).cumsum(1), ((1, 0), (1, 0)))
    place = None
    for s in np.arange(1.0, .2, -.04):
        w, h = int((r - l) * s), int((b - t) * s)
        if h >= H or w >= W: continue
        used = total[h:, w:] - total[:-h, w:] - total[h:, :-w] + total[:-h, :-w]
        free = np.argwhere(used == 0)
        if len(free): place = (free[len(free) // 2], s, w, h); break
    assert place, name + ': no room for the pectoral fin'
    (oy, ox), s, w, h = place
    cell = bleed(fc, fa > .3) * np.array(p.get('tone', [1, 1, 1]), np.float32)  # one pale fin serves dark fish too
    small = lambda v: np.asarray(Image.fromarray((np.clip(v, 0, 1) * 255).astype(np.uint8)).crop((l, t, r, b)).resize((w, h), Image.LANCZOS), np.float32) / 255
    if 'hem' in spec: fa = clear(cell, fa, 46)
    tile = small(cell); ta = small(fa); tx, ty = slopes(tile, 1)
    at = (slice(oy, oy + h), slice(ox, ox + w))
    skin[at] = tile; cover[at] = ta; gx[at] = tx; gy[at] = ty
    basePx = [ox + (base[0] - l) * s, oy + (base[1] - t) * s]
    longest = max(v[1] for v in rays)

    relief = np.stack([np.clip(.5 - gx, 0, 1), np.clip(.5 + gy, 0, 1), cover], -1)
    out = skins
    with tempfile.TemporaryDirectory() as tmp:
        for suffix, image, quality in (('', skin, '55'), ('-relief', relief, '50')):
            png = Path(tmp) / f'{name}{suffix}.png'
            Image.fromarray((image * 255 + .5).astype(np.uint8)).save(png)
            subprocess.run(['avifenc', '-q', quality, '-y', '444', '-s', '4', '-j', 'all', str(png), str(out / f'{name}{suffix}.avif')],
                           check=True, stdout=subprocess.DEVNULL)
    light(name)
    R = lambda v: round(float(v), 4)
    X = lambda x: R((sx - x) / unit)
    Y = lambda y: R((axis - y) / unit)
    rib = lambda v: [f(c) for i, c in enumerate(v) for f in [(X, Y)[i % 2]]]
    ex, ey, er = spec['eye']
    data = {
        'unit': R(unit), 'snout': [sx, axis], 'eye': [X(ex), Y(ey), R(er / unit)], 'gill': X(spec['gill']), **{k: spec[k] for k in ('cover', 'matte', 'vary', 'neon', 'clear', 'dense', 'skull', 'barbels') if k in spec},
        **snouted,
        'at': [R(v) for v in stations], 'upper': [Y(v) for v in upper], 'lower': [Y(v) for v in lower],
        'dorsal': [[rib(v) for v in ribs] for ribs in spec['dorsal']],
        **{k: [rib(v) for v in ribs] for k, ribs in fins.items()},
        'pectoral': {'base': [R(basePx[0] / W), R(basePx[1] / H)], 'half': R(half / longest),
                     'reach': R(longest * s), 'length': p['length'], 'at': p['at'], **({'glass': p['glass']} if 'glass' in p else {}),
                     'rays': [[R(q), R(v / longest)] for q, v in rays]},
    }
    (root / f'src/aquarium/specimens/{name}.json').write_text(json.dumps(data, separators=(',', ':')) + '\n')
    size = [(out / f'{name}{e}.avif').stat().st_size // 1024 for e in ('', '-relief')]
    print(name, 'unit', round(unit), 'KiB', size, 'pectoral scale', round(float(s), 2))
    if check:
        flat = skin * cover[..., None] + (1 - cover[..., None]) * np.array([.1, .2, .28])
        im = Image.fromarray((np.clip(flat, 0, 1) * 255).astype(np.uint8)); d = ImageDraw.Draw(im)
        d.line([*zip(xs, upper)], fill='yellow'); d.line([*zip(xs, lower)], fill='yellow')
        for ribs in [*spec['dorsal'], *fins.values()]:
            for v in ribs: d.line([tuple(v[i:i + 2]) for i in range(0, len(v), 2)], fill='magenta')
            d.line([tuple(v[-2:]) for v in ribs], fill='cyan')
        for a, v in rays:
            d.line([tuple(basePx), (basePx[0] - np.cos(a) * v * s, basePx[1] + np.sin(a) * v * s)], fill='magenta')
        d.ellipse([ex - er, ey - er, ex + er, ey + er], outline='cyan')
        im.save(check / f'{name}.jpg', quality=88)
        Image.fromarray((relief * 255).astype(np.uint8)).save(check / f'{name}-relief.jpg')
