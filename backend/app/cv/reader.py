"""Reads a chess board from a picture: find the board, straighten it, name each square.

A port of frontend/src/core/vision.ts that shares its weights (ml/weights/squares.bin).
It needs OpenCV and numpy only. It reads flat boards: screenshots, diagrams and photos of
a screen. It was never trained on wooden pieces on a real table and will not read those.
"""

from pathlib import Path

import cv2
import numpy as np

SIDE = 256
CLASSES = [".", "P", "N", "B", "R", "Q", "K", "p", "n", "b", "r", "q", "k"]
SHAPE = [(1, 24, 9), (24, 48, 9), (48, 96, 9), (96, 128, 9), (512, 13, 1)]
WEIGHTS = Path(__file__).resolve().parents[2] / "ml" / "weights" / "squares.bin"
SURE = 0.8

_COL, _ROW = np.meshgrid(np.arange(8), np.arange(8))
_SIGN = np.where((_COL + _ROW) % 2 == 0, 1.0, -1.0)
_REACHES = [(0.3, 0.2), (0.42, 0.4), (0.47, 0.4)]
_SAMPLES = np.array([
    [[(c + 0.5 + a * reach) / 8, (r + 0.5 + b * reach) / 8] for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    for reach, _ in _REACHES for r in range(8) for c in range(8)
]).reshape(-1, 2)
_UNIT = np.array([[0, 0], [1, 0], [1, 1], [0, 1]], np.float32)


def _shrink(gray: np.ndarray, longest: int) -> np.ndarray:
    k = longest / max(gray.shape)
    if k >= 1:
        return gray
    return cv2.resize(gray, (max(1, round(gray.shape[1] * k)), max(1, round(gray.shape[0] * k))), interpolation=cv2.INTER_AREA)


def _project(matrix: np.ndarray, points: np.ndarray) -> np.ndarray:
    p = points @ matrix[:, :2].T + matrix[:, 2]
    return p[:, :2] / p[:, 2:]


def _steps(v: np.ndarray) -> np.ndarray:
    """How strictly light and dark squares alternate, -1 to 1. `v` is (..., 8, 8)."""
    across = (v[..., :-1] - v[..., 1:]) * _SIGN[:, :-1]
    down = (v[..., :-1, :] - v[..., 1:, :]) * _SIGN[:-1]
    total = across.sum((-1, -2)) + down.sum((-1, -2))
    size = np.abs(across).sum((-1, -2)) + np.abs(down).sum((-1, -2))
    return total / (size + 112 * 0.012)


def _score(gray: np.ndarray, corners: np.ndarray) -> float:
    p = _project(cv2.getPerspectiveTransform(_UNIT, corners.astype(np.float32)), _SAMPLES)
    h, w = gray.shape
    x, y = p[:, 0], p[:, 1]
    if not (x.min() >= 0 and y.min() >= 0 and x.max() <= w - 1 and y.max() <= h - 1):
        return -1.0
    x0, y0 = np.minimum(x.astype(int), w - 2), np.minimum(y.astype(int), h - 2)
    fx, fy = x - x0, y - y0
    v = ((gray[y0, x0] * (1 - fx) + gray[y0, x0 + 1] * fx) * (1 - fy)
         + (gray[y0 + 1, x0] * (1 - fx) + gray[y0 + 1, x0 + 1] * fx) * fy)
    parts = _steps(v.reshape(3, 8, 8, 4).mean(-1))
    return float(sum(s * k for s, (_, k) in zip(parts, _REACHES)))


def _seeds(gray: np.ndarray, angles: list[int]) -> list[np.ndarray]:
    h, w = gray.shape
    hits = []
    for deg in angles:
        a = np.deg2rad(deg)
        cos, sin = np.cos(a), np.sin(a)
        spread = abs(cos) + abs(sin)
        s = 4.5
        while s * 8 * spread <= min(w, h) + 1:
            half, move = 4 * s * spread, max(1, round(s / 7))
            ys = np.arange(int(np.ceil(half - 0.5)), int(np.floor(h - half)) + 1, move)
            xs = np.arange(int(np.ceil(half - 0.5)), int(np.floor(w - half)) + 1, move)
            if len(ys) and len(xs):
                v = np.zeros((len(ys), len(xs), 8, 8), np.float32)
                for k in (-0.34, 0.34):
                    u, t = (_COL - 3.5 + k) * s, (_ROW - 3.5 + k) * s
                    dx, dy = np.rint(u * cos - t * sin).astype(int), np.rint(u * sin + t * cos).astype(int)
                    yy = np.clip(ys[:, None, None, None] + dy, 0, h - 1)
                    xx = np.clip(xs[None, :, None, None] + dx, 0, w - 1)
                    v += gray[yy, xx]
                q = _steps(v)
                hits += [(q[i, j], xs[j], ys[i], s, a) for i, j in zip(*np.nonzero(q > 0.45))]
            s *= 1.035
    hits.sort(key=lambda t: -t[0])
    kept = []
    for hit in hits:
        if len(kept) == 7:
            break
        _, x, y, s, _ = hit
        if all(np.hypot(k[1] - x, k[2] - y) > s or abs(k[3] / s - 1) > 0.1 for k in kept):
            kept.append(hit)
    out = []
    for _, x, y, s, a in kept:
        c, z = np.cos(a) * 4 * s, np.sin(a) * 4 * s
        out.append(np.array([[x - c + z, y - z - c], [x + c + z, y + z - c], [x + c - z, y + z + c], [x - c - z, y - z + c]]))
    return out


def _nudges() -> list[np.ndarray]:
    out = [np.tile([dx, dy], (4, 1)) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1))]
    for k in (1, -1):
        out.append(k * np.array([[-1, -1], [1, -1], [1, 1], [-1, 1]]))
        out.append(k * np.array([[-1, 1], [-1, -1], [1, -1], [1, 1]]))
        for j in range(4):
            for axis in ([1, 0], [0, 1]):
                for who in ([j], [j, (j + 1) % 4]):
                    m = np.zeros((4, 2))
                    m[who] = axis
                    out.append(k * m)
    return out


