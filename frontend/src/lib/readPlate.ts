// Front-facing light plates. Locate the baseline using connected digit strokes.
type Box = { x: number; y: number; w: number; h: number };
function components(mask: Uint8Array, width: number) {
  const queue = new Int32Array(mask.length);
  const boxes: Box[] = [];
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    let left = width,
      right = 0,
      top = Math.floor(i / width),
      bottom = top;
    queue[0] = i;
    mask[i] = 0;
    let count = 1;
    for (let j = 0; j < count; j++) {
      const p = queue[j],
        x = p % width;
      left = Math.min(left, x);
      right = Math.max(right, x);
      bottom = Math.max(bottom, Math.floor(p / width));
      for (const k of [p - width, p + width, p - 1, p + 1]) {
        if (!mask[k]) continue;
        mask[k] = 0;
        queue[count++] = k;
      }
    }
    const w = right - left + 1,
      h = bottom - top + 1;
    if (
      h >= 22 &&
      w / h > 0.16 &&
      w / h < 0.76 &&
      count > w * h * 0.2 &&
      count < w * h * 0.93
    )
      boxes.push({ x: left, y: top, w, h });
  }
  return boxes;
}

function pixels(canvas: HTMLCanvasElement) {
  const { width, height } = canvas;
  const data = canvas.getContext("2d")!.getImageData(0, 0, width, height).data;
  const gray = new Uint8Array(width * height);
  for (let i = 0; i < gray.length; i++)
    gray[i] = (data[4 * i] + 2 * data[4 * i + 1] + data[4 * i + 2]) / 4;
  return { gray, data };
}

export function recognize(canvas: HTMLCanvasElement, names: string[]) {
  const { width, height } = canvas;
  const { gray, data } = pixels(canvas);
  const boxes = components(
    gray.map((v) => +(v < 142)),
    width,
  );
  const row = (b: Box, offsets: number[], y: number, h: number) =>
    offsets.map((dx) =>
      boxes.find(
        (q) =>
          Math.abs(q.h / b.h - h) < h * 0.14 &&
          Math.abs((q.y - b.y) / b.h - y) < 0.09 &&
          Math.abs((q.x + q.w / 2 - b.x - b.w / 2) / b.h - dx) < 0.115,
      ),
    );
  for (const b of boxes.sort((a, b) => b.h - a.h)) {
    const cx = b.x + b.w / 2;
    if (
      cx < 3.48 * b.h ||
      cx + 0.32 * b.h > width ||
      b.y < 0.78 * b.h ||
      b.y + b.h > height
    )
      continue;
    const lower = row(b, [-2.43, -1.74, -0.68, 0], 0, 1);
    const upper = row(b, [-1.28, -0.94, -0.6], -0.68, 0.51);
    if (lower.filter(Boolean).length < 2 || upper.some((q) => !q)) continue;
    const crop = (x: number, y: number, w: number, h: number) => ({
      x: Math.round(cx + x * b.h),
      y: Math.round(b.y + y * b.h),
      w: Math.round(w * b.h),
      h: Math.round(h * b.h),
    });
    const read = (box: Box, charset: string) => {
      const sample = feature(gray, width, box);
      if (!sample) return "";
      const scores = [...new Set(charset)]
        .map((char) => {
          const ref = template(char);
          if (!ref) return { char, score: 1 };
          let score = 0;
          for (let i = 0; i < sample.length; i++)
            score += (sample[i] - ref[i]) ** 2;
          return { char, score: score / sample.length };
        })
        .sort((a, b) => a.score - b.score);
      return scores[0]?.score < 0.3 ? scores[0].char : "";
    };
    const digits = "0123456789";
    const serial = lower
      .slice(lower.findIndex(Boolean))
      .map((q) => (q ? read(q, digits) : ""));
    const code = upper.map((q) => read(q!, digits));
    const pairs = names.filter((n) => n.length === 2);
    const region = [0, 1]
      .map((i) =>
        read(
          crop(-2.63 + i * 0.57, -0.73, 0.57, 0.6),
          pairs.map((n) => n[i]).join(""),
        ),
      )
      .join("");
    const kana = read(
      crop(-3.36, 0.18, 0.65, 0.66),
      "あいうえおかきくけこさすせそたてとなにぬねのはひふへほまみむめもやゆよらりるれろわ",
    );
    const bg = crop(-2.78, 0.1, 0.15, 0.15);
    const p = 4 * (bg.y * width + bg.x);
    return {
      regionName: pairs.includes(region) ? region : "",
      classNumber: code.every(Boolean) ? code.join("") : "",
      kana,
      serialRaw: serial.every(Boolean) ? serial.join("") : "",
      color:
        data[p + 2] < data[p] * 0.65 ? ("yellow" as const) : ("white" as const),
    };
  }
  return null;
}

// Trim whitespace and compare ink coverage in a normalized grid.
function feature(gray: Uint8Array, stride: number, box: Box) {
  let l = Infinity,
    t = Infinity,
    r = -1,
    b = -1;
  for (let y = box.y; y < box.y + box.h; y++)
    for (let x = box.x; x < box.x + box.w; x++) {
      if (gray[y * stride + x] >= 142) continue;
      l = Math.min(l, x);
      r = Math.max(r, x);
      t = Math.min(t, y);
      b = Math.max(b, y);
    }
  if (r - l < 4 || b - t < 6) return null;
  const bins = new Float32Array(256);
  for (let j = 0; j < 64; j++)
    for (let i = 0; i < 64; i++) {
      const x = l + Math.floor(((i + 0.5) * (r - l + 1)) / 64);
      const y = t + Math.floor(((j + 0.5) * (b - t + 1)) / 64);
      if (gray[y * stride + x] < 142) bins[(j >> 2) * 16 + (i >> 2)] += 1 / 16;
    }
  return bins;
}
const cache = new Map<string, Float32Array>();
function template(char: string) {
  const cached = cache.get(char);
  if (cached) return cached;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = "black";
  ctx.font = 'bold 50px Arial, "Hiragino Sans", "Yu Gothic", sans-serif';
  ctx.fillText(char, 4, 50);
  const f = feature(pixels(c).gray, 64, { x: 0, y: 0, w: 64, h: 64 })!;
  cache.set(char, f);
  return f;
}

export async function readPlate(file: File, names: string[]) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    const scale = Math.min(
      1,
      1440 / Math.max(image.naturalWidth, image.naturalHeight),
    );
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    canvas
      .getContext("2d")!
      .drawImage(image, 0, 0, canvas.width, canvas.height);
    return recognize(canvas, names);
  } finally {
    URL.revokeObjectURL(url);
  }
}
