"""Train a small hiragana classifier on rendered glyphs with camera-like distortions."""
import json
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

alphabet = 'あいうえおかきくけこさすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわを'
fonts = ['YuGothB.ttc', 'YuGothM.ttc', 'meiryo.ttc', 'meiryob.ttc',
         'msgothic.ttc', 'BIZ-UDGothicB.ttc', 'BIZ-UDGothicR.ttc']
rng = np.random.default_rng(42)
samples, labels = [], []
for font_name in fonts:
    font = ImageFont.truetype(str(Path(sys.argv[1]) / font_name), 64)
    for label, char in enumerate(alphabet):
        tiles = []
        for stroke in range(4):
            im = Image.new('L', (100, 100))
            ImageDraw.Draw(im).text((50, 50), char, font=font, fill=255, anchor='mm',
                                    stroke_width=stroke)
            tiles.append(im)
        for _ in range(36):
            shear, tilt = rng.normal(0, .10, 2)
            tile = tiles[rng.choice([0, 1, 1, 2, 2, 3])]
            tile = tile.transform(tile.size, Image.Transform.AFFINE,
                                  (1, shear, -50*shear, tilt, 1, -50*tilt),
                                  Image.Resampling.BILINEAR)
            tile = tile.crop(tile.getbbox())
            h = int(rng.integers(14, 52))
            tile = tile.resize((round(h*rng.uniform(.66, 1.1)), h), Image.Resampling.BILINEAR)
            tile = tile.filter(ImageFilter.GaussianBlur(rng.uniform(0, .85)))
            threshold = rng.integers(65, 185)
            ink = tile.point(lambda p: 255 if p > threshold else 0)
            ink = ink.crop(ink.getbbox()).resize((16,16),Image.Resampling.BOX)
            samples.append(np.array(ink).flatten()/255)
            labels.append(label)

# Only include manually labelled training photos. Keep one in five for evaluation.
if len(sys.argv)>3:
    groups = json.loads(Path(sys.argv[3]).read_text(encoding='utf8'))
    for char, masks in groups:
        if char not in alphabet:
            continue
        for mask in masks:
            samples.extend([mask]*5)
            labels.extend([alphabet.index(char)]*5)
x = np.asarray(samples,dtype=np.float32)-.5
y = np.eye(len(alphabet),dtype=np.float32)[labels]
w = rng.normal(0,.09,(256,48)).astype('f')
b = np.zeros(48,'f')
v = rng.normal(0,.15,(48,len(alphabet))).astype('f')
c = np.zeros(len(alphabet),'f')
for step in range(2600):
    idx = rng.integers(len(x),size=96)
    batch = x[idx] + rng.normal(0,.075,(96,256)).astype('f')
    hidden = np.tanh(batch@w+b)
    pred = np.exp(hidden@v+c)
    err = (pred/pred.sum(1,keepdims=True)-y[idx])/len(idx)
    grad = (err@v.T)*(1-hidden**2)
    rate = .32/(1+step/1000)
    for param,g in [(w,batch.T@grad),(b,grad.sum(0)),(v,hidden.T@err),(c,err.sum(0))]:
        param -= rate*(g+.00035*param)
model = {k:np.rint(p*512).astype(int).tolist() for k,p in [('w',w.T),('b',b),('v',v.T),('c',c)]}
model.update(alphabet=alphabet,scale=512)
Path(sys.argv[2]).write_text(json.dumps(model,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8')
print(len(alphabet),len(samples))
