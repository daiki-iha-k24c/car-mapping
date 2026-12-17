import { classifyKana } from "./kanaClassifier.ts";
import { predictDigits } from "./plateClassifier.ts";
// Front-facing plates. Locate the baseline using connected digit strokes.
type Box = { x: number; y: number; w: number; h: number };
function components(
  mask: Uint8Array,
  width: number,
  queue: Int32Array,
  dots: Box[],
) {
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
      if (mask[p - width]) {
        mask[p - width] = 0;
        queue[count++] = p - width;
      }
      if (mask[p + width]) {
        mask[p + width] = 0;
        queue[count++] = p + width;
      }
      if (x > 0 && mask[p - 1]) {
        mask[p - 1] = 0;
        queue[count++] = p - 1;
      }
      if (x + 1 < width && mask[p + 1]) {
        mask[p + 1] = 0;
        queue[count++] = p + 1;
      }
    }
    const w = right - left + 1,
      h = bottom - top + 1;
    if (
      h >= 4 &&
      h <= 70 &&
      w / h > 0.45 &&
      w / h < 1.6 &&
      count > w * h * 0.48
    )
      dots.push({ x: left, y: top, w, h });
    if (
      h >= 13 &&
      w / h > 0.105 &&
      w / h < 0.95 &&
      count > w * h * 0.2 &&
      (w / h < 0.28 || count < w * h * 0.93)
    )
      boxes.push({ x: left, y: top, w, h });
  }
  return boxes;
}

function pixels(canvas: HTMLCanvasElement) {
  const { width, height } = canvas;
  const data = canvas.getContext("2d")!.getImageData(0, 0, width, height).data;
  // Yellow backgrounds and yellow lettering both have very little blue.
  const gray = new Uint8Array(width * height);
  for (let i = 0; i < gray.length; i++)
    gray[i] =
      (data[4 * i] +
        2 * data[4 * i + 1] +
        Math.max(data[4 * i + 2], Math.min(data[4 * i], data[4 * i + 1]))) /
      4;
  return { gray, data };
}

// Use the local background to separate ink under shadows and uneven lighting.
function localInk(
  gray: Uint8Array,
  width: number,
  height: number,
  lightInk: boolean,
) {
  const stride = width + 1,
    sums = new Uint32Array(stride * (height + 1));
  for (let y = 0; y < height; y++) {
    let sum = 0;
    for (let x = 0; x < width; x++) {
      sum += gray[y * width + x];
      sums[(y + 1) * stride + x + 1] = sums[y * stride + x + 1] + sum;
    }
  }
  const mask = new Uint8Array(gray.length);
  const radius = Math.max(12, Math.round(Math.max(width, height) / 35));
  for (let y = 0; y < height; y++) {
    const a = Math.max(0, y - radius),
      b = Math.min(height, y + radius + 1);
    for (let x = 0; x < width; x++) {
      const l = Math.max(0, x - radius),
        r = Math.min(width, x + radius + 1);
      const mean =
        (sums[b * stride + r] -
          sums[a * stride + r] -
          sums[b * stride + l] +
          sums[a * stride + l]) /
        ((b - a) * (r - l));
      const delta = gray[y * width + x] - mean;
      mask[y * width + x] = (lightInk ? delta : -delta) > 14 ? 0 : 255;
    }
  }
  return mask;
}