_NUDGES = _nudges()


def _settle(gray: np.ndarray, corners: np.ndarray) -> tuple[np.ndarray, float]:
    best = _score(gray, corners)
    side = np.linalg.norm(corners[1] - corners[0]) / 8
    step = side * 0.5
    while step > side * 0.012:
        for _ in range(6):
            before = best
            for nudge in _NUDGES:
                trial = corners + nudge * step
                q = _score(gray, trial)
                if q > best + 1e-5:
                    best, corners = q, trial
            if best - before < 1e-4:
                break
        step *= 0.62
    return corners, best


_NEIGHBOURS = [
    (1, 0, 1, 0), (-1, 0, -1, 0), (0, 1, 0, 1), (0, -1, 0, -1), (1, 1, 1, 1), (-1, -1, -1, -1), (1, -1, 1, -1), (-1, 1, -1, 1),
    (-1, 0, 0, 0), (0, -1, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1), (-1, -1, 1, 1), (1, 1, -1, -1), (0, 2, 0, 2), (0, -2, 0, -2), (2, 0, 2, 0), (-2, 0, -2, 0),
]


_SAME_COLOUR = [(1, 1, 1, 1), (-1, -1, -1, -1), (1, -1, 1, -1), (-1, 1, -1, 1), (2, 0, 2, 0), (-2, 0, -2, 0), (0, 2, 0, 2), (0, -2, 0, -2)]


def find_board(gray: np.ndarray) -> tuple[np.ndarray | None, float]:
    """Corners (top left, top right, bottom right, bottom left) and how sure we are, up to 1."""
    if min(gray.shape) < 40:
        return None, -1.0
    tiny, mid = _shrink(gray, 176), _shrink(gray, 720)
    zoom = mid.shape[1] / tiny.shape[1]
    best, score = None, -1.0
    for angles in ([0], [-4, 4, -8, 8, -13, 13, -19, 19]):
        for seed in _seeds(tiny, angles):
            c, q = _settle(mid, (seed + 0.5) * zoom - 0.5)
            if q > score:
                best, score = c, q
        # A skewed board often settles one square off, so try its neighbours too. When it already
        # looks right, only a diagonal or a double step can still hide: they keep light on light.
        for _ in range(4):
            if not 0.4 < score < 0.985:
                break
            m, start = cv2.getPerspectiveTransform(_UNIT, best.astype(np.float32)), score
            for l, t, r, b in _NEIGHBOURS if score < 0.93 else _SAME_COLOUR:
                box = np.array([[l / 8, t / 8], [1 + r / 8, t / 8], [1 + r / 8, 1 + b / 8], [l / 8, 1 + b / 8]])
                c, q = _settle(mid, _project(m, box))
                if q > score:
                    best, score = c, q
            if score == start:
                break
        if score > 0.93:
            break
    return (None if best is None else best * (gray.shape[1] / mid.shape[1])), score


