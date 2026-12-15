// QC capture: renders frames with the real app renderer (same code path as preview/export)
// and saves them as PNGs for comparison against the reference video frames.
// Usage: node capture.cjs <licenseKey> <outDir> <username> [frames comma list]
const fs = require("fs");
const path = require("path");
const { chromium } = require("/app/tests/node_modules/playwright");

(async () => {
  const [key, outDir, username = "arreezona", frameList, extra] = process.argv.slice(2);
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto("http://localhost:3000/", { waitUntil: "domcontentloaded" });
  const r = await page.request.post("http://localhost:3000/api/license/activate", { data: { key } });
  if (!r.ok() && r.status() !== 409) console.log("activate", r.status(), await r.text());
  const settings = Object.assign({ username, background: "green" }, extra ? JSON.parse(extra) : {});
  await page.evaluate((s) => {
    localStorage.setItem("tokpop.settings.v1", JSON.stringify(s));
  }, settings);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByTestId("preview-canvas").waitFor();
  await page.setInputFiles('[data-testid="editor-pfp-file-input"]', "/app/qc/ref-pfp.png");
  await page.waitForTimeout(800);
  await page.getByTestId("preview-play-pause-btn").click();
  const frames = frameList ? frameList.split(",").map(Number) : Array.from({ length: 151 }, (_, i) => i + 1);
  for (const f of frames) {
    const url = await page.evaluate((idx) => {
      const el = document.querySelector('[data-testid="preview-time-scrubber"]');
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      setter.call(el, String(idx));
      el.dispatchEvent(new Event("input", { bubbles: true }));
      return new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() =>
        res(document.querySelector('[data-testid="preview-canvas"]').toDataURL("image/png")))));
    }, f - 1);
    fs.writeFileSync(path.join(outDir, `f${String(f).padStart(3, "0")}.png`), Buffer.from(url.split(",")[1], "base64"));
  }
  console.log("captured", frames.length, "errors", JSON.stringify(errors));
  await browser.close();
})();
