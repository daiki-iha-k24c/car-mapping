import model from "./plateKana.json" with { type: "json" };

function scores(mask: Float32Array) {
  const hidden = model.w.map((row, i) => {
    let value = model.b[i];
    for (let j = 0; j < mask.length; j++) value += row[j] * (mask[j] - 0.5);
    return Math.tanh(value / model.scale);
  });
  const logits = model.v.map((row, i) => {
    let value = model.c[i];
    for (let j = 0; j < hidden.length; j++) value += row[j] * hidden[j];
    return value / model.scale;
  });
  const peak = Math.max(...logits);
  const exp = logits.map((v) => Math.exp(v - peak));
  const total = exp.reduce((a, b) => a + b, 0);
  return exp.map((v) => v / total);
}

export function classifyKana(samples: (Float32Array | null)[]) {
  const votes = new Float64Array(model.alphabet.length);
  let count = 0;
  for (const sample of samples) {
    if (!sample) continue;
    const p = scores(sample);
    for (let i = 0; i < p.length; i++) votes[i] += p[i];
    count++;
  }
  const max = Math.max(...votes);
  const confidence = count ? max / count : 0;
  return { symbol: model.alphabet[votes.indexOf(max)], confidence };
}
