# Builds the OVRLD app icon and splash screen into resources/ (run in CI before capacitor-assets).
# Look: 0%LDN warning label. Yellow ground, black Archivo 900, stacked wordmark, heavy rule.
import os, io
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont

Y = (255, 230, 0, 255); K = (14, 14, 14, 255)
SRC = 'node_modules/@fontsource/archivo/files/archivo-latin-900-normal.woff2'
os.makedirs('resources', exist_ok=True)
f = TTFont(SRC); f.flavor = None
buf = io.BytesIO(); f.save(buf); buf.seek(0)
def font(px): buf.seek(0); return ImageFont.truetype(buf, px)

def word(d, x, y_base, text, px, track):
    """Draw text left-aligned on a baseline with tight tracking. Returns width."""
    fo = font(px); cx = x
    for ch in text:
        d.text((cx, y_base), ch, font=fo, fill=K, anchor='ls')
        cx += fo.getlength(ch) + track * px
    return cx - x - track * px

def measure(text, px, track):
    fo = font(px); return sum(fo.getlength(c) for c in text) + track * px * (len(text) - 1)

def mark(size, scale, rule=True):
    """Transparent layer with the stacked mark, centred and sized to `scale` of the canvas width."""
    im = Image.new('RGBA', (size, size), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    px = 100
    while measure('OVR', px, -0.04) < size * scale: px += 4
    cap = font(px).getbbox('H', anchor='ls'); capH = -cap[1]
    gap = int(px * 0.16); ruleH = int(px * 0.2) if rule else 0
    blockH = capH * 2 + gap + (gap + ruleH if rule else 0)
    top = (size - blockH) // 2; x = (size - int(measure('OVR', px, -0.04))) // 2
    word(d, x, top + capH, 'OVR', px, -0.04)
    word(d, x, top + capH * 2 + gap, 'LD', px, -0.04)
    if rule: d.rectangle([x, top + capH * 2 + gap * 2, x + int(measure('OVR', px, -0.04)), top + capH * 2 + gap * 2 + ruleH], fill=K)
    return im

S = 1024
bg = Image.new('RGBA', (S, S), Y)
bg.save('resources/icon-background.png')
mark(S, 0.56).save('resources/icon-foreground.png')            # stays inside Android's adaptive-icon safe zone
full = bg.copy(); full.alpha_composite(mark(S, 0.70)); full.save('resources/icon-only.png')
sp = Image.new('RGBA', (2732, 2732), Y); sp.alpha_composite(mark(2732, 0.34)); sp.save('resources/splash.png'); sp.save('resources/splash-dark.png')
