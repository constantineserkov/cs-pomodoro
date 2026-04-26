import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const sharp = require("sharp");

const outDir = process.argv[2] ?? "src-tauri/icons";
await mkdir(outDir, { recursive: true });

const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
  <defs>
    <radialGradient id="g" cx="50%" cy="42%" r="62%">
      <stop offset="0" stop-color="#c9b6ff"/>
      <stop offset="0.45" stop-color="#7b2cff"/>
      <stop offset="1" stop-color="#080713"/>
    </radialGradient>
  </defs>
  <rect width="256" height="256" rx="54" fill="#070713"/>
  <circle cx="128" cy="128" r="78" fill="url(#g)"/>
  <path d="M54 137c40-23 108-24 148 0" fill="none" stroke="#8edfff" stroke-width="9" stroke-linecap="round" opacity=".86"/>
  <path d="M78 171c28 15 72 15 100 0" fill="none" stroke="#2d39ff" stroke-width="8" stroke-linecap="round" opacity=".75"/>
  <text x="128" y="146" text-anchor="middle" font-family="Arial, sans-serif" font-size="62" font-weight="800" fill="white">CS</text>
</svg>`;

const png = await sharp(Buffer.from(svg)).png().toBuffer();
await writeFile(join(outDir, "icon.png"), png);
await writeFile(join(outDir, "icon.ico"), makeIco(png));

function makeIco(pngBuffer) {
  const header = Buffer.alloc(22);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);
  header[6] = 0;
  header[7] = 0;
  header[8] = 0;
  header[9] = 0;
  header.writeUInt16LE(1, 10);
  header.writeUInt16LE(32, 12);
  header.writeUInt32LE(pngBuffer.length, 14);
  header.writeUInt32LE(22, 18);
  return Buffer.concat([header, pngBuffer]);
}
