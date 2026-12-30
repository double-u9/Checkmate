"""Train the square reader used by the photo scanner.

A small CNN looks at one square (32x32, grey) and names the piece on it. It learns from
boards drawn by this script: many piece sets, colours, blur, noise, glare and bad crops.
It knows flat boards (screenshots, books, photos of a screen). It has never seen a photo
of wooden pieces on a real table, so it cannot be expected to read one.

    python train_squares.py SETS_DIR OUT_DIR [minutes] [squares.pt to go on from]

SETS_DIR holds one PNG strip per piece set, 1536x128 with alpha, in the order
wP wN wB wR wQ wK bP bN bB bR bQ bK. Sets named in HELD_OUT are never trained on;
they only measure how the reader does on pieces it has not met.
"""
import glob, json, os, sys, time
import cv2
import numpy as np
import torch
from torch import nn

HELD_OUT = ["repo", "staunty"]
SKIP = ["skulls"]
S = 64  # square size when drawing
T = 32  # square size the network sees
cv2.setNumThreads(1)


def load(folder):
    sets = {}
    for f in sorted(glob.glob(os.path.join(folder, "*.png"))):
        im = cv2.cvtColor(cv2.imread(f, cv2.IMREAD_UNCHANGED), cv2.COLOR_BGRA2RGBA).astype(np.float32) / 255
        a = im[..., 3]
        g = im[..., :3] @ np.array([.299, .587, .114], np.float32)
        sets[os.path.basename(f)[:-4]] = [(g[:, i * 128:(i + 1) * 128], a[:, i * 128:(i + 1) * 128]) for i in range(12)]
    return sets


