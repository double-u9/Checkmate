"""Trains the small network that reads one handwritten sign of a chess move.

No handwriting of real people is used. Half of the signs are drawn as pen strokes whose points wander, the other half
come from the fonts of this computer, bent and thinned until they stop looking printed. The Liberation fonts are held
back, so that the test uses shapes the network has never seen.

    python train_signs.py make 0 40000 part0.npz     (several of these can run side by side)
    python train_signs.py train signs.bin part*.npz
"""
import subprocess
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

SIGNS = 'KQRBNabcdefgh12345678xO='  # The class after the last one means: this is not one whole sign.
SIDE = 24
PEN = {
    'K': ['0,0 0,1;.8,0 0,.55 .8,1', '0,0 0,1;.75,0 .4,.3 .1,.5;.1,.5 .45,.7 .85,1', '.1,0 0,1;.8,.05 .15,.5 .3,.5 .8,1'],
    'Q': ['.5,0 .1,.2 0,.5 .15,.85 .5,1 .85,.85 1,.5 .9,.2 .5,0;.6,.7 1,1.05', '.5,0 .1,.2 0,.45 .15,.75 .5,.85 .85,.75 1,.45 .9,.15 .5,0;.55,.65 .95,1.1', '.6,.05 .2,.1 0,.45 .2,.85 .6,.9 .9,.5 .75,.1 .45,.05;.3,.75 .6,.75 1.1,1.05'],
    'R': ['0,1 0,0 .6,.02 .8,.25 .6,.5 0,.52;.35,.52 .85,1', '.05,0 0,1;-.1,.05 .4,-.02 .75,.2 .5,.48 .1,.5;.1,.5 .4,.6 .8,1', '.1,.1 .05,1;.1,.1 .6,0 .75,.25 .4,.5 .15,.5 .5,.7 .9,1'],
    'B': ['0,0 0,1;0,0 .55,.03 .7,.22 .55,.45 0,.48;.4,.48 .75,.6 .8,.8 .6,.97 0,1', '.1,0 0,1;0,.05 .5,0 .65,.2 .15,.47 .6,.55 .7,.8 .4,1 -.05,.97', '.05,.05 .05,1;.05,.05 .5,.05 .5,.4 .1,.45 .7,.55 .7,.95 .05,1'],
    'N': ['0,1 0,0 .8,1 .8,0', '0,1 .1,0 .6,1 .8,0', '0,1 .05,.05 .1,.05 .65,.95 .7,.95 .8,0 .95,-.05', '0,0 0,1;0,0 .75,1;.75,0 .75,1'],
    'a': ['.7,.1 .3,0 0,.35 .05,.8 .35,1 .7,.7 .7,.05;.7,.6 .85,1', '.05,.15 .4,0 .7,.2 .7,1;.7,.45 .2,.5 0,.75 .2,1 .7,.8', '.65,.2 .35,0 .05,.3 .05,.75 .3,1 .6,.7 .65,.1 .65,.75 .85,1 1,.8', '.7,.05 .2,.15 0,.6 .25,1 .65,.6 .75,0 .7,1'],
    'b': ['0,0 0,1;0,.65 .3,.45 .6,.6 .65,.8 .4,1 0,.95', '.1,0 0,.9 .3,1 .55,.8 .5,.55 .25,.5 .02,.7', '.05,.5 .3,.15 .2,0 .08,.2 .05,.95 .35,1 .55,.75 .4,.5 .1,.65'],
    'c': ['.7,.15 .4,0 .05,.3 .05,.7 .35,1 .7,.85', '.6,.2 .55,0 .15,.15 0,.6 .25,1 .75,.8', '.6,.05 .2,.1 0,.5 .15,.95 .6,.95'],
    'd': ['.65,0 .65,1;.65,.6 .35,.45 .03,.65 .05,.9 .3,1 .65,.85', '.6,.6 .3,.45 0,.65 .05,.9 .3,1 .6,.8 .7,0', '.55,.55 .2,.5 0,.75 .15,1 .45,.9 .65,.3 .6,0 .55,.4 .6,.95 .8,1', '.6,.55 .1,.5 0,.8 .2,1 .55,.8 .6,.3 .3,0 .1,.05'],
    'e': ['.05,.5 .7,.45 .6,.1 .35,0 .05,.3 .05,.7 .35,1 .7,.85', '0,.6 .4,.5 .55,.2 .35,0 .1,.25 .05,.7 .3,1 .75,.75', '.65,.05 .15,.1 .1,.45 .45,.48 .05,.55 .1,.95 .65,.95'],
    'f': ['.65,.05 .4,0 .25,.2 .25,1;0,.42 .55,.42', '.7,.1 .5,0 .35,.15 .2,1;0,.45 .6,.4', '.6,.1 .45,0 .3,.2 .25,.8 .1,1 -.05,.95;.05,.4 .55,.38', '.2,.55 .55,.15 .45,0 .3,.15 .2,.95 .3,1 .4,.7 .25,.6 .6,.55'],
    'g': ['.65,.1 .3,0 0,.2 .1,.5 .4,.55 .65,.35;.65,.02 .65,.8 .4,1 .05,.9', '.6,.1 .2,.02 0,.3 .25,.5 .55,.3 .62,.05 .55,.8 .25,1 .05,.85 .3,.65 .8,.45', '.55,.05 .1,.1 .05,.4 .4,.45 .6,.1 .6,.75 .2,1 0,.8'],
    'h': ['0,0 0,1;0,.6 .3,.42 .55,.55 .55,1', '.1,0 0,1;.03,.7 .3,.5 .5,.6 .45,.95 .65,1', '.05,.6 .35,.15 .2,0 .1,.2 .02,1 .1,.6 .35,.5 .5,.65 .5,1'],
    '1': ['.2,0 .2,1', '0,.25 .3,0 .3,1', '0,.25 .3,0 .3,1;0,1 .6,1', '.3,0 .1,1', '0,.4 .35,0 .3,1'],
    '2': ['.02,.2 .3,0 .6,.15 .6,.4 0,1 .7,1', '.05,.15 .35,0 .6,.2 .4,.6 .05,.95 .15,.85 .35,.95 .7,.95', '0,.1 .4,0 .6,.25 .3,.7 0,1 .65,.97'],
    '3': ['.05,.1 .4,0 .6,.2 .3,.45 .65,.7 .4,1 0,.9', '0,0 .6,0 .25,.4 .6,.6 .55,.9 0,1', '.1,.1 .5,0 .5,.3 .2,.45 .55,.5 .6,.8 .3,1 0,.95'],
    '4': ['.55,1 .55,0 0,.65 .75,.65', '.05,0 0,.5 .6,.5;.55,.1 .5,1', '.15,0 0,.55 .7,.5;.5,.25 .45,1', '.6,1 .6,0 .05,.7 .8,.7'],
    '5': ['.65,0 .1,0 .05,.45 .45,.4 .65,.7 .4,1 0,.92', '.1,0 .05,.45 .45,.4 .6,.7 .4,.97 0,.95;.1,.02 .7,0', '.6,0 .15,.05 .1,.4 .5,.45 .5,.85 .2,1 0,.9'],
    '6': ['.55,0 .15,.35 0,.7 .25,1 .6,.8 .45,.5 .05,.65', '.4,0 .05,.5 .05,.9 .35,1 .55,.75 .35,.55 .05,.75', '.6,.05 .3,.1 0,.6 .2,1 .6,.85 .5,.55 .15,.6'],
    '7': ['0,0 .7,0 .25,1', '0,0 .7,0 .25,1;.15,.5 .65,.5', '0,.15 0,0 .65,0 .4,.5 .3,1', '0,.05 .6,0 .35,.45 .25,1;.1,.48 .6,.42'],
    '8': ['.55,.15 .3,0 .05,.2 .55,.7 .35,1 .05,.8 .55,.2', '.35,0 .1,.2 .35,.45 .6,.2 .35,0;.35,.45 0,.75 .35,1 .7,.75 .35,.45', '.6,.1 .2,.05 .15,.35 .5,.6 .5,.95 .1,.95 .1,.65 .6,.15'],
    'x': ['0,0 .8,1;.8,0 0,1', '0,.1 .2,0 .5,.95 .8,.9;.8,0 0,1', '.0,.05 .75,.95;.65,0 .1,1'],
    'O': ['.45,0 .1,.2 0,.55 .15,.9 .45,1 .8,.85 .9,.5 .8,.15 .45,0', '.6,.1 .3,0 0,.4 .1,.85 .5,1 .85,.6 .7,.1 .35,.05'],
    '=': ['0,0 .8,0;0,.4 .8,.4'],
}
SIZE = {'a': (.62, .38), 'c': (.6, .4), 'e': (.6, .4), 'g': (.9, .4), 'x': (.6, .4), '=': (.3, .45)}


