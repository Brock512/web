const fs = require("fs");
const { chromium } = require("/app/tests/node_modules/playwright");
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  for (const f of process.argv.slice(2)) {
    const svg = fs.readFileSync(f, "utf8").replace(/currentColor/g, "#000");
    const url = await p.evaluate(async (svg) => {
      const img = new Image(); img.src = "data:image/svg+xml;base64," + btoa(svg); await img.decode();
      const c = document.createElement("canvas"); c.width = 1000; c.height = 1000;
      const x = c.getContext("2d"); const k = Math.min(1000 / img.width, 1000 / img.height); x.drawImage(img, 0, 0, img.width * k, img.height * k); return c.toDataURL();
    }, svg);
    fs.writeFileSync(f.replace(".svg", ".png"), Buffer.from(url.split(",")[1], "base64"));
  }
  await b.close();
})();
