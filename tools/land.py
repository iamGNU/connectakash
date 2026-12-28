"""Renders the landscape behind the mesh demo (mesh-land.webp, mesh-land-sm.webp).

The hills are drawn once here, so the page has no drawing work to do for them.
height() and CAMERAS must stay the same as in mesh.js: the demo uses them for
"is the hill in the way" and to place the drones on this picture.

    python3 tools/land.py wide 2 resources/mesh-land.webp    (view, supersampling, file)
"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

CAMERAS = {
    # w, h: picture size in CSS px. x: where world x = 0 is. f: zoom.
    # up, back: camera above and in front of the land. top: moves the picture up.
    "wide": dict(w=1120, h=480, x=548, f=1150, up=4.0, back=9.0, top=-36),
    "tall": dict(w=366, h=310, x=184, f=561, up=13.6, back=14.0, top=-240),
}
SCALE = {"wide": 2, "tall": 3}


def height(x, z):
    """The land the demo knows about: a ridge and some gentle ground."""
    crest = 1.05 + 0.5 * np.sin(z * 0.75 - 0.6)
    side = np.where(x < crest, 1.2, 0.8)
    rise = np.clip((z - 0.3) / 3.6, 0, 1)
    top = 2.05 * rise * rise * (3 - 2 * rise) * (1 + 0.09 * np.sin(z * 2.2 + 1))
    ridge = top * np.exp(-((x - crest) / side) ** 2)
    ground = 0.12 + 0.12 * np.sin(x * 1.3 + z) * np.cos(z * 1.1 - x * 0.4)
    return ridge + ground


STATION = (-4.35, 0.95, 1.3)  # x, height of the mast, z: as in mesh.js


rng = np.random.default_rng(11)
GRID = rng.random((256, 256)).astype(np.float32)


def noise(x, z):
    xi, zi = np.floor(x), np.floor(z)
    u, v = x - xi, z - zi
    u, v = u * u * u * (u * (u * 6 - 15) + 10), v * v * v * (v * (v * 6 - 15) + 10)
    a, b = xi.astype(np.int32) & 255, zi.astype(np.int32) & 255
    a1, b1 = (a + 1) & 255, (b + 1) & 255
    return (GRID[b, a] * (1 - u) + GRID[b, a1] * u) * (1 - v) + (GRID[b1, a] * (1 - u) + GRID[b1, a1] * u) * v


def ridged(x, z, octaves):
    total, size, amp = 0, 1.0, 1.0
    for i in range(octaves):
        n = 1 - np.abs(noise(x * size + 17 * i, z * size + 31 * i) * 2 - 1)
        total = total + amp * (n * n - 0.4)
        # turn a little each time, so the grid doesn't show
        x, z = x * 0.8 - z * 0.6, x * 0.6 + z * 0.8
        size, amp = size * 2.03, amp * 0.48
    return total


def soft(x, z):
    return noise(x, z) * 0.6 + noise(x * 2.1 + 5, z * 2.1 + 8) * 0.28 + noise(x * 4.3 + 2, z * 4.3) * 0.12


def smooth(a, b, t):
    t = np.clip((t - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def full(x, z, octaves=6):
    """height() plus rock, and hills in the distance that nobody flies over."""
    base = height(x, z)
    rock = ridged(x * 0.9 + 3, z * 0.9, octaves)
    base = base + rock * (0.02 + 0.17 * smooth(0.3, 1.5, base))
    away = smooth(7.5, 14.0, z) + 0.6 * smooth(5.5, 9.5, np.abs(x)) * smooth(2.5, 7.0, z)
    far = 0.3 + 1.9 * soft(x * 0.22 + 9.3, z * 0.22 + 2.2) + 0.3 * ridged(x * 0.4, z * 0.4, 4)
    return base + np.clip(away, 0, 1.2) * np.maximum(far, 0)


def unit(*v):
    v = np.array(v, dtype=np.float32)
    return v / np.linalg.norm(v)


def render(view, ss, scale=None):
    cam = CAMERAS[view]
    k = (scale or SCALE[view]) * ss
    W, H = int(cam["w"] * k), int(cam["h"] * k)
    rows = int(H * 2.4)
    # rows evenly spaced on the screen, near to far
    near = cam["back"] - 2.5
    far = 70.0
    depth = 1 / np.linspace(1 / near, 1 / far, rows, dtype=np.float32)
    ys = (np.arange(H, dtype=np.float32) + 0.5) / k
    out = np.zeros((H, W, 3), dtype=np.float32)
    rim, fill = unit(-0.62, 0.40, 0.66), unit(0.45, 0.75, -0.5)
    step = 192

    for c0 in range(0, W, step):
        sx = (np.arange(c0, min(W, c0 + step), dtype=np.float32) + 0.5) / k
        d = depth[:, None]
        x = (sx[None, :] - cam["x"]) * d / cam["f"]
        z = np.broadcast_to(d - cam["back"], x.shape)
        h = full(x, z, 6)
        y = cam["top"] + cam["f"] * (cam["up"] - h) / d
        y = np.minimum.accumulate(y, axis=0)
        for j in range(len(sx)):
            hit = np.searchsorted(-y[:, j], -ys)  # first row at or above this pixel
            sky = hit >= rows
            hit = np.minimum(hit, rows - 1)
            px, pz, ph = x[hit, j], z[hit, j], h[hit, j]
            out[:, c0 + j] = shade(px, pz, ph, sky, rim, fill, ys, sx[j], cam, k)
    return out


def shade(x, z, h, sky, rim, fill, ys, sx, cam, k):
    e = np.maximum(0.006, (z + cam["back"]) * 0.0012)
    hx = (full(x + e, z) - full(x - e, z)) / (2 * e)
    hz = (full(x, z + e) - full(x, z - e)) / (2 * e)
    n = np.stack([-hx, np.ones_like(hx), -hz], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    # shadow of the hills, from the rim light
    lit = np.ones_like(h)
    for s in np.linspace(0.12, 5.0, 26):
        above = h + 0.03 + s * rim[1] / np.hypot(rim[0], rim[2]) - height(x + s * rim[0] / 0.905, z + s * rim[2] / 0.905)
        lit = np.minimum(lit, smooth(-0.10 - s * 0.03, 0.10 + s * 0.03, above))
    key = np.clip(n @ rim, 0, 1) * lit
    soft = np.clip(n @ fill, 0, 1)
    up = n[..., 1]
    hollow = smooth(-0.25, 0.9, h)

    col = np.outer(0.35 + 0.65 * hollow, [0.0075, 0.0140, 0.0158]) * (0.35 + 0.65 * up[:, None])
    col += np.outer(soft ** 2, [0.0060, 0.0150, 0.0170])
    col += np.outer(key ** 2.1, [0.030, 0.230, 0.232]) * 1.15
    col += np.outer(key ** 9, [0.16, 0.30, 0.29]) * 0.5
    # contour lines, thinner where the land is flat
    gap = 0.22
    slope = np.hypot(hx, hz) + 0.05
    base = height(x, z)
    dist = np.abs((base / gap + 0.5) % 1 - 0.5) * gap / slope
    width = (z + cam["back"]) / cam["f"] * 0.5
    line = (1 - smooth(width * 0.5, width * 1.5, dist)) * smooth(0.14, 0.4, slope) * smooth(9, 5, z)
    col += np.outer(line * (0.35 + key * 2.0), [0.020, 0.085, 0.088])
    # a pool of light over the part that is used
    col *= (0.22 + 0.78 * np.exp(-((x - 0.2) / 6.2) ** 4 - ((z - 2.6) / 5.5) ** 4))[:, None]
    # haze
    fog = 1 - np.exp(-np.maximum(z - 6.0, 0) * 0.10)
    haze = np.array([0.0028, 0.0085, 0.0095])
    col = col * (1 - fog[:, None]) + haze * fog[:, None]
    # sky
    glow = np.exp(-((ys - cam["top"]) / 90.0) ** 2)
    col = np.where(sky[:, None], np.outer(glow, [0.002, 0.007, 0.008]) + [0.0015, 0.0028, 0.0032], col)
    return col


def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def station(img, view):
    """A lattice mast and a hut with lit windows, on the finished picture."""
    cam, over = CAMERAS[view], 4
    k = img.width / cam["w"] * over
    layer = Image.new("RGBA", (img.width * over, img.height * over))
    lamp = Image.new("RGBA", layer.size)
    pen, light = ImageDraw.Draw(layer), ImageDraw.Draw(lamp)

    def at(dx, y, dz):
        d = STATION[2] + dz + cam["back"]
        return (cam["x"] + (STATION[0] + dx) * cam["f"] / d) * k, (cam["top"] + cam["f"] * (cam["up"] - y) / d) * k

    s = cam["f"] / (STATION[2] + cam["back"]) * k
    # Hut, seen from above at an angle, with its shadow
    x0, x1, z0, z1, h = 0.24, 0.62, -0.16, 0.16, 0.22
    foot = float(height(np.array(STATION[0]), np.array(STATION[2])))
    pen.polygon([at(x0, foot, z0), at(x1, foot, z0), at(x1 + .3, foot, z0 - .16), at(x1 + .3, foot, z1 - .16), at(x1, foot, z1)], fill="#0a1b1eaa")
    pen.polygon([at(x0, foot, z0), at(x1, foot, z0), at(x1, h, z0), at(x0, h, z0)], fill="#10252a")
    pen.polygon([at(x0 - .03, h, z0 - .03), at(x1 + .03, h, z0 - .03), at(x1 + .03, h + .02, z1), at(x0 - .03, h + .02, z1)], fill="#3f7d80")
    pen.line([at(x0 - .03, h, z0 - .03), at(x1 + .03, h, z0 - .03)], fill="#8fd3d3", width=max(1, int(s * 0.012)))
    for left in (0.30, 0.45):
        box = [at(left, 0.15, z0), at(left + 0.09, 0.075, z0)]
        pen.rectangle([*box[0], *box[1]], fill="#ffcb8c")
        light.rectangle([*box[0], *box[1]], fill="#ffc078")
    # Mast: three legs that meet at the top, with braces between them
    legs = [(-0.13, 0.05), (0.13, 0.05), (0.02, -0.12)]
    top = STATION[1]

    def leg(i, t):
        dx, dz = legs[i % 3]
        return at(dx * (1 - t * 0.94), foot + (top - foot) * t, dz * (1 - t))

    marks = [0, 0.2, 0.38, 0.54, 0.68, 0.80, 0.90]
    for i, tone in ((0, "#4c8587"), (1, "#5c9b9d"), (2, "#5c9b9d")):
        for a, b in zip(marks, marks[1:]):
            pen.line([leg(i, a), leg(i + 1, b)], fill=tone, width=max(1, int(s * 0.008)))
            pen.line([leg(i + 1, a), leg(i, b)], fill=tone, width=max(1, int(s * 0.008)))
    for i, tone in enumerate(("#c4f3f1", "#6fb0b1", "#93cfcf")):
        pen.line([leg(i, 0), leg(i, 1)], fill=tone, width=max(1, int(s * 0.016)))
    # The light at the top
    tip, glow = at(0, top, 0), Image.new("RGBA", layer.size)
    for draw, r, tone in ((ImageDraw.Draw(glow), 0.055, "#43d3d6"), (pen, 0.028, "#eafffd")):
        draw.ellipse([tip[0] - r * s, tip[1] - r * s, tip[0] + r * s, tip[1] + r * s], fill=tone)
    glow = glow.resize(img.size, Image.LANCZOS)

    layer, lamp = layer.resize(img.size, Image.LANCZOS), lamp.resize(img.size, Image.LANCZOS)
    img = Image.alpha_composite(img.convert("RGBA"), layer)
    for blur in (0.02, 0.07):
        haze = lamp.filter(ImageFilter.GaussianBlur(s / over * blur))
        img = Image.alpha_composite(img, haze)
        img = Image.alpha_composite(img, glow.filter(ImageFilter.GaussianBlur(s / over * blur)))
    return Image.alpha_composite(img, layer).convert("RGB")


if __name__ == "__main__":
    view, ss, path = sys.argv[1], int(sys.argv[2]), sys.argv[3]
    scale = float(sys.argv[4]) if len(sys.argv) > 4 else None
    quality = int(sys.argv[5]) if len(sys.argv) > 5 else 82
    img = render(view, ss, scale)
    H, W, _ = img.shape
    img = img[: H // ss * ss, : W // ss * ss].reshape(H // ss, ss, W // ss, ss, 3).mean((1, 3))
    img = 1 - np.exp(-img * 1.25)
    out = srgb(img)
    out += (np.random.default_rng(3).random(out.shape[:2])[..., None] - 0.5) / 255  # no banding
    picture = Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8))
    station(picture, view).save(path, quality=quality, method=6)