def smooth(p, n=10):
    """A curve through the points, as a pen that does not stop at them."""
    if len(p) < 3:
        return p
    q = [p[0], *p, p[-1]]
    t = np.linspace(0, 1, n, endpoint=False)[:, None]
    out = []
    for a, b, c, d in zip(q, q[1:], q[2:], q[3:]):
        out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.vstack([*out, p[-1:]])


def by_pen(r, sign, tall):
    """A picture of the sign, how high it is beside a capital, and where its top is."""
    w = Image.new('L', (int(tall * 3), int(tall * 2)), 0)
    d = ImageDraw.Draw(w)
    h, y0 = SIZE.get(sign, (1, 0))
    wide, slant, wander, thick = r.uniform(.45, 1), r.uniform(-.12, .4), r.uniform(.01, .055), tall * r.uniform(.05, .13)
    curvy = r.random() < .75
    for part in PEN[sign][r.integers(len(PEN[sign]))].split(';'):
        p = np.array([[float(v) for v in q.split(',')] for q in part.split()])
        p = p + r.normal(0, wander, p.shape) + r.normal(0, wander * .6, (1, 2))
        if curvy or sign == 'O':
            p = smooth(p)
        y = p[:, 1] * h + y0
        q = np.stack([tall * (.8 + p[:, 0] * wide * (.6 + .4 * h) + (1 - y) * slant), tall * (.4 + y)], 1)
        d.line([tuple(v) for v in q], fill=255, width=max(1, round(thick)), joint='curve')
        for x, yy in (q[0], q[-1]):
            d.ellipse((x - thick / 2, yy - thick / 2, x + thick / 2, yy + thick / 2), fill=255)
    return w