// Fallback for oblique photos: search the plate background at reduced resolution.
type Point = { x: number; y: number };
type Frame = { corners: Point[]; score: number };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
function findFrames(gray: Uint8Array, width: number, height: number) {
  const stride = Math.ceil(Math.max(width, height) / 480),
    w = Math.floor(width / stride),
    h = Math.floor(height / stride);
  const queue = new Int32Array(w * h),
    mask = new Uint8Array(w * h),
    frames: Frame[] = [];
  for (const threshold of [175, 110, 65]) {
    for (let i = 0; i < mask.length; i++) {
      const v = gray[stride * ((i % w) + Math.floor(i / w) * width)];
      mask[i] = +(threshold === 65 ? v < threshold : v > threshold);
    }
    for (let i = 0; i < mask.length; i++) {
      if (!mask[i]) continue;
      queue[0] = i;
      mask[i] = 0;
      let n = 1;
      for (let j = 0; j < n; j++) {
        const k = queue[j];
        for (const q of [k - w, k + w, k - 1, k + 1]) {
          if (!mask[q] || Math.abs((q % w) - (k % w)) > 1) continue;
          mask[q] = 0;
          queue[n++] = q;
        }
      }
      if (n < 240 || n > w * h * 0.7) continue;
      // Find the four extremal points along diagonal axes.
      const extremes = [-Infinity, -Infinity, -Infinity, -Infinity],
        corners: Point[] = [];
      for (let j = 0; j < n; j++) {
        const x = queue[j] % w,
          y = Math.floor(queue[j] / w);
        const dots = [-x - y, x - y, x + y, y - x];
        for (let d = 0; d < 4; d++)
          if (dots[d] > extremes[d]) {
            extremes[d] = dots[d];
            corners[d] = { x: x * stride, y: y * stride };
          }
      }
      const [a, b, c, d] = corners;
      const top = distance(a, b),
        bottom = distance(d, c),
        left = distance(a, d),
        right = distance(b, c);
      const ratio = (top + bottom) / (left + right),
        fill = (n * stride * stride * 4) / ((top + bottom) * (left + right));
      if (
        top < 48 ||
        left < 22 ||
        ratio < 1.25 ||
        ratio > 3.1 ||
        fill < 0.42 ||
        fill > 0.96 ||
        Math.abs(a.y - b.y) > top * 0.68 ||
        Math.abs(1 - top / bottom) > 0.36 ||
        Math.abs(1 - left / right) > 0.4
      )
        continue;
      frames.push({
        corners,
        score:
          Math.abs(ratio - 2) +
          Math.abs(fill - 0.7) +
          Math.abs(top / bottom - 1) +
          Math.abs(left / right - 1),
      });
    }
  }
  return frames.sort((a, b) => a.score - b.score).slice(0, 5);
}

function rectify(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  frame: Frame,
) {
  const [a, b, c, d] = frame.corners;
  const canvas = document.createElement("canvas");
  canvas.width = 420;
  canvas.height = 210;
  const ctx = canvas.getContext("2d")!,
    out = ctx.createImageData(420, 210);
  for (let y = 0; y < 210; y++) {
    const t = y / 209;
    const x0 = a.x * (1 - t) + d.x * t,
      x1 = b.x * (1 - t) + c.x * t;
    const y0 = a.y * (1 - t) + d.y * t,
      y1 = b.y * (1 - t) + c.y * t;
    for (let x = 0; x < 420; x++) {
      const u = x / 419;
      const px = Math.min(width - 1, Math.round(x0 * (1 - u) + x1 * u)),
        py = Math.min(height - 1, Math.round(y0 * (1 - u) + y1 * u));
      const src = 4 * (py * width + px),
        dest = 4 * (420 * y + x);
      out.data[dest] = data[src];
      out.data[dest + 1] = data[src + 1];
      out.data[dest + 2] = data[src + 2];
      out.data[dest + 3] = 255;
    }
  }
  ctx.putImageData(out, 0, 0);
  return canvas;
}

export function recognize(
  canvas: HTMLCanvasElement,
  names: string[],
  user?: string,
) {
  const raw = pixels(canvas);
  const direct = detect(raw, canvas.width, canvas.height, names, user);
  if (direct?.regionName && direct.serialRaw && direct.classNumber)
    return direct;
  for (const frame of findFrames(raw.gray, canvas.width, canvas.height)) {
    const cropped = rectify(raw.data, canvas.width, canvas.height, frame);
    const candidate = detect(pixels(cropped), 420, 210, names, user);
    if (candidate?.regionName && candidate.serialRaw && candidate.classNumber)
      return candidate;
  }
  return direct;
}

function detect(
  raw: ReturnType<typeof pixels>,
  width: number,
  height: number,
  names: string[],
  user?: string,
) {
  const { gray, data } = raw;
  let best: ReturnType<typeof scan> = null;
  const queue = new Int32Array(gray.length);
  for (const mode of ["dark", "local", "bright", "dim", "reverse"] as const) {
    const light = mode === "bright" || mode === "reverse";
    let ink = gray;
    if (mode === "local" || mode === "reverse")
      ink = localInk(gray, width, height, light);
    if (mode === "bright" || mode === "dim") {
      ink = new Uint8Array(gray.length);
      for (let i = 0; i < gray.length; i++)
        ink[i] = (light ? gray[i] >= 210 : gray[i] < 125) ? 0 : 255;
    }
    const result = scan(ink, data, width, height, names, light, queue);
    if (result && (!best || result.quality > best.quality)) best = result;
    if (best && best.quality >= 12) break;
  }
  if (!best) return null;
  const { quality, ...fields } = best;
  const serial = fields.vectors.slice(0, -3);
  fields.serialRaw = predictDigits(serial, fields.serialRaw, user);
  fields.classNumber = predictDigits(
    fields.vectors.slice(-3),
    fields.classNumber,
    user,
    true,
  );
  return fields;
}

