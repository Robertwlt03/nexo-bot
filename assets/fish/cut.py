"""Cuts a fish off its white background for Nexo: python3 cut.py SOURCE ID [SOURCE ID ...].

Writes ID.png, at most 640 px wide and with 256 colors, next to this script. Needs Pillow.
The steps:

1. Background: the white reachable from the picture's edges through gaps wider than GAP pixels,
   so a white belly behind a thin or broken outline stays.
2. Pockets: small white areas touching that background, such as between a fin and the body, go.
3. Specks: bits not joined to the fish go.
4. Edge: light pixels along the cut fade out, so no white seam shows on dark wood.
5. Shade: every fish gets the same warm, darker grading, a rim of shade for volume and a shadow
   below, so pale and dark drawings sit alike on Nexo's wood, and Nexo needs no filter to draw.
"""

import sys
from collections import deque
from pathlib import Path

from PIL import Image, ImageChops, ImageFilter, ImageOps

HERE = Path(__file__).parent
GAP = 7


def flood(mask: bytes, w: int, h: int, starts) -> bytearray:
    """The set pixels of `mask` reachable from `starts`, four ways."""
    seen = bytearray(w * h)
    queue = deque(i for i in starts if mask[i])
    for i in queue:
        seen[i] = 1
    while queue:
        i = queue.popleft()
        x = i % w
        for j in (i - 1 if x else -1, i + 1 if x < w - 1 else -1, i - w, i + w):
            if 0 <= j < w * h and mask[j] and not seen[j]:
                seen[j] = 1
                queue.append(j)
    return seen


def areas(mask: bytes, w: int, h: int) -> tuple[list[int], list[int]]:
    """Connected areas of set pixels: a label per pixel and the size of each label."""
    label, sizes = [0] * (w * h), [0]
    for start in range(w * h):
        if not mask[start] or label[start]:
            continue
        sizes.append(0)
        n = len(sizes) - 1
        label[start] = n
        queue = deque([start])
        while queue:
            i = queue.popleft()
            sizes[n] += 1
            x = i % w
            for j in (i - 1 if x else -1, i + 1 if x < w - 1 else -1, i - w, i + w):
                if 0 <= j < w * h and mask[j] and not label[j]:
                    label[j] = n
                    queue.append(j)
    return label, sizes


def mask_image(bits, size) -> Image.Image:
    return Image.frombytes("L", size, bytes(255 if b else 0 for b in bits))


def cut(source: str, fish_id: str) -> None:
    im = Image.open(source).convert("RGBA")
    im.thumbnail((1280, 1280))
    w, h = im.size
    if im.getpixel((1, 1))[3] != 0:
        r, g, b, _ = im.split()
        low = ImageChops.darker(ImageChops.darker(r, g), b)
        white = low.point(lambda v: 255 if v > 236 else 0)
        edges = [*range(w), *range((h - 1) * w, h * w)]
        edges += [*range(0, w * h, w), *range(w - 1, w * h, w)]
        narrow = white.filter(ImageFilter.MinFilter(GAP)).tobytes()
        reached = mask_image(flood(narrow, w, h, edges), im.size)
        background = ImageChops.multiply(reached.filter(ImageFilter.MaxFilter(GAP + 2)), white)
        bg, wh = background.tobytes(), white.tobytes()
        label, sizes = areas(bytes(1 if wh[i] and not bg[i] else 0 for i in range(w * h)), w, h)
        near = background.filter(ImageFilter.MaxFilter(3)).tobytes()
        touching = {label[i] for i in range(w * h) if label[i] and near[i]}
        pocket = 0.004 * w * h
        solid = bytes(
            0 if bg[i] or (label[i] in touching and sizes[label[i]] < pocket) else 1
            for i in range(w * h)
        )
        label, sizes = areas(solid, w, h)
        biggest = max(sizes)
        kept = (solid[i] and sizes[label[i]] >= 0.02 * biggest for i in range(w * h))
        alpha = mask_image(kept, im.size)
        rim = ImageChops.subtract(alpha, alpha.filter(ImageFilter.MinFilter(5))).tobytes()
        lows, alphas = low.tobytes(), bytearray(alpha.tobytes())
        for i in range(w * h):
            if rim[i]:
                alphas[i] = min(alphas[i], max(0, min(255, (250 - lows[i]) * 255 // 60)))
        faded = Image.frombytes("L", im.size, bytes(alphas))
        im.putalpha(faded.filter(ImageFilter.GaussianBlur(0.6)))
    im = im.crop(im.getchannel("A").getbbox())
    im.thumbnail((640, 640), Image.LANCZOS)
    im = shade(im)
    save(im, HERE / f"{fish_id}.png")

def shade(im: Image.Image) -> Image.Image:
    """Step 5: warmer and darker colors, a dark rim inside the outline, a soft shadow below."""
    alpha = im.getchannel("A")
    warm = (0.84, 0.04, 0, 5, 0.02, 0.78, 0.02, 2.5, 0, 0.04, 0.66, 0)
    rgb = im.convert("RGB").convert("RGB", warm).point(lambda v: round(255 * (v / 255) ** 1.15))
    rim = ImageChops.subtract(alpha, alpha.filter(ImageFilter.GaussianBlur(5)))
    dark = Image.new("RGB", im.size, "#1A0F08")
    rgb = Image.composite(dark, rgb, rim.point(lambda v: v * 3 // 4))
    fish = Image.merge("RGBA", (*rgb.split(), alpha))
    pad = 16
    out = Image.new("RGBA", (im.width + 2 * pad, im.height + 2 * pad))
    drop = ImageOps.expand(alpha, pad).filter(ImageFilter.GaussianBlur(6))
    shadow = Image.new("RGBA", out.size, (0, 0, 0, 0))
    shadow.putalpha(drop.point(lambda v: v * 3 // 5))
    out.alpha_composite(shadow, (0, 7))
    out.alpha_composite(fish, (pad, pad))
    return out.crop(out.getchannel("A").getbbox())


def save(im: Image.Image, path: Path) -> None:
    im.quantize(colors=256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(
        path, optimize=True
    )


if __name__ == "__main__":
    for source, fish_id in zip(sys.argv[1::2], sys.argv[2::2]):
        cut(source, fish_id)
        print(fish_id)
