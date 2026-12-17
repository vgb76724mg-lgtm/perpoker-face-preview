# Builds verify/perpoker_v1_verify.png from the E2E screenshots.
from PIL import Image, ImageDraw, ImageFont
import os
D = os.path.dirname(os.path.abspath(__file__))
T = os.path.join(D, "tmp")
panels = [("1. /play — solo vs High Rollers, mid-hand", "play_midhand.png"), ("2. /tv — living-room table, QR + room code", "tv_table.png"), ("3. /hand — private phone", "hand_phone.png")]
H = 720
imgs = []
for label, f in panels:
    im = Image.open(os.path.join(T, f)).convert("RGB")
    w = round(im.width * H / im.height)
    imgs.append((label, im.resize((w, H), Image.LANCZOS)))
pad = 24; top = 110; lab = 46
W = sum(i.width for _, i in imgs) + pad * (len(imgs) + 1)
out = Image.new("RGB", (W, top + lab + H + pad + 40), (10, 22, 16))
d = ImageDraw.Draw(out)
def font(sz, bold=True):
    for p in ["/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"]:
        if os.path.exists(p): return ImageFont.truetype(p, sz)
    return ImageFont.load_default()
d.text((pad, 22), "Perpoker Face v1.1 — caricatures + subtle Q / patriot / odd-flag pass", fill=(255, 213, 79), font=font(40))
d.text((pad, 70), "FREE PLAY-MONEY CHIPS · NO REAL MONEY  |  unit + fuzz + live Playwright E2E all passing", fill=(230, 230, 230), font=font(22, False))
x = pad
for label, im in imgs:
    d.text((x, top + 8), label, fill=(255, 255, 255), font=font(22))
    out.paste(im, (x, top + lab))
    d.rectangle([x - 2, top + lab - 2, x + im.width + 1, top + lab + H + 1], outline=(255, 214, 0), width=3)
    x += im.width + pad
out.save(os.path.join(D, "perpoker_v1_1_verify.png"))
print("saved", out.size)