def board(rng, pieces, plain=False):
    """One drawn board and its 64 labels. Grey values, 0 to 1."""
    dark = rng.uniform(.12, .75)
    light = min(1., dark + rng.uniform(.1, .6))
    sq = np.where((np.add.outer(np.arange(8), np.arange(8)) % 2) == 0, light, dark).astype(np.float32)
    for _ in range(rng.integers(0, 4)):
        sq[rng.integers(8), rng.integers(8)] = rng.uniform(.2, .95)
    img = np.kron(sq, np.ones((S, S), np.float32))
    if rng.random() < .3:
        img += cv2.resize(rng.normal(0, rng.uniform(.01, .07), (rng.integers(20, 200), rng.integers(8, 60))).astype(np.float32), (8 * S, 8 * S))
    if rng.random() < .4:
        for i in range(8):
            v = float(rng.uniform(0, 1)); fs = float(rng.uniform(.3, .55))
            ink = np.zeros(img.shape, np.uint8)
            cv2.putText(ink, "abcdefgh"[i], (int((i + .78) * S), 8 * S - 4), 0, fs, 255, 1, cv2.LINE_AA)
            cv2.putText(ink, "87654321"[i], (3, i * S + 14), 0, fs, 255, 1, cv2.LINE_AA)
            img += (v - img) * (ink / 255.).astype(np.float32)
    if rng.random() < .2:
        lab = np.array([10, 8, 9, 11, 12, 9, 8, 10] + [7] * 8 + [0] * 32 + [1] * 8 + [4, 2, 3, 5, 6, 3, 2, 4])
        lab[rng.integers(0, 64, 14)] = 0
    else:
        lab = np.where(rng.random(64) < rng.uniform(.2, .8), rng.integers(1, 13, 64), 0)
    scale, dy = rng.uniform(.78, 1.06), rng.uniform(-.04, .04)
    n = int(S * scale)
    # Redraw the set: outlines of white pieces may fade, inner lines of black ones may vanish.
    wlo, whi = (rng.uniform(0, .7) if rng.random() < .6 else rng.uniform(0, .15)), rng.uniform(.85, 1)
    blo, bhi = rng.uniform(0, .5), (rng.uniform(.5, .75) if rng.random() < .5 else rng.uniform(.8, 1))
    # Modern sets are shaded, softer or slimmer than the old ones: bend and shade the drawings a little.
    bend = np.float32([[1 + rng.normal(0, .07), rng.normal(0, .04), 0], [rng.normal(0, .03), 1 + rng.normal(0, .07), 0]]) if rng.random() < .7 else None
    fat = int(rng.integers(-2, 3)) if rng.random() < .4 else 0
    ramp = 1 - rng.uniform(0, .35) * np.linspace(0, 1, 128, dtype=np.float32)[(None, slice(None)) if rng.random() < .5 else (slice(None), None)]
    if rng.random() < .5: ramp = ramp[::-1, ::-1]
    shade = rng.random() < .5
    # Many modern sets draw black as the white piece in dark grey, with an outline darker still.
    recolour = rng.random() < .45; edge = rng.uniform(0, .2); fill = edge + rng.uniform(.12, .38)
    shadow = rng.random() < .25
    cache = {}
    for k in np.flatnonzero(lab):
        p = int(lab[k]) - 1
        if p not in cache:
            g, a = pieces[p]
            if recolour and p > 5: g, a = pieces[p - 6]; g = g * (fill - edge) + edge
            else: g = g * (whi - wlo) + wlo if p < 6 else g * (bhi - blo) + blo
            if fat:
                ker = np.ones((abs(fat) + 1,) * 2, np.uint8); grown = cv2.dilate(a, ker) if fat > 0 else cv2.erode(a, ker)
                g = np.where(a > .5, g, (wlo if p < 6 else blo)) if fat > 0 else g; a = grown
            if shade: g = g * ramp
            if bend is not None:
                b = bend.copy(); b[:, 2] = 64 - b[:, :2] @ np.float32([64, 64])
                g = cv2.warpAffine(g, b, (128, 128), borderMode=cv2.BORDER_REPLICATE); a = cv2.warpAffine(a, b, (128, 128))
            cache[p] = cv2.resize(g, (n, n), interpolation=cv2.INTER_AREA), cv2.resize(a, (n, n), interpolation=cv2.INTER_AREA)
        g, a = cache[p]
        cy, cx = (k // 8 + .5 + dy) * S, (k % 8 + .5) * S
        y, x = int(cy - n / 2), int(cx - n / 2)
        y0, x0, y1, x1 = max(y, 0), max(x, 0), min(y + n, 8 * S), min(x + n, 8 * S)
        g, a = g[y0 - y:y1 - y, x0 - x:x1 - x], a[y0 - y:y1 - y, x0 - x:x1 - x]
        if shadow:
            r = img[y0:y1, x0:x1]; sh = np.roll(a, (3, 2), (0, 1)); r *= 1 - .35 * sh
        img[y0:y1, x0:x1] = img[y0:y1, x0:x1] * (1 - a) + g * a
    for k in np.flatnonzero(lab == 0):
        if rng.random() < .05:
            cv2.circle(img, (int((k % 8 + .5) * S), int((k // 8 + .5) * S)), int(rng.uniform(7, 14)), float(rng.uniform(0, .8)), -1, cv2.LINE_AA)
    if rng.random() < .25:
        over = img.copy(); a, b = (rng.uniform(.5, 7.5, 2) * S).astype(int), (rng.uniform(.5, 7.5, 2) * S).astype(int)
        cv2.arrowedLine(over, tuple(map(int, a)), tuple(map(int, b)), float(rng.uniform(.2, .8)), int(rng.uniform(6, 16)), cv2.LINE_AA, tipLength=.15)
        img = img * .35 + over * .65
    # The crop is never perfect.
    j = 0 if plain else rng.choice([.02, .06, .12, .17])
    src = np.array([[0, 0], [8 * S, 0], [8 * S, 8 * S], [0, 8 * S]], np.float32) + rng.normal(0, j * S + 1e-6, (4, 2)).clip(-.25 * S, .25 * S).astype(np.float32)
    small = T * 8
    M = cv2.getPerspectiveTransform(src, np.array([[0, 0], [small, 0], [small, small], [0, small]], np.float32))
    img = cv2.warpPerspective(cv2.blur(img, (2, 2)), M, (small, small), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=float(rng.uniform(0, 1)))
    if not plain:
        if rng.random() < .5:
            q = int(8 * rng.uniform(13, 32)); img = cv2.resize(cv2.resize(img, (q, q), interpolation=cv2.INTER_AREA), (small, small), interpolation=cv2.INTER_LINEAR)
        if rng.random() < .4: img = cv2.GaussianBlur(img, (0, 0), rng.uniform(.3, 1.5))
        if rng.random() < .5:
            yy, xx = np.mgrid[0:1:small * 1j, 0:1:small * 1j].astype(np.float32); t = rng.uniform(0, 6.28)
            img = img * (1 + rng.uniform(0, .5) * (np.cos(t) * (xx - .5) + np.sin(t) * (yy - .5)))
            if rng.random() < .4:
                gx, gy, r = rng.random(), rng.random(), rng.uniform(.1, .4)
                img = img + rng.uniform(.1, .45) * np.exp(-((xx - gx) ** 2 + (yy - gy) ** 2) / (2 * r * r))
            if rng.random() < .3:
                f = rng.uniform(40, 200); img = img + rng.uniform(.01, .06) * np.sin(f * (np.cos(t) * xx + np.sin(t) * yy))
        if rng.random() < .4: img = img.clip(0, 1) ** rng.uniform(.6, 1.6)
        if rng.random() < .5: img = img + rng.normal(0, rng.uniform(.005, .07), img.shape)
        if rng.random() < .4:
            ok, e = cv2.imencode(".jpg", (img.clip(0, 1) * 255).astype(np.uint8), [1, int(rng.integers(20, 90))]); img = cv2.imdecode(e, 0) / 255.
    img = img.clip(0, 1).astype(np.float32)
    return img, lab


def squares(img):
    img = (img - img.mean()) / (img.std() + 1e-4)
    return img.reshape(8, T, 8, T).transpose(0, 2, 1, 3).reshape(64, 1, T, T)


class Boards(torch.utils.data.IterableDataset):
    def __init__(self, sets): self.sets = list(sets.values())

    def __iter__(self):
        w = torch.utils.data.get_worker_info(); rng = np.random.default_rng([int(time.time()), w.id if w else 0])
        while True:
            img, lab = board(rng, self.sets[rng.integers(len(self.sets))])
            yield squares(img), lab.astype(np.int64)


def net():
    def c(i, o): return [nn.Conv2d(i, o, 3, padding=1), nn.BatchNorm2d(o), nn.ReLU(), nn.MaxPool2d(2)]
    return nn.Sequential(*c(1, 24), *c(24, 48), *c(48, 96), *c(96, 128), nn.Flatten(), nn.Dropout(.3), nn.Linear(512, 13))


@torch.no_grad()
def measure(m, sets, n=60, plain=False, seed=7):
    m.eval(); out = {}
    for name, p in sets.items():
        rng = np.random.default_rng(seed); ok = tot = whole = 0; bad = {}
        for _ in range(n):
            img, lab = board(rng, p, plain); y = m(torch.from_numpy(squares(img))).argmax(1).numpy()
            ok += (y == lab).sum(); tot += 64; whole += (y == lab).all()
            for a, b in zip(lab[y != lab], y[y != lab]): k = ".PNBRQKpnbrqk"[a] + ">" + ".PNBRQKpnbrqk"[b]; bad[k] = bad.get(k, 0) + 1
        out[name] = dict(squares=round(ok / tot, 4), boards=round(whole / n, 3), worst=sorted(bad.items(), key=lambda t: -t[1])[:4])
    m.train(); return out


def export(m, folder):
    """Fold batch norm into the convolutions and write 16-bit floats, layer after layer."""
    blobs, shapes = [], []
    L = list(m)
    for i, l in enumerate(L):
        if isinstance(l, nn.Conv2d):
            bn = L[i + 1]; k = bn.weight / torch.sqrt(bn.running_var + bn.eps)
            w, b = l.weight * k[:, None, None, None], (l.bias - bn.running_mean) * k + bn.bias
        elif isinstance(l, nn.Linear): w, b = l.weight, l.bias
        else: continue
        for t in (w, b): blobs.append(t.detach().numpy().astype("<f2").ravel()); shapes.append(list(t.shape))
    np.concatenate(blobs).tofile(os.path.join(folder, "squares.bin")); return shapes


if __name__ == "__main__":
    folder, out, minutes = sys.argv[1], sys.argv[2], float(sys.argv[3]) if len(sys.argv) > 3 else 25
    every = load(folder); test = {k: v for k, v in every.items() if k in HELD_OUT}; train = {k: v for k, v in every.items() if k not in HELD_OUT + SKIP}
    torch.set_num_threads(4); torch.manual_seed(1); m = net()
    if len(sys.argv) > 4: m.load_state_dict(torch.load(sys.argv[4]))
    top = 3e-3 if len(sys.argv) < 5 else 1.5e-3
    dl = iter(torch.utils.data.DataLoader(Boards(train), batch_size=8, num_workers=3, prefetch_factor=8))
    opt = torch.optim.AdamW(m.parameters(), 3e-3, weight_decay=1e-3); start = time.time(); step = 0; tot = 0
    while (t := (time.time() - start) / 60 / minutes) < 1:
        for g in opt.param_groups: g["lr"] = top * min(1, step / 200 + .01) * (.5 + .5 * np.cos(np.pi * t)) + 1e-5
        x, y = next(dl); loss = nn.functional.cross_entropy(m(x.flatten(0, 1)), y.flatten(), label_smoothing=.03)
        opt.zero_grad(); loss.backward(); opt.step(); step += 1; tot += loss.item()
        if step % 250 == 0: print(step, round(t, 3), round(tot / 250, 4), {k: v["squares"] for k, v in measure(m, test, 15).items()}, flush=True); tot = 0
    m.eval(); shapes = export(m, out); torch.save(m.state_dict(), os.path.join(out, "squares.pt"))
    report = dict(shapes=shapes, trained_on=sorted(train), steps=step, unseen_sets=measure(m, test, 200), unseen_sets_screenshots=measure(m, test, 100, True), known_sets=measure(m, train, 60))
    json.dump(report, open(os.path.join(out, "squares.json"), "w"), indent=1); print(json.dumps(report, indent=1))
