const fs = require("node:fs"),
  path = require("node:path");
const { createCanvas, loadImage, GlobalFonts } = require("@napi-rs/canvas");
if (process.platform === "win32")
  GlobalFonts.registerFromPath("C:/Windows/Fonts/YuGothB.ttc", "Yu Gothic");
global.document = { createElement: () => createCanvas(64, 64) };
const { recognize } = require("../../src/lib/readPlate.ts");
const names = require("../../src/data/plateRegions.ts").PLATE_REGIONS.map(
  (r) => r.name,
);
const dir = process.argv[2];
async function extract() {
  const rows = [],
    kanaRows = [];
  for (const filename of fs
    .readdirSync(dir)
    .filter((f) => /^\d+\.jpg$/.test(f))) {
    if (parseInt(filename, 10) % 5 === 0) continue;
    const file = path.join(dir, filename);
    const [region, code, kana, number, color] = JSON.parse(
      fs.readFileSync(file + ".json"),
    );
    const im = await loadImage(file);
    const c = createCanvas(im.width, im.height);
    c.getContext("2d").drawImage(im, 0, 0);
    const v = recognize(c, names);
    const serial = number.replace(/^0+(?=.)/, "");
    // Filter by independent fields, never by the kana prediction itself.
    if (
      v &&
      v.color === color &&
      [
        v.regionName === region,
        v.classNumber === code,
        v.serialRaw === serial,
      ].filter(Boolean).length >= 2
    ) {
      const masks = v.kanaSamples
        .filter(Boolean)
        .map((sample) => Array.from(sample));
      if (masks.length) kanaRows.push([kana, masks]);
    }
    if (
      !v ||
      v.color !== color ||
      !(v.regionName === region || v.kana === kana || v.classNumber === code)
    )
      continue;
    const add = (chars, vectors) => {
      if (chars.length !== vectors.length) return;
      vectors.forEach((vec, i) => {
        if (vec.length === 65 && /\d/.test(chars[i]))
          rows.push([Number(chars[i]), ...vec]);
      });
    };
    add(serial, v.vectors.slice(0, -3));
    add(code, v.vectors.slice(-3));
  }
  console.log("kana samples", kanaRows.length);
  fs.writeFileSync(path.join(dir, "kana.json"), JSON.stringify(kanaRows));
  console.log("digit samples", rows.length);
  fs.writeFileSync(path.join(dir, "digits.json"), JSON.stringify(rows));
}
extract().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
