"""Wraps the portrait around the head built by build-me.mjs -> public/models/me-skin.webp
Run: python scripts/build-me-texture.py portrait.jpg   (needs numpy and opencv)"""
import json, pathlib, sys
import cv2, numpy as np

here = pathlib.Path(__file__).parent
m = json.loads((here / "me-measurements.json").read_text())
photo = cv2.imdecode(np.fromfile(sys.argv[1], np.uint8), 1)
photo = cv2.resize(photo, (800, 1000)).astype(np.float32)
W, H = 2048, 1024
rows = np.array(m["outline"], float)
y = np.linspace(rows[0, 0], rows[-1, 0], H)
L, R = (np.interp(y, rows[:, 0], rows[:, c])[:, None] for c in (1, 2))
angle = (np.linspace(0, 1, W)[None] - 0.5) * 2 * np.pi
deg = np.degrees(np.abs(angle))
rng = np.random.default_rng(3)
step = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))

# Past EDGE degrees the camera barely saw the surface: mirror the last visible strip, then grow hair.
EDGE = 72
seen = np.where(deg < EDGE, deg, np.maximum(2 * EDGE - deg, 25)) * np.sign(angle)
inset = np.clip((R - L) * 0.012, 0, 2.5)
x = (L + R) / 2 + ((R - L) / 2 - inset) * np.sin(np.radians(seen))
ys = np.repeat(y[:, None], W, 1)
wrap = cv2.remap(photo, x.astype(np.float32), np.clip(ys, 113, 414).astype(np.float32), cv2.INTER_LANCZOS4)
wrap = np.clip(wrap + 0.5 * (wrap - cv2.GaussianBlur(wrap, (0, 0), 3)), 0, 255)

def strands(sx, sy):  # soft streaks, like short hair combed down
    n = cv2.GaussianBlur(np.tile(rng.normal(size=(H, W // 2)), (1, 2)).astype(np.float32), (0, 0), sigmaX=sx, sigmaY=sy)
    return n / n.std()
hair = np.array([34, 30, 31], np.float32) + (strands(1.4, 7) * 7 + strands(4, 16) * 4)[..., None]
skin = np.array([112, 146, 205], np.float32) + (strands(5, 5) * 2)[..., None]
Y = ys + strands(3, 3) * 2.5
nape = 345 - 12 * step(100, 180, deg)
grown = 1 - step(nape - 9, nape + 9, Y)                                  # hair above the nape line
beard = (1 - step(84, 100, deg)) * step(318, 340, Y)                     # beard follows the jaw to the ear
stubble = np.clip(0.72 + strands(1.1, 3) * 0.18, 0, 1)
cover = np.maximum(grown, beard * stubble)[..., None]
sides = skin * (1 - cover) + np.clip(hair, 8, 90) * cover
blend = step(EDGE - 4, EDGE + 6, deg + strands(6, 12) * 1.5)[..., None]
# Photo background must never leak in: hair is never bright or blue-green.
leak = ((wrap[..., 1] > 62) & (wrap[..., 1] > wrap[..., 2] + 8) & (ys < 165)).astype(np.float32)
leak = cv2.GaussianBlur(cv2.dilate(leak, np.ones((25, 25))), (0, 0), 6)
crown = np.maximum(1 - step(113, 121, ys), np.clip(leak * 1.5, 0, 1))[..., None]
out = wrap * (1 - blend) + sides * blend
out = out * (1 - crown) + np.clip(hair, 8, 90) * crown
under = step(409, 415, ys)[..., None]
out = out * (1 - under) + np.clip(hair, 8, 90) * under
# The real ears, with the background around them filled in with ear skin.
for x0, y0, x1, y1, u0, v0, du, dv in m["ears"].values():
    crop = photo[y0:y1, x0:x1].astype(np.uint8)
    b, g_, r = [crop[..., c].astype(int) for c in range(3)]
    keep = ((r - b) > 22) & (r > 120)
    keep = cv2.erode(cv2.morphologyEx(keep.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3))), np.ones((2, 2)))
    filled = cv2.inpaint(crop, 1 - keep, 4, cv2.INPAINT_TELEA)
    ax, ay, aw, ah = (round(v) for v in (u0 * W, v0 * H, du * W, dv * H))
    out[ay:ay + ah, ax:ax + aw] = cv2.resize(filled, (aw, ah), interpolation=cv2.INTER_CUBIC)
ok, data = cv2.imencode(".webp", np.clip(out, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 88])
assert ok
data.tofile(str(here.parent / "public/models/me-skin.webp"))
print("me-skin.webp", len(data) // 1024, "KB")