SCRIPT = [0x1D4D0, 0x1D468, 0x1D608, 0x1D5D4, 0x1D49C]


def faces():
    out = []
    for line in subprocess.run(['fc-list', ':', 'file', 'family'], capture_output=True, text=True).stdout.splitlines():
        path = line.split(':')[0]
        if any(k in path.lower() for k in ('liberation', 'emoji', 'unifont', 'opens__', '.pfb')) or not path.endswith(('.ttf', '.otf', '.ttc')):
            continue
        out.append((path, 0))
        if path.endswith('FreeSerif.ttf'):
            out += [(path, c) for c in SCRIPT] * 4
    return sorted(set(out)) + [(p, c) for p, c in out if c]


def by_font(r, sign, tall, fonts, had={}):
    path, code = fonts[r.integers(len(fonts))]
    key = path, int(tall * 1.35)
    f = had.get(key) or had.setdefault(key, ImageFont.truetype(path, key[1]))
    ch = sign
    if code and sign.isalpha():
        ch = chr(code + (ord(sign) - 65 if sign.isupper() else 26 + ord(sign) - 97))
        if not f.getmask(ch).getbbox() or f.getmask(ch).getbbox() == f.getmask('\U0001D49D').getbbox():
            ch = sign
    w = Image.new('L', (int(tall * 3), int(tall * 2.6)), 0)
    ImageDraw.Draw(w).text((tall * .9, tall * .3), ch, font=f, fill=255)
    return w


def bend(r, im, much):
    """Moves every part of the picture a little, each a different way."""
    w, h = im.size
    gx, gy = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32))
    for g, size in ((gx, much), (gy, much)):
        k = Image.fromarray(r.normal(0, size, (5, 6)).astype(np.float32)).resize((w, h), Image.BICUBIC)
        g += np.asarray(k)
    s, a = r.uniform(-.2, .35), r.uniform(-.14, .14)
    cx, cy = w / 2, h / 2
    x = cx + (gx - cx) * np.cos(a) - (gy - cy) * np.sin(a) + (gy - cy) * s
    y = cy + (gx - cx) * np.sin(a) + (gy - cy) * np.cos(a)
    xi, yi = np.clip(x, 0, w - 1).astype(int), np.clip(y, 0, h - 1).astype(int)
    return Image.fromarray(np.asarray(im)[yi, xi])


def ink(r, im, scale):
    """What a camera and the reader leave of it: a small black and white picture."""
    w, h = im.size
    im = im.resize((max(3, int(w * scale * r.uniform(.75, 1.25))), max(3, int(h * scale))), Image.BILINEAR).filter(ImageFilter.GaussianBlur(r.uniform(.3, 1.1)))
    a = np.asarray(im, np.float32) + r.normal(0, 12, (im.size[1], im.size[0]))
    return a > r.uniform(70, 150)


