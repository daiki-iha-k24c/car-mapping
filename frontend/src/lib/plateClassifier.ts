import { adjustment, key, type Adjustment } from "./plateLearning.ts";
import model from "./plateDigits.json" with { type: "json" };

const dot = (row: number[], x: number[]) =>
  row.reduce((sum, v, i) => sum + v * x[i], 0);
function hidden(vec: number[]) {
  const input = vec.map((v) => v - 0.5);
  return model.w.map((row, i) => Math.tanh(dot(row, input) + model.b[i]));
}
function classify(vec: number[], extra?: Adjustment) {
  const h = hidden(vec);
  const logits = model.v.map(
    (row, i) => dot(row, h) + model.c[i] + (extra ? dot(extra[i], h) : 0),
  );
  const max = Math.max(...logits);
  const probs = logits.map((v) => Math.exp(v - max));
  const sum = probs.reduce((a, b) => a + b, 0);
  return {
    digit: logits.indexOf(max),
    confidence: 1 / sum,
    h,
    probs: probs.map((p) => p / sum),
  };
}

export function predictDigits(
  vectors: number[][],
  fallback: string,
  user?: string,
) {
  const weights = adjustment(user);
  const digits = vectors
    .map((vec, i) => {
      const old = fallback.length === vectors.length ? fallback[i] : "";
      if (vec.length !== 65) return old;
      const { digit, confidence } = classify(vec, weights);
      return confidence >= 0.7 ? String(digit) : old;
    })
    .join("");
  return digits.length === vectors.length ? digits : "";
}

// Only adjust the output layer, after the owner confirms a corrected registration.
export function learnDigits(
  user: string,
  vectors: number[][],
  original: string,
  corrected: string,
) {
  if (
    !/^\d{1,4}$/.test(corrected) ||
    corrected.length !== vectors.length ||
    original.length !== corrected.length
  )
    return;
  const weights =
    adjustment(user) ?? Array.from({ length: 10 }, () => Array(32).fill(0));
  let changed = false;
  vectors.forEach((vec, i) => {
    if (vec.length !== 65 || original[i] === corrected[i]) return;
    const { h, probs } = classify(vec, weights);
    weights.forEach((row, d) =>
      row.forEach((value, j) => {
        row[j] = Math.max(
          -0.3,
          Math.min(
            0.3,
            value +
              0.065 * ((d === Number(corrected[i]) ? 1 : 0) - probs[d]) * h[j],
          ),
        );
      }),
    );
    changed = true;
  });
  if (changed)
    try {
      localStorage.setItem(key(user), JSON.stringify(weights));
    } catch {
      /* A failed local update must not affect registration. */
    }
}
