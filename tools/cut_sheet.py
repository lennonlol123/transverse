"""Cut opponent figures out of a sheet drawn on a flat white (or already transparent) background.

    python3 -I tools/cut_sheet.py SHEET OUT_PREFIX [--src-dir DIR]

SHEET: one image holding 1-3 figures stacked top to bottom with empty space between them (stage 1 unhurt, 2 wounded,
3 critical). Writes OUT_PREFIX-1.png ... (RGBA, all on one canvas size, feet on a common baseline) and a check image
OUT_PREFIX-check.png (the cut figures over a dark background, to spot white fringes). The background is removed by
colour-to-alpha against white along the edges and in white holes; the inside of the figures stays opaque.
"""
import sys
import numpy as np
from PIL import Image, ImageFilter


def cut_white(im):
    rgba = np.array(im.convert('RGBA')).astype(np.float32)
    rgb, a0 = rgba[..., :3], rgba[..., 3]
    if (a0 < 250).mean() > 0.2:                      # already transparent: keep its alpha
        return Image.fromarray(rgba.astype(np.uint8), 'RGBA')
    mn, mx = rgb.min(-1), rgb.max(-1)
    white = (mn >= 243) & (mx - mn <= 14)
    # Background = white pixels connected to the border, plus large white holes.
    from collections import deque
    h, w = white.shape
    bg = np.zeros_like(white)
    q = deque([(y, x) for x in range(w) for y in (0, h - 1) if white[y, x]] + [(y, x) for y in range(h) for x in (0, w - 1) if white[y, x]])
    for y, x in q: bg[y, x] = True
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and white[ny, nx] and not bg[ny, nx]:
                bg[ny, nx] = True; q.append((ny, nx))
    # Holes: enclosed white areas bigger than 8 px (small gaps between moss strands too).
    lab = np.zeros(white.shape, np.int32); n = 0
    hole = white & ~bg
    ys, xs = np.nonzero(hole)
    seen = np.zeros_like(hole)
    for y0, x0 in zip(ys, xs):
        if seen[y0, x0]: continue
        comp = [(y0, x0)]; seen[y0, x0] = True; k = 0
        while k < len(comp):
            y, x = comp[k]; k += 1
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                ny, nx = y + dy, x + dx
                if 0 <= ny < h and 0 <= nx < w and hole[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True; comp.append((ny, nx))
        if len(comp) > 8:
            for y, x in comp: bg[y, x] = True
    # Edge band (within 3 px of background): colour-to-alpha against white.
    bgimg = Image.fromarray((bg * 255).astype(np.uint8))
    band = (np.array(bgimg.filter(ImageFilter.MaxFilter(7))) > 0) & ~bg
    alpha = np.where(bg, 0.0, 1.0)
    ca = (255.0 - mn) / 255.0                        # how far from white
    ca = np.clip(ca / 0.35, 0, 1)                    # soft edge: fully opaque once clearly coloured
    alpha = np.where(band, np.minimum(alpha, ca), alpha)
    out = rgb.copy()
    safe = np.maximum(alpha, 1e-3)[..., None]
    out = np.where(band[..., None], np.clip((rgb - 255.0 * (1 - safe)) / safe, 0, 255), rgb)
    return Image.fromarray(np.dstack([out, alpha * 255]).astype(np.uint8), 'RGBA')


def split(im, gap=6):
    al = np.array(im.getchannel('A')) > 16
    rows = al.any(1)
    bands, start, empty = [], None, 0
    for y, v in enumerate(rows):
        if v:
            if start is None: start = y
            empty = 0
        elif start is not None:
            empty += 1
            if empty >= gap:
                bands.append((start, y - empty)); start = None
    if start is not None: bands.append((start, len(rows) - 1))
    bands = [b for b in bands if b[1] - b[0] > 60]
    figs = []
    for y0, y1 in bands:
        sub = al[y0:y1 + 1]; ys = np.nonzero(sub.any(1))[0]; xs = np.nonzero(sub.any(0))[0]
        figs.append(im.crop((int(xs.min()), y0 + int(ys.min()), int(xs.max()) + 1, y0 + int(ys.max()) + 1)))
    return figs


def main():
    sheet, prefix = sys.argv[1], sys.argv[2]
    im = cut_white(Image.open(sheet))
    figs = split(im)
    W = max(f.width for f in figs) + 40; H = max(f.height for f in figs) + 30
    check = Image.new('RGBA', (W * len(figs), H), (24, 30, 32, 255))
    for i, f in enumerate(figs, 1):
        c = Image.new('RGBA', (W, H), (0, 0, 0, 0)); c.paste(f, ((W - f.width) // 2, H - 12 - f.height), f)
        c.save(f'{prefix}-{i}.png'); check.alpha_composite(c, ((i - 1) * W, 0))
        print(i, f.size, '->', (W, H))
    check.save(f'{prefix}-check.png')


if __name__ == '__main__':
    main()
