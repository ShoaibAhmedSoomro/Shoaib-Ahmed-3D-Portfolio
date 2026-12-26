"""Wraps the portrait around the head built by build-me.mjs -> public/models/me-skin-5.webp and me-neck-2.webp
Run: python scripts/build-me-texture.py portrait.jpg [side-photos/ points.json]   (needs numpy and opencv)
The side photos are named after the cameras in me-measurements.json; points.json comes from build-me.mjs."""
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
skin = np.array([122, 153, 208], np.float32) * (1 - 0.3 * step(362, 396, ys))[..., None] + (strands(5, 5) * 2)[..., None]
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
# Side photos: every point of the head and ears looks itself up in the photos that saw it best, through their solved cameras.
def side_photos(folder, points):
    shapes = {k: (np.array(v["P"], float).reshape(-1, 3), np.array(v["I"]).reshape(-1, 3) if "I" in v else None) for k, v in points.items()}
    n = int(len(shapes["head"][0]) ** 0.5)
    q = np.arange(n * n).reshape(n, n)
    quads = np.concatenate([np.stack([q[:-1, :-1], q[1:, :-1], q[:-1, 1:]], -1).reshape(-1, 3), np.stack([q[:-1, 1:], q[1:, :-1], q[1:, 1:]], -1).reshape(-1, 3)])
    shapes["head"] = (shapes["head"][0], quads)
    eyes = []
    for name, c in {**m["cameras"], **m["views"]}.items():
        path = next(pathlib.Path(folder).glob(f"{name}.*"), None)
        if path is None: continue
        image = cv2.imdecode(np.fromfile(path, np.uint8), 1).astype(np.float32)
        if name in m["views"]: image = image[:, ::-1].copy()
        high, wide = image.shape[:2]
        turn, move, f = cv2.Rodrigues(np.array(c[:3]))[0], np.array(c[3:6]), c[6] * 1000 if len(c) > 6 else m["focal"]
        def see(p, turn=turn, move=move, f=f, high=high, wide=wide):
            v = p @ turn.T + move
            d = np.maximum(-v[..., 2], 0.3)
            return wide / 2 + f * v[..., 0] / d, high / 2 - f * v[..., 1] / d, d
        depth = np.full(image.shape[:2], 99, np.float32)
        faces = []
        for p, index in shapes.values():
            x, y_, d = see(p)
            faces.append((np.stack([x, y_], -1)[index], d[index].mean(1)))
        # The ear in the photo is a little larger than the model's: widen its shadow so none of it lands on the head.
        ear_print = np.zeros(image.shape[:2], np.uint8)
        for k, (p, index) in shapes.items():
            if k != "head":
                x, y_, d = see(p)
                for t in np.stack([x, y_], -1)[index]: cv2.fillConvexPoly(ear_print, np.round(t * 8).astype(np.int32), 1, shift=3)
        ear_print = np.clip(cv2.distanceTransform(1 - ear_print, cv2.DIST_L2, 5) * 960 / wide / 22 - 1.5, 0, 1).astype(np.float32)
        corners, far = np.concatenate([a for a, _ in faces]), np.concatenate([b for _, b in faces])
        for i in np.argsort(-far): cv2.fillConvexPoly(depth, np.round(corners[i] * 8).astype(np.int32), float(far[i]), shift=3)
        eyes.append((name, image, see, depth, -turn.T @ move, ear_print))
    return eyes

