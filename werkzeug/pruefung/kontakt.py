# Macht aus den Bildschirmfotos der Prüfung pro Gerät einen Kontaktbogen zum Ansehen.
# Aufruf: python3 werkzeug/pruefung/kontakt.py <Ausgabe-Ordner>
import sys, os, glob
from PIL import Image, ImageDraw
out = sys.argv[1] if len(sys.argv) > 1 else 'pruefung-ausgabe'
fs = sorted(glob.glob(os.path.join(out, 'bilder', '*.png')))
geraete = {}
for f in fs:
    geraete.setdefault(os.path.basename(f).split('__')[0], []).append(f)
for g, liste in geraete.items():
    ims = [Image.open(f).convert('RGB') for f in liste]
    w0, h0 = ims[0].size
    sc = min(1.0, 300 / max(w0, h0) * (1.6 if w0 > h0 else 1))
    w, h = int(w0 * sc), int(h0 * sc)
    cols = 6 if w < h else 4
    per = cols * 4
    for teil in range(0, len(ims), per):
        stueck = list(zip(liste[teil:teil + per], ims[teil:teil + per]))
        rows = (len(stueck) + cols - 1) // cols
        W = Image.new('RGB', (cols * w, rows * (h + 16)), 'white'); d = ImageDraw.Draw(W)
        for i, (f, im) in enumerate(stueck):
            x, y = (i % cols) * w, (i // cols) * (h + 16)
            W.paste(im.resize((w, h)), (x, y + 16))
            d.text((x + 3, y + 2), os.path.basename(f).split('__')[1][:-4][:38], fill='black')
        p = os.path.join(out, f'kontakt_{g}_{teil // per + 1}.png'); W.save(p); print(p)