def look(on):
    """The picture that the network sees. `lookOf` in frontend/src/core/sheet.ts does exactly the same."""
    ys, xs = np.nonzero(on)
    if len(ys) < 6:
        return None
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    s = max(x1 - x0, y1 - y0) / 20
    at = (np.arange(SIDE * 4) + .5) / 4 - SIDE / 2
    px, py = np.floor((x0 + x1) / 2 + at * s).astype(int), np.floor((y0 + y1) / 2 + at * s).astype(int)
    ok = (py[:, None] >= y0) & (py[:, None] < y1) & (px[None] >= x0) & (px[None] < x1)
    v = on[np.clip(py, 0, on.shape[0] - 1)][:, np.clip(px, 0, on.shape[1] - 1)] & ok
    return v.reshape(SIDE, 4, SIDE, 4).sum((1, 3)).astype(np.uint8), y1 - y0


def make(seed, count, out):
    r, fonts = np.random.default_rng(int(seed)), faces()
    X, Y, H = [], [], []
    one = lambda s, tall, pen: by_pen(r, s, tall) if pen else bend(r, by_font(r, s, tall, fonts), tall * r.uniform(.01, .07))
    while len(X) < int(count):
        tall, high = 64, r.uniform(17, 44)
        pen = r.random() < .6
        i = int(r.integers(len(SIGNS)))
        if r.random() < .16:
            # Two signs together, or half of one.
            i = len(SIGNS)
            a = ink(r, one(SIGNS[r.integers(24)], tall, pen), high / tall)
            if r.random() < .5:
                b = ink(r, one(SIGNS[r.integers(24)], tall, pen), high / tall)
                def crop(m):
                    xs = np.nonzero(m.any(0))[0]
                    return m[:, xs[0]:xs[-1] + 1] if len(xs) else m[:, :2]
                a, b = crop(a), crop(b)
                h = min(a.shape[0], b.shape[0])
                a = np.hstack([a[:h], np.zeros((h, int(r.integers(0, 4))), bool), b[:h]])
            else:
                xs = np.nonzero(a.any(0))[0]
                if len(xs) < 9:
                    continue
                cut = int(xs[0] + (xs[-1] - xs[0]) * r.uniform(.3, .7))
                a = a[:, :cut] if r.random() < .5 else a[:, cut:]
        else:
            a = ink(r, one(SIGNS[i], tall, pen), high / tall)
        got = look(a)
        if got is None:
            continue
        X.append(got[0]); Y.append(i); H.append(min(1.6, got[1] / high * r.uniform(.85, 1.15)))
    np.savez_compressed(out, x=np.stack(X), y=np.array(Y, np.int64), h=np.array(H, np.float32))


def train(out, *parts):
    import torch
    from torch import nn
    torch.manual_seed(7)
    d = [np.load(p) for p in parts]
    x, y, h = (np.concatenate([q[k] for q in d]) for k in 'xyh')
    x = torch.from_numpy(x).float().div(8).sub(.5)[:, None]
    y, h = torch.from_numpy(y), torch.from_numpy(h)
    n = len(x) - 6000
    c = nn.ModuleList([nn.Conv2d(1, 16, 3, padding=1), nn.Conv2d(16, 32, 3, padding=1), nn.Conv2d(32, 64, 3, padding=1)])
    last = nn.Linear(64 * 9 + 1, len(SIGNS) + 1)
    def net(a, b, drop=0.):
        for k in c:
            a = nn.functional.max_pool2d(torch.relu(k(a)), 2)
        return last(torch.cat([nn.functional.dropout(a.flatten(1), drop, drop > 0), b[:, None]], 1))
    every = [*c.parameters(), *last.parameters()]
    rounds = 14
    opt = torch.optim.AdamW(every, 3e-3, weight_decay=1e-3)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, 4e-3, total_steps=rounds * (n // 256))
    for e in range(rounds):
        for i in torch.randperm(n)[:n // 256 * 256].view(-1, 256):
            loss = nn.functional.cross_entropy(net(x[i], h[i], .25), y[i], label_smoothing=.03)
            opt.zero_grad(); loss.backward(); opt.step(); sched.step()
        with torch.no_grad():
            print(e, round(float(loss), 3), 'held back:', round(float((net(x[n:], h[n:]).argmax(1) == y[n:]).float().mean()), 4), flush=True)
    raw = b''.join(p.detach().numpy().astype('<f2').tobytes() for k in [*c, last] for p in (k.weight, k.bias))
    open(out, 'wb').write(raw)


if __name__ == '__main__':
    {'make': make, 'train': train}[sys.argv[1]](*sys.argv[2:])
