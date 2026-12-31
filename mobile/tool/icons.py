# Draws the logo as PNG files: icons for phones older than Android 8, and the big one for a store page.
# Newer phones use the vector files in res/drawable (ic_front.xml, ic_mono.xml). Shape and colours are those of the website's icon (web/public/icon.svg).
# Run in mobile/:  python tool/icons.py [folder for the big pictures]     (needs Pillow)
import re
import sys
from pathlib import Path
from PIL import Image, ImageDraw

BLUE, WHITE, YELLOW, INK = '#3056d3', '#ffffff', '#ffc83d', '#1e2547'
WALL = 'M213.3 123Q256 92 298.7 123L380.7 182.6Q423.4 213.6 407.1 263.8L375.8 360.2Q359.5 410.4 306.7 410.4L205.3 410.4Q152.5 410.4 136.2 360.2L104.9 263.8Q88.6 213.6 131.3 182.6z'
FACE = 'M227.5 169Q256 148.3 284.5 169L341.3 210.3Q369.8 231 358.9 264.5L337.2 331.3Q326.3 364.8 291.1 364.8L220.9 364.8Q185.7 364.8 174.8 331.3L153.1 264.5Q142.2 231 170.7 210.3z'
SMILE = 'M229.6 296.2Q256 327.8 282.4 296.2'

def points(path, n=32):
    out = []
    for kind, numbers in re.findall(r'([MLQ])([^MLQz]+)', path):
        v = [float(x) for x in numbers.split()]
        if kind != 'Q': out.append((v[0], v[1])); continue
        a, b, c = out[-1], v[:2], v[2:]
        out += [tuple((1 - t) ** 2 * p + 2 * t * (1 - t) * q + t * t * r for p, q, r in zip(a, b, c)) for t in (i / n for i in range(1, n + 1))]
    return out

def logo(size, corner):
    """corner: 0 square, .5 circle."""
    k = 4  # drawn four times bigger, then made smaller: smooth edges
    s = size * k / 512
    img = Image.new('RGBA', (size * k, size * k))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((0, 0, size * k - 1, size * k - 1), corner * size * k, fill=BLUE)
    dot = lambda x, y, r: d.ellipse(((x - r) * s, (y - r) * s, (x + r) * s, (y + r) * s), fill=INK)
    for path, colour in ((WALL, WHITE), (FACE, YELLOW)): d.polygon([(x * s, y * s) for x, y in points(path)], fill=colour)
    for x in (219, 293): dot(x, 261, 12.3)
    for x, y in points(SMILE, 400): dot(x, y, 5.7)
    return img.resize((size, size), Image.LANCZOS)

res = Path(__file__).resolve().parent.parent / 'android/app/src/main/res'
for name, size in dict(mdpi=48, hdpi=72, xhdpi=96, xxhdpi=144, xxxhdpi=192).items():
    logo(size, 120 / 512).save(res / f'mipmap-{name}/ic_launcher.png', optimize=True)
if len(sys.argv) > 1:
    logo(512, 0).save(Path(sys.argv[1]) / 'store-512.png', optimize=True)
    for corner in (.24, .5): logo(432, corner).save(Path(sys.argv[1]) / f'phone-{int(corner * 100)}.png')
