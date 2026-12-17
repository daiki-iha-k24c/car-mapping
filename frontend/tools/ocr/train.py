"""Fit a 65 -> 32 -> 10 or 20 character classifier. Run only on consented training crops."""
import json
from pathlib import Path
import sys
import numpy as np

rng = np.random.default_rng(1217)
if len(sys.argv)>3 and sys.argv[3]=='--classification':
    from classification import examples, ALPHABET
    rows = examples(sys.argv[1])
    size = len(ALPHABET)
else:
    rows = np.asarray(json.loads((Path(sys.argv[1]) / 'digits.json').read_text()))
    size = 10
labels, x = rows[:, 0].astype(int), rows[:, 1:]
counts = np.bincount(labels, minlength=size)
if counts.min() < 5:
    raise ValueError("Insufficient examples per class")
print("Examples per character", counts)

# Balanced sampling and small changes in exposure, stroke position and shear.
def batch():
    y = rng.integers(size, size=96)
    indices = [rng.choice(classes[d]) for d in y]
    a = x[indices].copy()
    pixels = a[:, :64].reshape(-1,8,8)
    delta = rng.uniform(-.18,.18,(len(a),1,1)) * np.arange(-3.5,4.5)[None,:,None]
    delta += rng.uniform(-.2,.2,(len(a),1,1))
    if size > 10: delta[::3] = 0
    shifted = np.where(delta>0, np.roll(pixels,1,2), np.roll(pixels,-1,2))
    shifted[:,:,0] *= delta[:,:,0]<=0
    shifted[:,:,-1] *= delta[:,:,0]>0
    pixels += np.abs(delta)*(shifted-pixels)
    a += rng.normal(0,.045,a.shape)
    return np.clip(a,0,1)-.5, np.eye(size)[y]

classes = [np.flatnonzero(labels==i) for i in range(size)]
w = rng.normal(0,.18,(65,32))
b = np.zeros(32)
v = rng.normal(0,.18,(32,size))
c = np.zeros(size)
for step in range(1100 if size==10 else 2200):
    data,target = batch()
    hidden = np.tanh(data @ w + b)
    logits = hidden @ v + c
    probs = np.exp(logits-logits.max(1,keepdims=True))
    error = (probs/probs.sum(1,keepdims=True)-target)/len(data)
    grad = (error @ v.T)*(1-hidden**2)
    rate = .32/(1+step/600)
    for param,g in [(v,hidden.T@error),(c,error.sum(0)),(w,data.T@grad),(b,grad.sum(0))]:
        param -= rate*(g+.0006*param)
model = {k:p.round(5).tolist() for k,p in [('w',w.T),('b',b),('v',v.T),('c',c)]}
if size>10:
    model["alphabet"] = ALPHABET
Path(sys.argv[2]).write_text(json.dumps(model,separators=(',',':'))+'\n')
