import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const runtimeRequire = createRequire(
  "file:///C:/Users/usual/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/package.json"
);
const { chromium } = runtimeRequire("playwright");
const { PNG } = runtimeRequire("pngjs");

const baseUrl = "http://127.0.0.1:1420";
const outDir = new URL("../artifacts/", import.meta.url);
const outPath = fileURLToPath(outDir);

await mkdir(outPath, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe"
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });

try {
  await page.goto(baseUrl, { waitUntil: "networkidle", timeout: 15000 });
  await page.waitForSelector("canvas", { state: "visible", timeout: 10000 });
  await page.waitForTimeout(900);

  const title = await page.title();
  const timerText = await page.locator(".timer-readout").innerText();
  const canvasBox = await page.locator("canvas").boundingBox();
  if (title !== "CS Pomodoro") throw new Error(`Unexpected title: ${title}`);
  if (!/25:00|24:59/.test(timerText)) throw new Error(`Unexpected timer text: ${timerText}`);
  if (!canvasBox || canvasBox.width < 300 || canvasBox.height < 300) throw new Error("Canvas has an invalid size.");

  const canvasPng = await page.locator("canvas").screenshot({
    path: fileURLToPath(new URL("canvas-desktop.png", outDir))
  });
  const canvasStats = analyzePng(canvasPng);
  if (canvasStats.litRatio < 0.02 || canvasStats.uniqueColors < 80) {
    throw new Error(`Canvas appears blank: ${JSON.stringify(canvasStats)}`);
  }

  await page.screenshot({ path: fileURLToPath(new URL("desktop.png", outDir)), fullPage: false });
  await page.getByRole("button", { name: "Start" }).click();
  await page.waitForTimeout(1200);
  const runningText = await page.locator(".timer-readout").innerText();
  if (runningText === timerText) throw new Error("Timer did not advance after Start.");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: fileURLToPath(new URL("mobile.png", outDir)), fullPage: true });

  console.log(
    JSON.stringify(
      {
        ok: true,
        title,
        initialTimer: timerText,
        runningTimer: runningText,
        canvasStats,
        screenshots: ["artifacts/desktop.png", "artifacts/mobile.png", "artifacts/canvas-desktop.png"]
      },
      null,
      2
    )
  );
} finally {
  await browser.close();
}

function analyzePng(buffer) {
  const image = PNG.sync.read(buffer);
  const colors = new Set();
  let lit = 0;
  let sampled = 0;

  for (let y = 0; y < image.height; y += 4) {
    for (let x = 0; x < image.width; x += 4) {
      const index = (image.width * y + x) << 2;
      const r = image.data[index];
      const g = image.data[index + 1];
      const b = image.data[index + 2];
      const a = image.data[index + 3];
      if (a > 0 && r + g + b > 35) lit += 1;
      colors.add(`${r >> 4},${g >> 4},${b >> 4},${a >> 6}`);
      sampled += 1;
    }
  }

  return {
    width: image.width,
    height: image.height,
    litRatio: Number((lit / sampled).toFixed(4)),
    uniqueColors: colors.size
  };
}