def look(eyes, p, normal, power=3, head=False):
    total, weight = np.zeros(p.shape, np.float32), np.zeros(p.shape[:-1], np.float32)
    for name, image, see, depth, eye, ear_print in eyes:
        x, y_, d = see(p)
        to = eye - p
        facing = (normal * to).sum(-1) / np.linalg.norm(to, axis=-1)
        mx, my = x.astype(np.float32), y_.astype(np.float32)
        # Hidden points, and points at the photo's or the head's edge, do not count.
        front = cv2.remap(depth, mx, my, cv2.INTER_NEAREST, borderValue=0) > d - 0.06
        inside = np.clip(np.minimum(np.minimum(x, image.shape[1] - 1 - x), np.minimum(y_, image.shape[0] - 1 - y_)) / 40, 0, 1)
        seen = cv2.remap(image, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE).reshape(p.shape)
        wall = (seen.mean(-1) > 118) & (seen[..., 0] > seen[..., 2] - 14)  # the room behind him is pale and bluish, he never is
        if wall.ndim == 2: wall = cv2.dilate(wall.astype(np.uint8), np.ones((9, 9))) > 0
        w = np.clip((facing - 0.28) / 0.72, 0, 1) ** power * front.reshape(facing.shape) * inside * ~wall
        if head: w = w * cv2.remap(ear_print, mx, my, cv2.INTER_LINEAR)
        w = cv2.GaussianBlur(w.astype(np.float32), (0, 0), 6) * (w > 0) if w.ndim == 2 else w
        total += cv2.remap(image, mx, my, cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REPLICATE).reshape(p.shape) * w[..., None]
        weight += w
    return total / np.maximum(weight, 1e-5)[..., None], weight

