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
await page.addInitScript(() => localStorage.clear());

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
  const brandHref = await page.getByRole("link", { name: "CS Pomodoro" }).getAttribute("href");
  if (brandHref !== "https://github.com/constantineserkov/cs-pomodoro") {
    throw new Error(`Unexpected brand link: ${brandHref}`);
  }
  const stopButtons = await page.getByRole("button", { name: "Stop" }).count();
  if (stopButtons !== 0) throw new Error("Stop button should not be present.");

  const canvasPng = await page.locator("canvas").screenshot({
    path: fileURLToPath(new URL("canvas-desktop.png", outDir))
  });
  const canvasStats = analyzePng(canvasPng);
  if (canvasStats.litRatio < 0.02 || canvasStats.uniqueColors < 80) {
    throw new Error(`Canvas appears blank: ${JSON.stringify(canvasStats)}`);
  }

  await page.screenshot({ path: fileURLToPath(new URL("desktop.png", outDir)), fullPage: false });
  const timerWidthBeforeScale = (await page.locator(".timer-readout").boundingBox())?.width ?? 0;
  await page.keyboard.down("Control");
  await page.keyboard.press("=");
  await page.keyboard.up("Control");
  await page.waitForTimeout(120);
  const timerWidthAfterScale = (await page.locator(".timer-readout").boundingBox())?.width ?? 0;
  if (timerWidthAfterScale <= timerWidthBeforeScale) throw new Error("Ctrl + did not increase timer UI scale.");
  await page.getByRole("button", { name: "Start" }).click();
  await page.waitForTimeout(1200);
  const runningText = await page.locator(".timer-readout").innerText();
  if (runningText === timerText) throw new Error("Timer did not advance after Start.");

  await page.getByRole("button", { name: "Settings" }).click();
  const backgroundStyle = await page.getByRole("button", { name: "Return to timer" }).evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      transitionDuration: style.transitionDuration,
      boxShadow: style.boxShadow,
      backgroundColor: style.backgroundColor
    };
  });
  if (backgroundStyle.transitionDuration !== "0s" || backgroundStyle.boxShadow !== "none") {
    throw new Error(`Background return button should be visually inert: ${JSON.stringify(backgroundStyle)}`);
  }
  await page.getByRole("button", { name: "Return to timer" }).click({ position: { x: 12, y: 120 } });
  const startButtonVisible = await page.getByRole("button", { name: "Pause" }).isVisible();
  if (!startButtonVisible) throw new Error("Clicking settings background did not return to the timer.");

  await page.getByRole("button", { name: "Settings" }).click();
  await page.keyboard.press("Escape");
  if (!(await page.getByRole("button", { name: "Pause" }).isVisible())) {
    throw new Error("Escape did not return to the timer.");
  }

  await page.getByRole("button", { name: "Stats" }).click();
  await page.getByRole("button", { name: "Return to timer" }).click({ position: { x: 12, y: 120 } });
  if (!(await page.getByRole("button", { name: "Pause" }).isVisible())) {
    throw new Error("Clicking stats background did not return to the timer.");
  }

  await page.getByRole("button", { name: "Projects" }).click();
  await page.getByRole("button", { name: "Return to timer" }).click({ position: { x: 12, y: 120 } });
  if (!(await page.getByRole("button", { name: "Pause" }).isVisible())) {
    throw new Error("Clicking projects background did not return to the timer.");
  }

  await page.getByRole("button", { name: "Settings" }).click();
  let clearHistoryWarned = false;
  page.once("dialog", async (dialog) => {
    clearHistoryWarned = dialog.type() === "confirm" && /Clear all saved session history/.test(dialog.message());
    await dialog.dismiss();
  });
  await page.getByRole("button", { name: "Clear History" }).click();
  await page.waitForTimeout(100);
  if (!clearHistoryWarned) throw new Error("Clear History did not show a confirmation warning.");

  await page.getByLabel("Visual mode").selectOption("optimized");
  await page.waitForTimeout(400);
  if (await page.locator("canvas").isVisible()) throw new Error("Optimized mode should hide the 3D canvas.");
  await page.getByLabel("Visual mode").selectOption("animated");
  await page.waitForSelector("canvas", { state: "visible", timeout: 10000 });
  await page.getByRole("button", { name: "Return to timer" }).click({ position: { x: 12, y: 120 } });

  await page.setViewportSize({ width: 1040, height: 780 });
  await page.waitForTimeout(250);
  const narrowLayout = await page.evaluate(() => {
    const timerCore = document.querySelector(".timer-core")?.getBoundingClientRect();
    const rightPanel = document.querySelector(".right-panel")?.getBoundingClientRect();
    return timerCore && rightPanel
      ? {
          timerBottom: timerCore.bottom,
          rightTop: rightPanel.top,
          overlap: rightPanel.top < timerCore.bottom - 8
        }
      : null;
  });
  if (!narrowLayout || narrowLayout.overlap) {
    throw new Error(`Narrow layout overlaps the timer: ${JSON.stringify(narrowLayout)}`);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: "Settings" }).click();
  await page.waitForTimeout(120);
  await page.mouse.move(200, 500);
  await page.mouse.wheel(0, 720);
  await page.waitForTimeout(120);
  const scrollTop = await page.evaluate(() =>
    Math.max(document.scrollingElement?.scrollTop ?? 0, document.documentElement.scrollTop, document.querySelector(".app-shell")?.scrollTop ?? 0)
  );
  if (scrollTop <= 0) throw new Error("Mobile/narrow layout did not scroll with mouse wheel.");
  await page.keyboard.press("Escape");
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
