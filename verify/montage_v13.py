from PIL import Image, ImageDraw, ImageFont
import os
D = os.path.dirname(os.path.abspath(__file__)); T = os.path.join(D, "tmp"); S = os.path.join(D, "shots")
def font(sz, bold=True):
    p = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
    return ImageFont.truetype(p, sz) if os.path.exists(p) else ImageFont.load_default()
rows = [
 [("1. /play winner — flashing gold WINNER halo", S + "/v13_play_winner.png"), ("2. /tv winner — WINNER tag + winning cards glow", S + "/v13_tv_winner.png")],
 [("3. /hand: resting", T + "/hand_resting.png"), ("4. /hand: peek", T + "/hand_peeking.png"),
  ("5. 😊 reaction pill", T + "/hand_emoji_bar.png"), ("6. /hand result", S + "/v13_hand_winner.png")],
 [("7. /tv: phone emojis pop beside THAT seat (max 2)", T + "/tv_emoji.png"), ("8. /tv: player's own profile photo on their seat", T + "/tv_profile.png")],
]
H = 560; pad = 20; lab = 38; top = 100
rendered = []
for row in rows:
    r = []
    for label, f in row:
        im = Image.open(f).convert("RGB"); r.append((label, im.resize((round(im.width * H / im.height), H), Image.LANCZOS)))
    rendered.append(r)
W = max(sum(i.width for _, i in r) + pad * (len(r) + 1) for r in rendered)
out = Image.new("RGB", (W, top + len(rows) * (lab + H + pad)), (10, 22, 16)); d = ImageDraw.Draw(out)
d.text((pad, 18), "Perpoker Face v1.3 — verification montage", fill=(255, 213, 79), font=font(38))
d.text((pad, 64), "Corner-peek · flashing winner · Old Bo speaks only when he loses · 😊 reaction pop-ups · player profile pics  |  75/75 unit+fuzz · 55/55 live E2E", fill=(230, 230, 230), font=font(19, False))
y = top
for r in rendered:
    x = pad
    for label, im in r:
        d.text((x, y + 6), label, fill=(255, 255, 255), font=font(19))
        out.paste(im, (x, y + lab)); d.rectangle([x - 2, y + lab - 2, x + im.width + 1, y + lab + H + 1], outline=(255, 214, 0), width=3)
        x += im.width + pad
    y += lab + H + pad
out.save(os.path.join(D, "perpoker_v1_3_verify.png")); print("saved", out.size)
