// Smoke test with a font held out from training. No user photos needed.
const assert = require("node:assert/strict");
const { createCanvas, GlobalFonts } = require("@napi-rs/canvas");
const { predictDigits } = require("../../src/lib/plateClassifier.ts");
const font = process.argv[2];
if (!font || !GlobalFonts.registerFromPath(font, "HeldOut"))
  throw Error("Provide a test font path");
function glyph(char) {
  const c = createCanvas(100, 100),
    ctx = c.getContext("2d");
  ctx.font = "64px HeldOut";
  ctx.fillText(char, 10, 75);
  const pixels = ctx.getImageData(0, 0, 100, 100).data;
  let x0 = 100,
    x1 = 0,
    y0 = 100,
    y1 = 0;
  for (let y = 0; y < 100; y++)
    for (let x = 0; x < 100; x++)
      if (pixels[(y * 100 + x) * 4 + 3] > 128) {
        x0 = Math.min(x, x0);
        y0 = Math.min(y, y0);
        x1 = Math.max(x, x1);
        y1 = Math.max(y, y1);
      }
  const vec = new Array(64).fill(0);
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 64; x++) {
      const sx = x0 + Math.floor(((x + 0.5) * (x1 - x0 + 1)) / 64),
        sy = y0 + Math.floor(((y + 0.5) * (y1 - y0 + 1)) / 64);
      if (pixels[(sy * 100 + sx) * 4 + 3] > 128)
        vec[(y >> 3) * 8 + (x >> 3)] += 1 / 64;
    }
  return [...vec, 0.58];
}
const letters = "ACFHKLMPXY";
let result = "";
for (const char of letters) {
  const v = glyph(char),
    slots = [v, v, v];
  assert.match(predictDigits(slots, "000"), /^\d{3}$/);
  const code = predictDigits(slots, "000", undefined, true);
  assert.match(code, /^\d/);
  assert.equal(code[1], code[2]);
  result += code[2];
}
console.log(letters, result);
assert.equal(result, letters);
for (const digit of "0123456789") {
  const v = glyph(digit);
  assert.match(predictDigits([v, v, v], "000", undefined, true), /^\d{3}$/);
}
