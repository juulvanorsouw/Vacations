// Prepares the shirt photos in src/assets/shirts for the wardrobe, into src/assets/shirts-ready:
//   <shirt>.webp       the front, cut out and brought down to the size the cloth is drawn at
//   <shirt>-back.webp  the back photo, cropped to the shirt and fitted into the front's outline
// The wardrobe loads these finished pictures instead of doing that work in the browser each time
// the page opens (the fitting of the backs alone took seconds). A shirt without a prepared picture
// still works: the browser then does the same work itself, with the same code (src/lib/shirtCloth.js).
// Runs automatically before `start` and `build`, and only redoes shirts whose photos changed.
import { readdir, stat, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { createCanvas, ImageData } from "@napi-rs/canvas";

// The photo code asks the page for its canvases; here it gets the same thing without a page.
globalThis.ImageData = ImageData;
globalThis.document = { createElement: () => Object.assign(createCanvas(1, 1), { dataset: {} }) };
const { cutOut, cropToShirt, broughtDown, backCloth } = await import("../src/lib/shirtCloth.js");

const SRC = path.resolve("src/assets/shirts");
const OUT = path.resolve("src/assets/shirts-ready");
const IMAGE = /\.(jpe?g|png|webp|avif)$/i;
const CODE = ["scripts/shirts.mjs", "src/lib/shirtCloth.js", "src/lib/fitBack.js"];

const mtime = (p) => stat(p).then((s) => s.mtimeMs, () => 0);

async function read(file) {
  const { data, info } = await sharp(file).rotate().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const c = createCanvas(info.width, info.height);
  c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(data.buffer, data.byteOffset, data.length), info.width, info.height), 0, 0);
  return c;
}

function write(canvas, file) {
  const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
  return sharp(Buffer.from(data.buffer, data.byteOffset, data.length), { raw: { width: canvas.width, height: canvas.height, channels: 4 } })
    .webp({ quality: 88, alphaQuality: 100 }).toFile(file);
}

const files = (await readdir(SRC).catch(() => [])).filter((f) => IMAGE.test(f));
const slug = (f) => f.replace(/\.[^.]+$/, "");
const backs = new Map(files.filter((f) => slug(f).endsWith("-back")).map((f) => [slug(f).slice(0, -5), f]));
const fronts = files.filter((f) => !slug(f).endsWith("-back"));
const codeTime = Math.max(...(await Promise.all(CODE.map(mtime))));
await mkdir(OUT, { recursive: true });

let made = 0;
const wanted = new Set();
for (const f of fronts) {
  const name = slug(f), back = backs.get(name);
  const frontOut = path.join(OUT, name + ".webp"), backOut = path.join(OUT, name + "-back.webp");
  wanted.add(name + ".webp");
  if (back) wanted.add(name + "-back.webp");
  const newest = Math.max(codeTime, await mtime(path.join(SRC, f)), back ? await mtime(path.join(SRC, back)) : 0);
  if ((await mtime(frontOut)) >= newest && (!back || (await mtime(backOut)) >= newest)) continue;
  try {
    const front = cutOut(await read(path.join(SRC, f)));
    await write(front, frontOut);
    if (back) await write(backCloth(front, cropToShirt(broughtDown(await read(path.join(SRC, back)), Math.round(front.height * 1.4)))), backOut);
    made++;
  } catch (err) {
    // Left unprepared: the browser prepares this shirt itself.
    await Promise.all([rm(frontOut, { force: true }), rm(backOut, { force: true })]);
    console.warn(`shirts: could not prepare ${f}: ${err.message}`);
  }
}
// A shirt that was removed or lost its back photo takes its prepared pictures with it.
for (const f of await readdir(OUT)) if (!wanted.has(f)) await rm(path.join(OUT, f), { force: true });
console.log(`shirts: ${fronts.length} shirts, ${made} prepared`);
