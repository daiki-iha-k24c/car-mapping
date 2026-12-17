"""Generate classification-code glyphs. The photo used for validation stays out of training."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import numpy as np

ALPHABET = '0123456789ACFHKLMPXY'


def examples(font_dir):
    rng = np.random.default_rng(3501)
    rows = []
    for filename in ['arial.ttf', 'arialbd.ttf', 'ARIALN.TTF', 'ARIALNB.TTF',
                     'calibri.ttf', 'calibrib.ttf', 'tahoma.ttf', 'tahomabd.ttf']:
        font = ImageFont.truetype(str(Path(font_dir) / filename), 64)
        for label, char in enumerate(ALPHABET):
            for _ in range(36):
                tile = Image.new('L', (120, 120))
                ImageDraw.Draw(tile).text((20, 10), char, font=font, fill=255,
                                          stroke_width=int(rng.choice([0, 0, 0, 1, 2])))
                skew = 0 if _ % 3 == 0 else rng.uniform(-.15, .15)
                tile = tile.transform(tile.size, Image.Transform.AFFINE,
                                      (1, skew, -60 * skew, 0, 1, 0))
                tile = tile.crop(tile.getbbox())
                h = int(rng.integers(15, 60))
                ratio = rng.uniform(.44, .81)
                tile = tile.resize((round(h * ratio), h), Image.Resampling.BILINEAR)
                ink = tile.point(lambda v: 255 if v > 120 else 0)
                ink = ink.resize((8, 8), Image.Resampling.BOX)
                rows.append([label, *(np.asarray(ink).flatten() / 255), ratio])
    return np.asarray(rows)
