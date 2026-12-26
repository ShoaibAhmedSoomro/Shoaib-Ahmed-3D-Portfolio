"""Wraps the portrait around the head built by build-me.mjs -> public/models/me-skin-3.webp and me-neck-2.webp
Run: python scripts/build-me-texture.py portrait.jpg   (needs numpy and opencv)"""
import json, pathlib, sys
import cv2, numpy as np

here = pathlib.Path(__file__).parent
m = json.loads((here / "me-measurements.json").read_text())
Z = 3  # working pixels per measured pixel
photo = cv2.imdecode(np.fromfile(sys.argv[1], np.uint8), 1)
# Zoom, turn and shift the photo so its pupils land where the measurements expect them.
eyes = np.array(m["eyes"], np.float32)
move = cv2.estimateAffinePartial2D(eyes[:2], eyes[2:])[0]
photo = cv2.warpAffine(photo, move * Z, (800 * Z, 560 * Z), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
W, H = 2048, 1024
rows = np.array(m["outline"], float)
y = np.linspace(rows[0, 0], rows[-1, 0], H)
L, R = (np.interp(y, rows[:, 0], rows[:, c])[:, None] for c in (1, 2))
angle = (np.linspace(0, 1, W)[None] - 0.5) * 2 * np.pi
deg = np.degrees(np.abs(angle))
rng = np.random.default_rng(3)
step = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))

# Past EDGE degrees the camera barely saw the surface: mirror the last visible strip, then grow hair.
EDGE = 77
seen = np.where(deg < EDGE, deg, np.maximum(2 * EDGE - deg, 25)) * np.sign(angle)
inset = np.clip((R - L) * 0.012, 0, 2.5)
x = (L + R) / 2 + ((R - L) / 2 - inset) * np.sin(np.radians(seen))
ys = np.repeat(y[:, None], W, 1)
wrap = cv2.remap(photo, (x * Z).astype(np.float32), (np.clip(ys, 121, 414) * Z).astype(np.float32), cv2.INTER_LANCZOS4)
wrap = np.clip(wrap + 0.5 * (wrap - cv2.GaussianBlur(wrap, (0, 0), 3)), 0, 255)