def straighten(gray: np.ndarray, corners: np.ndarray) -> np.ndarray:
    side = max(np.linalg.norm(corners[i] - corners[(i + 1) % 4]) for i in range(4))
    small = _shrink(gray, max(1, round(max(gray.shape) * min(1, SIDE * 1.6 / side))))
    k = small.shape[1] / gray.shape[1]
    target = np.array([[0, 0], [2 * SIDE, 0], [2 * SIDE, 2 * SIDE], [0, 2 * SIDE]], np.float32) - 0.5
    m = cv2.getPerspectiveTransform((corners * k).astype(np.float32), target)
    big = cv2.warpPerspective(small, m, (2 * SIDE, 2 * SIDE), flags=cv2.INTER_LINEAR, borderValue=0.5)
    return cv2.resize(big, (SIDE, SIDE), interpolation=cv2.INTER_AREA)


class SquareReader:
    """The small network, run with numpy."""

    def __init__(self, path: Path = WEIGHTS):
        raw = np.fromfile(path, "<f2").astype(np.float32)
        self.layers, p = [], 0
        for i, o, k in SHAPE:
            w = raw[p:p + i * o * k]
            p += i * o * k
            self.layers.append((w.reshape((o, i, 3, 3) if k == 9 else (o, i)), raw[p:p + o]))
            p += o
        if p != len(raw):
            raise ValueError(f"{path} is damaged")

    def chances(self, board: np.ndarray) -> np.ndarray:
        """(64, 13) chances for a straightened board, a8 first."""
        b = (board - board.mean()) / (board.std() + 1e-4)
        x = b.reshape(8, 32, 8, 32).transpose(0, 2, 1, 3).reshape(64, 1, 32, 32).astype(np.float32)
        for w, bias in self.layers[:4]:
            n = x.shape[-1]
            padded = np.pad(x, ((0, 0), (0, 0), (1, 1), (1, 1)))
            y = sum(np.tensordot(padded[:, :, r:r + n, c:c + n], w[:, :, r, c], (1, 1)) for r in range(3) for c in range(3)) + bias
            y = y.reshape(64, n // 2, 2, n // 2, 2, -1).max((2, 4))
            x = np.maximum(0, y).transpose(0, 3, 1, 2)
        w, bias = self.layers[4]
        z = x.reshape(64, 512) @ w.T + bias
        e = np.exp(z - z.max(1, keepdims=True))
        return e / e.sum(1, keepdims=True)


def to_reading(chances: np.ndarray) -> tuple[list[str], list[float], bool]:
    """Letters (a8 first), how sure each one is, and whether Black was at the bottom."""
    p = chances.copy()
    p[:8, [1, 7]] = p[56:, [1, 7]] = 0  # no pawns on the last ranks
    pick = p.argmax(1)
    for king in (6, 12):
        have = sorted(np.flatnonzero(pick == king), key=lambda i: -p[i, king])
        for i in have[1:]:
            p[i, king] = 0
            pick[i] = p[i].argmax()
        if not have and p[:, king].max() > 0.03:
            pick[p[:, king].argmax()] = king
    lean = 0.0
    for white, black, k in ((1, 7, 1), (6, 12, 0.5)):
        a, b = np.flatnonzero(pick == white) // 8, np.flatnonzero(pick == black) // 8
        if len(a) and len(b):
            lean += (a.mean() - b.mean()) * k
    letters = [CLASSES[c] for c in pick]
    sure = [float(chances[i, c]) for i, c in enumerate(pick)]
    return (letters[::-1], sure[::-1], True) if lean < -0.01 else (letters, sure, False)
