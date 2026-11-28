# Generates the app icon and splash screen into resources/ (run in CI before capacitor-assets).
import os
from PIL import Image, ImageDraw, ImageFont
Y = (255, 230, 0, 255); K = (14, 14, 14, 255)
cands = ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf']
fp = next(c for c in cands if os.path.exists(c))
os.makedirs('resources', exist_ok=True)

def fit(d, text, width, start):
    s = start
    f = ImageFont.truetype(fp, s)
    while d.textlength(text, font=f) > width:
        s -= 4
        f = ImageFont.truetype(fp, s)
    return f

size = 1024
im = Image.new('RGBA', (size, size), Y); d = ImageDraw.Draw(im)
f = fit(d, 'OVRLD', size * 0.72, 300)
d.text((size / 2, size * 0.44), 'OVRLD', font=f, fill=K, anchor='mm')
d.rectangle([size * 0.14, size * 0.58, size * 0.86, size * 0.63], fill=K)
im.save('resources/icon-only.png')
Image.new('RGBA', (size, size), Y).save('resources/icon-background.png')
fg = Image.new('RGBA', (size, size), (0, 0, 0, 0)); d = ImageDraw.Draw(fg)
f = fit(d, 'OVRLD', size * 0.52, 200)
d.text((size / 2, size * 0.47), 'OVRLD', font=f, fill=K, anchor='mm')
d.rectangle([size * 0.24, size * 0.58, size * 0.76, size * 0.6], fill=K)
fg.save('resources/icon-foreground.png')
sp = Image.new('RGBA', (2732, 2732), Y); d = ImageDraw.Draw(sp)
f = fit(d, 'OVRLD', 1700, 420)
d.text((1366, 1300), 'OVRLD', font=f, fill=K, anchor='mm')
d.rectangle([900, 1560, 1832, 1620], fill=K)
sp.save('resources/splash.png'); sp.save('resources/splash-dark.png')