function scan(
  gray: Uint8Array,
  data: Uint8ClampedArray,
  width: number,
  height: number,
  names: string[],
  lightInk: boolean,
  queue: Int32Array,
) {
  const mask = new Uint8Array(gray.length);
  for (let i = 0; i < gray.length; i++) mask[i] = +(gray[i] < 142);
  const dots: Box[] = [];
  const boxes = components(mask, width, queue, dots)
    .sort((a, b) => b.h - a.h)
    .slice(0, 500);
  const center = (q: Box) => q.x + q.w / 2;
  // Estimate slope and horizontal compression from pairs of serial digits.
  const candidates = [];
  for (const b of boxes) {
    const cx = center(b);
    if (cx < 1.9 * b.h || b.y < 0.4 * b.h) continue;
    const near = boxes.filter(
      (q) =>
        q !== b &&
        center(q) < cx &&
        cx - center(q) < 3.5 * b.h &&
        Math.abs(q.h / b.h - 1) < 0.25,
    );
    // A single digit has three leading dots. Use their baseline and spacing
    // in place of the missing digits and require all three dots.
    const dotRow = dots.filter(
      (q) =>
        q.h / b.h > 0.09 &&
        q.h / b.h < 0.24 &&
        Math.abs(q.y + q.h / 2 - b.y - b.h / 2) < b.h &&
        center(q) < cx &&
        cx - center(q) < 3.4 * b.h,
    );
    for (const first of dotRow) {
      const span = cx - center(first);
      if (span < 1.55 * b.h || span > 3.4 * b.h) continue;
      const rise = b.y + b.h / 2 - first.y - first.h / 2;
      const matches = [1.74, 0.68].every((offset) =>
        dotRow.some(
          (q) =>
            Math.abs(cx - center(q) - (span * offset) / 2.43) < 0.12 * b.h &&
            Math.abs(b.y + b.h / 2 - q.y - q.h / 2 - (rise * offset) / 2.43) <
              0.09 * b.h,
        ),
      );
      if (matches) near.push(first);
    }
    for (const left of near) {
      const single = left.h < b.h * 0.25;
      const dx = cx - center(left),
        slope = (b.y + b.h / 2 - left.y - left.h / 2) / dx;
      if (Math.abs(slope) > 0.46) continue;
      for (const large of [false, true]) {
        const offsets = large
          ? [-2.23, -1.57, -0.67, 0]
          : [-2.43, -1.74, -0.68, 0];
        const top = large ? [-1.23, -0.96, -0.67] : [-1.28, -0.94, -0.6];
        const step = large ? 0.35 : 0.51,
          dy = large ? -0.45 : -0.68;
        for (let start = 0; start < (single ? 1 : 3); start++) {
          const sx = dx / -offsets[start],
            sy = single ? b.h : (left.h + b.h) / 2;
          if (sx / sy < 0.62 || sx / sy > 1.48) continue;
          const base = b.y + (b.h - sy) / 2;
          let shear = 0;
          const point = (x: number, y: number) => ({
            x: cx + x * sx - (y - 0.5) * sy * (slope + shear),
            y: base + y * sy + x * sx * slope,
          });
          function match(x: number, y: number, h: number) {
            const p = point(x, y + h / 2);
            let best: Box | undefined,
              dist = 1;
            for (const q of boxes) {
              const dh = Math.abs(q.h / sy - h) / h;
              if (dh > 0.22) continue;
              const ex = Math.abs(center(q) - p.x) / sx,
                ey = Math.abs(q.y + q.h / 2 - p.y) / sy;
              if (ex > (h === 1 ? 0.19 : 0.14) || ey > 0.15) continue;
              const d = ex + ey + dh * 0.5;
              if (d < dist) {
                dist = d;
                best = q;
              }
            }
            return best;
          }
          let upper = top.map((x) => match(x, dy, step));
          // A tilted front plate can shift the upper row sideways relative to the digits.
          if (lightInk && start === 0 && upper.filter(Boolean).length < 2) {
            for (const tilt of [0.18, -0.18]) {
              shear = tilt;
              upper = top.map((x) => match(x, dy, step));
              if (upper.every(Boolean)) break;
            }
            if (!upper.every(Boolean)) continue;
          }
          if (new Set(upper.filter(Boolean)).size < 2) continue;
          const lower = offsets.map((x) => match(x, 0, 1));
          if (
            (single
              ? !lower[3] || lower.slice(0, 3).some(Boolean)
              : lower.slice(start).some((q) => !q)) ||
            lower.slice(0, start).some(Boolean)
          )
            continue;
          const rank =
            upper.filter(Boolean).length * 2 +
            4 -
            start -
            Math.abs(sx / sy - 1) -
            Math.abs(slope);
          candidates.push({
            large,
            upper,
            lower,
            point,
            rank,
            sx,
            sy,
            slope,
            top,
            dy,
            step,
          });
        }
      }
    }
  }
  const selected = candidates.sort((a, b) => b.rank - a.rank)[0];
  if (!selected) return null;
  const { large, upper, lower, point, rank, sx, sy, slope, top, dy, step } =
    selected;
  const crop = (x: number, y: number, w: number, h: number) => {
    const p = point(x + w / 2, y + h / 2);
    return {
      x: Math.round(p.x - (w * sx) / 2),
      y: Math.round(p.y - (h * sy) / 2),
      w: Math.round(w * sx),
      h: Math.round(h * sy),
    };
  };
  const vectors: number[][] = [];
  const read = (box: Box, charset: string, aligned?: Float32Array | null) => {
    const sample = aligned ?? feature(gray, width, box);
    if (charset === "0123456789") {
      vectors.push(sample ? digitVector(sample, box.w / box.h) : []);
    }
    if (
      charset === "0123456789" &&
      (box.w / box.h < 0.28 ||
        (aligned && box.w / box.h - Math.abs(slope) < 0.26))
    )
      return "1";
    if (!sample) return "";
    // Plate 6 and 9 have an open diagonal stroke instead of a rounded cap.
    if (charset === "0123456789") {
      const band = (y: number) => sample.slice(y * 16, y * 16 + 16);
      const hollow = (y: number) => {
        const line = band(y);
        return line[1] > 0.6 && line[14] > 0.6 && line[7] < 0.35;
      };
      const open = (y: number) => band(y).filter((v) => v > 0.55).length <= 8;
      if (
        (hollow(12) ||
          (band(12)[2] > 0.6 &&
            band(12)[12] > 0.6 &&
            band(12)[7] < 0.35 &&
            band(6)[13] < 0.2)) &&
        open(3) &&
        band(3)[14] < 0.2 &&
        !hollow(4)
      )
        return "6";
      if (hollow(3) && open(12) && band(12)[1] < 0.2 && !hollow(11)) return "9";
    }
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
  const serialOffsets = large
    ? [-2.23, -1.57, -0.67, 0]
    : [-2.43, -1.74, -0.68, 0];
  const serial = lower
    .map((q, i) => {
      if (!q) return "";
      const aligned =
        Math.abs(slope) > 0.09
          ? patch(serialOffsets[i] - 0.31, -0.035, 0.62, 1.07)
          : null;
      return read(q, digits, aligned);
    })
    .slice(lower.findIndex(Boolean));
  const code = upper.map((q, i) =>
    read(q ?? crop(top[i] - 0.14, dy - 0.025, 0.28, step + 0.05), digits),
  );
  // Read the entire place name against the list of valid regions. Sample in
  // plate coordinates so a sloping baseline doesn't cut through adjacent glyphs.
  function patch(x: number, y: number, w: number, h: number) {
    const size = 40,
      buf = new Uint8Array(size * size);
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        const p = point(x + ((i + 0.5) * w) / size, y + ((j + 0.5) * h) / size);
        buf[j * size + i] =
          gray[Math.round(p.y) * width + Math.round(p.x)] ?? 255;
      }
    return feature(buf, size, { x: 0, y: 0, w: size, h: size });
  }
  const costs = new Map<string, number>();
  const span = large ? 0.76 : 1.14;
  for (const length of [1, 2, 3, 4]) {
    const options = names.filter((n) => n.length === length);
    if (!options.length) continue;
    for (const spanScale of length >= 3 ? [1, 1.08] : [1]) {
      const cw = length === 1 ? span * 0.52 : (span * spanScale) / length;
      for (const shift of length >= 3
        ? [0, -0.07, 0.07, 0.11, 0.15]
        : [0, -0.07, 0.07]) {
        const chars = Array.from({ length }, (_, i) =>
          patch(
            (large ? -2.17 : -2.63) +
              i * cw +
              shift +
              (length === 1 ? span * 0.24 : 0),
            large ? -0.49 : -0.73,
            cw,
            large ? 0.4 : 0.6,
          ),
        );
        if (chars.some((c) => !c)) continue;
        for (const name of options) {
          let total = 0;
          for (let i = 0; i < length; i++) {
            const ref = template(name[i]),
              sample = chars[i]!;
            if (!ref) {
              total = Infinity;
              break;
            }
            for (let j = 0; j < 256; j++) total += (sample[j] - ref[j]) ** 2;
          }
          const cost = total / (256 * length) + Math.abs(shift) * 0.07;
          costs.set(name, Math.min(costs.get(name) ?? 1, cost));
        }
      }
    }
  }
  const ranked = [...costs].sort((a, b) => a[1] - b[1]);
  const region =
    ranked.length &&
    ranked[0][1] < 0.235 &&
    (ranked[1]?.[1] ?? 1) - ranked[0][1] > 0.009
      ? ranked[0][0]
      : "";
  // Vote over several nearby crops to tolerate perspective and slight offset.
  const variants = [
    [0, 0, 1],
    [-0.08, 0, 1],
    [0.08, 0, 1],
    [0, -0.06, 1],
    [0, 0.06, 1],
    [0, 0, 0.86],
    [0, 0, 1.12],
  ];
  const masks = variants.map(([dx, dy, scale]) => {
    const w = (large ? 0.48 : 0.65) * scale,
      h = (large ? 0.48 : 0.66) * scale;
    return patch(
      (large ? -2.78 : -3.035) + dx - w / 2,
      (large ? 0.46 : 0.51) + dy - h / 2,
      w,
      h,
    );
  });
  const prediction = classifyKana(masks);
  const kana = prediction.confidence >= 0.5 ? prediction.symbol : "";
  // Compare the blue channel with red and green in the bright parts of the serial.
  // These are the background on white/yellow plates and the strokes on green/black.
  let yellow = 0,
    bright = 0;
  for (const q of lower) {
    if (!q) continue;
    for (let y = q.y; y < q.y + q.h; y++)
      for (let x = q.x; x < q.x + q.w; x++) {
        const i = y * width + x;
        if (gray[i] < 142 !== lightInk) continue;
        const p = 4 * i;
        bright++;
        if (data[p + 2] < 0.72 * Math.min(data[p], data[p + 1])) yellow++;
      }
  }
  const warm = yellow > bright * 0.5;
  const color: "green" | "black" | "yellow" | "white" = lightInk
    ? warm
      ? "black"
      : "green"
    : warm
      ? "yellow"
      : "white";
  if (!region && (!code.every(Boolean) || !serial.every(Boolean))) return null;
  return {
    vectors,
    quality:
      rank +
      (region ? 2 : 0) +
      (serial.every(Boolean) ? 2 : 0) +
      (code.every(Boolean) ? 1 : 0),
    kanaSamples: masks,
    regionName: region,
    classNumber: code.every(Boolean) ? code.join("") : "",
    kana,
    serialRaw: serial.every(Boolean) ? serial.join("") : "",
    color,
  };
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

export async function readPlate(file: File, names: string[], user?: string) {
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
    const detected = recognize(canvas, names, user);
    if (!detected) return null;
    const { kanaSamples, ...fields } = detected;
    return fields;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Downsample the normalized 16x16 ink mask; retain aspect ratio for narrow ones.
function digitVector(mask: Float32Array, ratio: number) {
  const v = new Array<number>(64).fill(0);
  for (let i = 0; i < 256; i++)
    v[(i >> 5) * 8 + ((i % 16) >> 1)] += mask[i] / 4;
  return v.concat(Math.min(1, ratio));
}

export { learnDigits } from "./plateClassifier.ts";