if len(sys.argv) > 3:
    points = json.loads(pathlib.Path(sys.argv[3]).read_text())
    eyes = side_photos(sys.argv[2], points)
    grid = np.array(points["head"]["P"], np.float32).reshape(257, 257, 3)
    gx, gy = np.meshgrid(np.linspace(0, 256, W, dtype=np.float32), np.linspace(0, 256, H, dtype=np.float32))
    p = cv2.remap(grid, gx, gy, cv2.INTER_CUBIC)
    normal = np.cross(np.gradient(p, axis=0), np.gradient(p, axis=1))
    normal /= np.maximum(np.linalg.norm(normal, axis=-1, keepdims=True), 1e-9)
    normal *= np.sign((normal * (p - [0, -0.2, -0.1])).sum(-1, keepdims=True))
    lum = lambda c: c @ np.array([0.114, 0.587, 0.299], np.float32)
    # Phone light to studio light, photo by photo: match the skin where both know it, a ring down each cheek.
    gains = {}
    for i, (name, image, *rest) in enumerate(eyes):
        if name in ("6", "7"): continue
        color, sure = look([eyes[i]], p, normal, head=True)
        ring = (deg > 40) & (deg < 58) & ((angle > 0) * np.ones_like(deg) == (name in ("8", "9"))) & (ys > 272) & (ys < 318) & (sure > 0.05)
        gains[name] = np.median(wrap[ring], 0) / np.median(color[ring], 0)
        eyes[i] = (name, image * gains[name].astype(np.float32), *rest)
    for i, (name, image, *rest) in enumerate(eyes):
        if name in ("6", "7"): eyes[i] = (name, image * ((gains["8"] + gains["10"]) / 2).astype(np.float32), *rest)
    print("gains", {k: np.round(v, 2).tolist() for k, v in gains.items()})
    pick = lambda *names: [e for e in eyes if e[0] in names]
    seen_side, trust = look(pick("8", "9", "10", "11"), p, normal, head=True)
    # On his right the two sharper photos know the hair, the ear's surroundings and the nape best.
    sharp, sharp_trust = look(pick("12", "13"), p, normal, head=True)
    better = np.maximum(step(312, 285, ys), step(86, 98, deg)) * (angle < 0) * np.clip(sharp_trust / 0.12, 0, 1)
    better = cv2.GaussianBlur(better.astype(np.float32), (0, 0), 7)
    # Unseen pixels are black: borrow from the other set before mixing, or their edge shows as a line.
    blind, sharp_blind = trust < 0.03, sharp_trust < 0.03
    seen_side, sharp = np.where((blind & ~sharp_blind)[..., None], sharp, seen_side), np.where((sharp_blind & ~blind)[..., None], seen_side, sharp)
    seen_side = seen_side * (1 - better[..., None]) + sharp * better[..., None]
    trust = np.where(angle < 0, np.maximum(trust, sharp_trust), trust)
    lit = np.clip(seen_side, 0, 255)
    # What one side's photos missed, mostly behind the ear, the other side's saw: mirror it.
    calm = lit.copy()  # but not the mole on the left of his neck
    x, y_, _ = eyes[[e[0] for e in eyes].index("9")][2](p)
    mole = cv2.GaussianBlur((((x - 753) ** 2 + (y_ - 915) ** 2 < 20 ** 2) & (angle > 0)).astype(np.float32), (0, 0), 3)[..., None]
    calm = calm * (1 - mole) + cv2.GaussianBlur(calm, (0, 0), 16) * mole
    swap, swap_trust = calm[:, ::-1], trust[:, ::-1]
    take = np.clip((0.12 - trust) / 0.1, 0, 1) * step(84, 94, deg) * (swap_trust > trust)
    take = cv2.GaussianBlur(take.astype(np.float32), (0, 0), 4)[..., None]
    lit, trust = lit * (1 - take) + swap * take, np.maximum(trust, swap_trust * (take[..., 0] > 0.5))
    # Under and round the ear no photo sees the head: carry the colours next to it inwards.
    hole = (cv2.GaussianBlur(trust.astype(np.float32), (0, 0), 5) < 0.1) & (deg > 78) & (deg < 128) & (ys > 250) & (ys < 372)
    ring = (trust >= 0.2) & (deg > 60) & (deg < 150) & (ys > 235) & (ys < 385) & (lum(lit) > 88)
    small = lambda a: cv2.resize(a.astype(np.float32), (W // 4, H // 4), interpolation=cv2.INTER_AREA)
    near, sum_ = small(lit * ring[..., None]), small(ring)
    lit_hole = np.zeros_like(near)
    known = np.zeros(sum_.shape, bool)
    for s_ in (2, 5, 12, 30):
        a, b_ = cv2.GaussianBlur(near, (0, 0), s_), cv2.GaussianBlur(sum_, (0, 0), s_)
        new = ~known & (b_ > 0.03)
        lit_hole[new] = (a / np.maximum(b_, 1e-6)[..., None])[new]
        known |= new
    lit_hole = cv2.GaussianBlur(cv2.resize(lit_hole, (W, H), interpolation=cv2.INTER_CUBIC), (0, 0), 26)
    soft_hole = cv2.GaussianBlur(cv2.dilate(hole.astype(np.uint8), np.ones((41, 41))).astype(np.float32), (0, 0), 14)[..., None]
    lit = np.where((hole & (trust < 0.1))[..., None], lit_hole, lit)
    lit = lit * (1 - soft_hole) + lit_hole * soft_hole
    dot = np.exp(-((x - 753) ** 2 + (y_ - 915) ** 2) / 34) * (angle > 0)  # his mole, which the filling would wash out
    lit = lit * (1 - 0.62 * dot[..., None])
    trust = np.where((soft_hole[..., 0] > 0.01) & (deg > 72), 1, trust)
    # In the portrait his hair is short and full, in these photos thin over a shining scalp. Keep where it grows
    # and how the strands run, but give it the portrait's density: near black on top, a fade above the ear.
    grows = np.zeros((H, W), np.float32)
    for name, _, see, *rest in eyes:
        if name in ("9", "12"):
            loop = np.zeros(_.shape[:2], np.uint8)
            cv2.fillPoly(loop, [np.array(m["hairline"][name])], 1)
            x, y_, d = see(p)
            half = (angle > 0 if name == "9" else angle < 0) & (deg > 50) & (deg < 150)
            grows += cv2.remap(cv2.GaussianBlur(loop.astype(np.float32), (0, 0), 5), x.astype(np.float32), y_.astype(np.float32), cv2.INTER_LINEAR) * half
    grows = np.maximum(grows, grows[:, ::-1] * step(92, 100, deg))
    # Towards the face the portrait's own hairline takes over.
    grows = np.maximum(grows, step(-3, 5, deg - np.interp(ys, [150, 200, 230, 250, 268], [40, 51, 58, 63, 76])) * step(272, 258, ys))
    # Where hair grows but no photo reached, drawn strands fill in.
    known = cv2.GaussianBlur(cv2.erode((trust > 0.05).astype(np.float32), np.ones((9, 9))), (0, 0), 5)
    gap = ((1 - known) * grows)[..., None]
    lit = lit * (1 - gap) + np.clip(hair, 8, 90) * gap
    tone = lum(lit)
    trust = np.maximum(trust, grows * (deg < 150))
    # Bring each neighbourhood to the wanted darkness and keep the real strands within it.
    around = cv2.GaussianBlur(tone, (0, 0), 14)
    wanted = np.interp(ys, [150, 205, 235, 262, 290], [24, 26, 40, 66, 98])
    wanted = wanted + (25 - wanted) * step(100, 122, deg)
    detail = np.clip(tone / np.maximum(around, 8), 0.3, 1.5)[..., None]
    warm = np.clip((wanted - 25) / 75, 0, 1)[..., None]
    hue = np.array([1.0, 0.95, 0.98], np.float32) * (1 - warm) + np.array([0.74, 0.95, 1.24], np.float32) * warm
    cut = wanted[..., None] * hue * detail
    lit = lit * (1 - grows[..., None]) + cut * grows[..., None]
    # The portrait knows his hairline from the front, so it keeps the temples; the cheeks change over sooner.
    turn_over = 47 + 8 * step(292, 276, ys) + 4 * step(240, 225, ys)
    use = step(0, 13, deg - turn_over + strands(6, 12) * 1.2) * np.clip(trust / 0.05, 0, 1) * step(150, 172, ys)
    use = cv2.GaussianBlur(use.astype(np.float32), (0, 0), 5)[..., None]

    # Past the photos' reach skin and hair carry on with the drawn version, in the same colours.
    out = out * (1 - use) + lit * use
    ear_tone = None
    for name, (u0, v0, du, dv) in reversed(m["ears"].items()):
        ear = points[name]
        q, nq = np.array(ear["P"], np.float32).reshape(-1, 1, 3), np.array(ear["N"], np.float32).reshape(-1, 1, 3)
        sign = 0 if name == "earL" else 1
        uv = np.array(ear["UV"]).reshape(-1, 2)
        ax, ay, aw, ah = (round(v) for v in (u0 * W, v0 * H, du * W, dv * H))
        px = np.round((uv - [u0, v0]) / [du, dv] * [aw - 1, ah - 1]).astype(int)
        # Spread the front face's points over the map, then let every pixel look itself up.
        outer = nq[:, 0] @ (np.array(m["ear"]["n"]) * [1 if sign else -1, 1, 1]) > 0.25
        blur = lambda a, s: cv2.GaussianBlur(a, (0, 0), s)
        at, way, count = np.zeros((ah, aw, 3), np.float32), np.zeros((ah, aw, 3), np.float32), np.zeros((ah, aw), np.float32)
        np.add.at(at, (px[outer, 1], px[outer, 0]), q[outer, 0])
        np.add.at(way, (px[outer, 1], px[outer, 0]), nq[outer, 0])
        np.add.at(count, (px[outer, 1], px[outer, 0]), 1)
        n_ = np.maximum(blur(count, 2), 1e-6)[..., None]
        at, way = blur(at, 2) / n_, blur(way, 2) / n_
        color, sure = look(pick("7", "8", "9") if sign else pick("10", "11", "12", "13"), at.astype(np.float32), way / np.maximum(np.linalg.norm(way, axis=-1, keepdims=True), 1e-6), 2)
        keep = cv2.erode(((sure > 0.03) & (n_[..., 0] > 0.02)).astype(np.uint8), np.ones((5, 5)))
        # Along the rim only skin counts: no hair or wall from behind the ear.
        middle = cv2.erode(keep, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (45, 45)))
        fleshy = (color.mean(-1) > 0.74 * np.median(color.mean(-1)[middle > 0])) & (color[..., 2] - color[..., 0] > 34)
        keep = cv2.morphologyEx((keep & (middle | fleshy)).astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5)))
        keep &= (color[..., 2] - color[..., 0] > 16)
        filled = spread(color, keep)
        # Both ears in one light: the left one's.
        middle_tone = np.median(filled[keep > 0], 0)
        ear_tone = middle_tone if ear_tone is None else ear_tone
        filled = filled * (ear_tone / middle_tone)
        out[ay:ay + ah, ax:ax + aw] = np.clip(filled, 0, 255)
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

for name, image in ("me-skin-5", out), ("me-neck-2", neck):
    ok, data = cv2.imencode(".webp", np.clip(image, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 90])
    assert ok
    data.tofile(str(here.parent / f"public/models/{name}.webp"))
    print(name, len(data) // 1024, "KB")