def strands(sx, sy):  # soft streaks, like short hair combed down
    n = cv2.GaussianBlur(np.tile(rng.normal(size=(H, W // 2)), (1, 2)).astype(np.float32), (0, 0), sigmaX=sx, sigmaY=sy)
    return n / n.std()
hair = np.array([26, 23, 23], np.float32) + (strands(1.4, 7) * 7 + strands(4, 16) * 4)[..., None]
# Seen from above, the rows shrink to a point: lay the crown's strands flat, combed sideways as in the photo.
flat = cv2.GaussianBlur(rng.normal(size=(1200, 1200)).astype(np.float32), (0, 0), sigmaX=9, sigmaY=1.6)
radius = np.sqrt(ys - rows[0, 0]) * 13 * 6
flat = cv2.remap(flat / flat.std(), (600 + radius * np.sin(angle)).astype(np.float32), (600 + radius * np.cos(angle)).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
top = (1 - step(132, 150, ys))[..., None]
hair = hair * (1 - top) + (np.array([26, 23, 23], np.float32) + flat[..., None] * 9) * top
skin = np.array([122, 153, 208], np.float32) + (strands(5, 5) * 2)[..., None]
Y = ys + strands(3, 3) * 2.5
nape = 345 - 12 * step(100, 180, deg)
grown = 1 - step(nape - 9, nape + 9, Y)                                  # hair above the nape line
jaw = np.interp(ys, [335, 365, 392, 415], [106, 95, 82, 70])
beard = (1 - step(jaw - 10, jaw + 6, deg)) * step(318, 340, Y)                     # beard follows the jaw to the ear
# From 55 degrees the photo is a smear of a few pixels. Keep only where it is dark, and redraw that as single hairs on even skin.
soft = cv2.GaussianBlur(wrap, (0, 0), sigmaX=12, sigmaY=5)
seen_hair = (1 - step(62, 112, soft.mean(2))) * (1 - 0.45 * step(285, 320, ys))
sideburn = step(272, 312, ys) * (1 - step(98, 106, deg))
drawn = np.maximum(grown * (1 - 0.42 * sideburn), 0.52 * beard)
hairs = seen_hair + (drawn - seen_hair) * step(66, 82, deg)
cover = step(-0.5, 0.5, (hairs - 0.5) * 1.9 + np.clip(strands(0.75, 3.6), -1.6, 1.6) * 0.28)
cover = (cover * (1 - 0.25 * np.maximum(sideburn, step(330, 345, ys)) * (deg < 106)))[..., None]
sides = skin * (1 - cover) + np.clip(hair, 8, 90) * cover
blend = step(59, 74, deg + strands(6, 12) * 1.5)[..., None]
# The grey photo background must never leak in: hair is never that bright, skin never that blue.
leak = ((wrap[..., 1] > 75) & (wrap[..., 0] > wrap[..., 2] - 4) & (ys < 262) & (deg > 40)).astype(np.float32)
leak = cv2.GaussianBlur(cv2.dilate(leak, np.ones((25, 25))), (0, 0), 6)
crown = np.maximum(1 - step(121, 129, ys), np.clip(leak * 1.5, 0, 1))[..., None]
out = wrap * (1 - blend) + sides * blend
out = out * (1 - crown) + np.clip(hair, 8, 90) * crown
under = step(409, 415, ys)[..., None]
out = out * (1 - under) + np.clip(hair, 8, 90) * under
def spread(image, keep):  # fill everything outside keep with the nearest kept colours, softly
    keep = keep.astype(np.float32)
    out, know = image * keep[..., None], keep.copy()
    for s in (3, 8, 20, 60):
        w = cv2.GaussianBlur(keep, (0, 0), s)
        soft = cv2.GaussianBlur(image * keep[..., None], (0, 0), s) / np.maximum(w, 1e-4)[..., None]
        new = (know == 0) & (w > 0.02)
        out[new], know[new] = soft[new], 1
    out[know == 0] = image[keep > 0].mean(0)
    return out
# The real ears, with the background around them filled in with ear skin.
for x0, y0, x1, y1, u0, v0, du, dv in m["ears"].values():
    crop = photo[y0 * Z:y1 * Z, x0 * Z:x1 * Z].astype(np.uint8)
    b, g_, r = [crop[..., c].astype(int) for c in range(3)]
    keep = ((r - b) > 22) & (r > 120)
    keep = cv2.erode(cv2.morphologyEx(keep.astype(np.uint8), cv2.MORPH_OPEN, np.ones((7, 7))), np.ones((5, 5)))
    filled = spread(crop, keep)
    ax, ay, aw, ah = (round(v) for v in (u0 * W, v0 * H, du * W, dv * H))
    out[ay:ay + ah, ax:ax + aw] = cv2.resize(filled, (aw, ah), interpolation=cv2.INTER_CUBIC)
# The real neck: only the skin between the beard and the open shirt, continued to the sides.
x0, y0, x1, y1 = m["neck"]
V = np.array(m["opening"], float)
ny, nx = np.mgrid[y0 * Z:y1 * Z, x0 * Z:x1 * Z] / Z
jaw = np.interp(nx, rows[rows[:, 0] > 330][:, 1], rows[rows[:, 0] > 330][:, 0], left=0)
jaw = np.where(nx > 403, np.interp(-nx, -rows[rows[:, 0] > 330][:, 2], rows[rows[:, 0] > 330][:, 0], left=0), jaw)
skin_only = (ny > jaw + 10) & (nx > np.interp(ny, V[:, 0], V[:, 1]) + 3.5) & (nx < np.interp(ny, V[:, 0], V[:, 2]) - 3.5) & (ny < 503)
neck = spread(photo[y0 * Z:y1 * Z, x0 * Z:x1 * Z], skin_only)
neck *= (1 - 0.2 * (1 - step(-4, 16, ny - np.maximum(jaw, 375))))[..., None]  # the jaw's shadow
neck *= (1 - 0.15 * step(50, 76, np.abs(nx - 403.5)))[..., None]

for name, image in ("me-skin-3", out), ("me-neck-2", neck):
    ok, data = cv2.imencode(".webp", np.clip(image, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 90])
    assert ok
    data.tofile(str(here.parent / f"public/models/{name}.webp"))
    print(name, len(data) // 1024, "KB")
