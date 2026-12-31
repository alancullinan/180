"""Draws the app icons: a dartboard with a marker in the treble 20. Needs Pillow."""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "icons"
INK, SISAL, RED, GREEN = "#12100e", "#f2e3c2", "#c8322b", "#0b8457"

def draw(size, scale):
    s = size * 4
    im = Image.new("RGB", (s, s), INK)
    d = ImageDraw.Draw(im)
    c, R = s / 2, s / 2 * scale
    def ring(r, even, odd):
        for i in range(20):
            d.pieslice([c - r, c - r, c + r, c + r], i * 18 - 99, i * 18 - 81, fill=odd if i % 2 else even)
    ring(R, RED, GREEN); ring(R * .88, INK, SISAL)
    ring(R * .62, RED, GREEN); ring(R * .50, INK, SISAL)
    for r, col in ((.19, GREEN), (.09, RED)):
        d.ellipse([c - R * r, c - R * r, c + R * r, c + R * r], fill=col)
    y, m = c - R * .56, R * .13
    d.ellipse([c - m, y - m, c + m, y + m], fill="white")
    return im.resize((size, size), Image.LANCZOS)

for n in (180, 192, 512):
    draw(n, .9).save(OUT / f"icon-{n}.png")
draw(512, .74).save(OUT / "icon-maskable-512.png")
