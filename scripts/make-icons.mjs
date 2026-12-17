// Generates favicon / app / social icons from the NOIZY CHEAT logo.
// Run: node scripts/make-icons.mjs
import sharp from "sharp";
import pngToIco from "png-to-ico";
import { writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const src = path.join(root, "client/public/assets/noizy-logo.jpg"); // wide logo: social card only
const mark = path.join(root, "client/public/assets/noizy-mark.png"); // square N mark kept for reference, not used
const out = path.join(root, "client/public");
const BG = { r: 5, g: 5, b: 5, alpha: 1 };

async function square(size) {
  return sharp(src).resize(size, size, { fit: "contain", background: BG }).png().toBuffer();
}

const sizes = { "favicon-32.png": 32, "favicon-48.png": 48, "favicon-96.png": 96, "favicon-144.png": 144, "favicon-192.png": 192, "favicon-512.png": 512, "apple-touch-icon.png": 180 };
for (const [name, size] of Object.entries(sizes)) {
  await writeFile(path.join(out, name), await square(size));
}
const ico = await pngToIco([await square(16), await square(32), await square(48)]);
await writeFile(path.join(out, "favicon.ico"), ico);

// 1200x630 social card: logo centred on the brand black.
const logo = await sharp(src).resize(480, 480, { fit: "contain", background: BG }).png().toBuffer();
await sharp({ create: { width: 1200, height: 630, channels: 4, background: BG } })
  .composite([{ input: logo, gravity: "center" }])
  .png()
  .toFile(path.join(out, "og-image.png"));

console.log("Icons written to", out);
