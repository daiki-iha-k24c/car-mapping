const fs = require("fs"),
  path = require("path"),
  dir = process.argv[2];
const { chromium } = require("playwright-core");
(async () => {
  const server = await (
    await import("vite")
  ).createServer({ server: { host: "127.0.0.1", port: 5289 } });
  await server.listen();
  let browser;
  try {
    browser = await chromium.launch({ channel: "chrome" });
    const page = await browser.newPage();
    await page.route("**/*", (r) => {
      if (
        !r.request().url().startsWith(server.resolvedUrls.local[0]) ||
        r.request().method() !== "GET"
      )
        return r.abort();
      if (r.request().isNavigationRequest())
        return r.fulfill({
          contentType: "text/html",
          body: "<input type=file>",
        });
      return r.continue();
    });
    await page.goto(server.resolvedUrls.local[0]);
    const src = require("child_process").execSync(
      "git show 2a6b3a2:frontend/src/lib/readPlate.ts",
      { encoding: "utf8" },
    );
    const js = require("typescript").transpile(src, { target: 8, module: 99 });
    await page.evaluate(async (js) => {
      const prev = await import(
        URL.createObjectURL(
          new Blob(
            [
              js.replaceAll(
                "./plateClassifier.ts",
                location.origin + "/src/lib/plateClassifier.ts",
              ),
            ],
            { type: "text/javascript" },
          ),
        )
      );
      const now = await import("/src/lib/readPlate.ts");
      const names = (await import("/src/lib/regionIndex.ts")).regions.map(
        (r) => r.name,
      );
      window.run = async () => {
        const file = document.querySelector("input").files[0];
        return Promise.all([
          prev.readPlate(file, names),
          now.readPlate(file, names),
        ]);
      };
    }, js);
    const results = [[], []];
    for (const name of fs
      .readdirSync(dir)
      .filter((n) => /^\d+\.jpg$/.test(n) && parseInt(n, 10) % 5 === 0)) {
      const n = parseInt(name, 10);
      const p = path.join(dir, n + ".jpg"),
        truth = JSON.parse(fs.readFileSync(p + ".json"));
      truth[3] = truth[3].replace(/^0+(?=.)/, "");
      await page.setInputFiles("input", p);
      const both = await page.evaluate(() => window.run());
      both.forEach((v, i) => {
        const arr = v
          ? [v.regionName, v.classNumber, v.kana, v.serialRaw, v.color]
          : [];
        results[i].push(
          truth
            .map((x, k) => (!arr[k] ? "-" : arr[k] === x ? "Y" : "N"))
            .join(""),
        );
      });
    }
    for (const rows of results)
      console.log(
        "n",
        rows.length,
        "all",
        rows.filter((s) => s === "YYYYY").length,
        "blank",
        rows.filter((s) => s === "-----").length,
        "correct/wrong",
        Array.from({ length: 5 }, (_, i) =>
          ["Y", "N"].map((c) => rows.filter((r) => r[i] === c).length),
        ),
      );
  } finally {
    await browser?.close();
    await server.close();
  }
})();
