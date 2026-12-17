import letters from "./plateLetters.json" with { type: "json" };
import { adjustment, key, type Adjustment } from "./plateLearning.ts";
import model from "./plateDigits.json" with { type: "json" };

const dot = (row: number[], x: number[]) =>
  row.reduce((sum, v, i) => sum + v * x[i], 0);
function hidden(vec: number[], net: typeof model) {
  const input = vec.map((v) => v - 0.5);
  return net.w.map((row, i) => Math.tanh(dot(row, input) + net.b[i]));
}
function classify(vec: number[], extra?: Adjustment, net = model) {
  const h = hidden(vec, net);
  const logits = net.v.map(
    (row, i) => dot(row, h) + net.c[i] + (extra ? dot(extra[i], h) : 0),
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
  classification = false,
) {
  const weights = adjustment(user);
  const digits = vectors
    .map((vec, i) => {
      const old = fallback.length === vectors.length ? fallback[i] : "";
      if (vec.length !== 65) return old;
      // Only the two trailing positions of a classification code can contain letters.
      if (classification && i > 0) {
        // Thin H crossbars can straddle two grid rows. Require both full
        // uprights, a central bridge and open ends to distinguish H from 0/8.
        const uprights = [0, 1, 2, 3, 4, 5, 6, 7].every(
          (y) => vec[8 * y] > 0.6 && vec[8 * y + 7] > 0.6,
        );
        const bridge = [2, 3, 4, 5].every(
          (x) => vec[24 + x] + vec[32 + x] > 0.65 && vec[x] + vec[56 + x] < 0.3,
        );
        if (uprights && bridge) return "H";
        const result = classify(vec, undefined, letters);
        const symbol = letters.alphabet[result.digit];
        if (result.digit >= 10 && result.confidence >= 0.9) return symbol;
      }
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
