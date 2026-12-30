/**
 * The documentation's pictures, into docs/screenshots/ (tracked).
 *
 *   node provision.mjs simple-auras-shots   # once
 *   node screenshots.mjs                    # every picture
 *   node screenshots.mjs --only=hero,walls  # some of them
 *
 * The cast is dnd5e's own premade characters in dnd5e's own token art. The maps are Czepeku's, cut
 * down to the part in view and kept in the test world, never in this repository.
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FFMPEG, MAPS_DIR } from "./config.mjs";
import { startFoundry } from "./lib/server.mjs";
import { Session } from "./lib/session.mjs";
import { ensureWorld } from "./lib/worlds.mjs";

const WORLD = "simple-auras-shots";
const GRID = 140; // pixels to a square, in every map used here
const only = process.argv.find(a => a.startsWith("--only="))?.slice(7).split(",") ?? null;
const wants = name => !only || only.includes(name);

const out = fileURLToPath(new URL("../docs/screenshots/", import.meta.url));
const assets = fileURLToPath(new URL("../assets/", import.meta.url));
for ( const folder of [out, assets] ) fs.mkdirSync(folder, { recursive: true });

/** `area` is the part to keep, in squares: left, top, width, height. */
const MAPS = {
  cathedral: { from: "czepeku-225-grand-cathedral-interior", file: "GL_GrandCathedralInterior_Original_Day.jpg", area: [3, 48, 36, 24] },
  crypt: { from: "czepeku-226-grand-cathedral-crypt", file: "GL_CathedralCrypt_Original_Day.jpg", area: [6, 38, 34, 24] },
  catacomb: { from: "czepeku-230-lich-catacomb", file: "GL_LichCatacomb_Emerald.jpg", area: [2, 6, 36, 24] }
};

const { dir } = ensureWorld(WORLD);
const scenes = Object.entries(MAPS).map(([name, map]) => prepareMap(name, map, dir));

const server = await startFoundry(WORLD);
let session;
let failed = false;
try {
  session = await Session.open({ canvas: true, gpu: true, viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
  await shots("build", scenes);

  for ( const [name, scene] of [["hero", "cathedral"], ["cover", "cathedral"], ["walls", "crypt"], ["homemade", "catacomb"], ["reminders", "catacomb"]] ) {
    if ( !wants(name) ) continue;
    await shots("stage", { shot: name, scene });
    const png = path.join(os.tmpdir(), `simple-auras-${name}.png`);
    await session.page.screenshot({ path: png });
    // The cover ships with the module; the rest are only for the documentation.
    const [to, width] = (name === "cover") ? [assets, 1200] : [out, 2400];
    ffmpeg("-i", png, "-vf", `scale=${width}:-1:flags=lanczos`, "-quality", "86", path.join(to, `${name}.webp`));
    fs.rmSync(png);
    console.log(`  ${name}.webp`);
  }

  for ( const name of ["aura-tab", "preset-tab", "effects"] ) {
    if ( !wants(name) ) continue;
    const selector = await shots("open", name);
    await session.page.mouse.move(5, 5);
    await session.page.waitForTimeout(700);
    await session.page.screenshot({ path: path.join(out, `${name}.png`), clip: await session.page.locator(selector).boundingBox() });
    await shots("closeAll");
    console.log(`  ${name}.png`);
  }

  for ( const name of ["in-and-out", "on-the-move"] ) if ( wants(name) ) await film(name);

  const errors = session.errors();
  if ( errors.length ) console.log(`\nConsole errors:\n${errors.slice(0, 8).map(e => e.slice(0, 400)).join("\n")}`);
} catch ( err ) {
  failed = true;
  console.error(err);
  if ( session ) console.error(session.tail(25));
} finally {
  if ( session ) await session.close({ returnToSetup: true }).catch(() => {});
  await server.stop();
}
process.exit(failed ? 1 : 0);

function shots(name, arg) {
  return session.inWorld("shots.mjs", name, arg);
}

/** Record someone walking, as an animated WebP: an ally in and out of the aura, or its bearer. */
async function film(name) {
  await session.page.setViewportSize({ width: 1024, height: 768 });
  await shots("stage", { shot: name, scene: "cathedral" });
  const frames = fs.mkdtempSync(path.join(os.tmpdir(), "simple-auras-"));
  const cdp = await session.context.newCDPSession(session.page);
  const taken = [];
  cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
    const file = path.join(frames, `${String(taken.length).padStart(4, "0")}.jpg`);
    fs.writeFileSync(file, data, "base64");
    taken.push({ file, at: metadata.timestamp });
    cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 95, maxWidth: 2048, maxHeight: 1536 });
  await shots("walk", name);
  await cdp.send("Page.stopScreencast");
  const list = taken.map((f, i) => `file '${path.basename(f.file)}'\nduration ${Math.max(0.01, (taken[i + 1]?.at ?? (f.at + 0.1)) - f.at).toFixed(3)}`);
  fs.writeFileSync(path.join(frames, "list.txt"), list.join("\n"));
  ffmpeg("-f", "concat", "-i", path.join(frames, "list.txt"), "-vf", "fps=15,crop=iw:iw*0.55,scale=960:-2:flags=lanczos",
    "-c:v", "libwebp_anim", "-quality", "75", "-loop", "0", path.join(out, `${name}.webp`));
  fs.rmSync(frames, { recursive: true });
  console.log(`  ${name}.webp (${taken.length} frames captured)`);
}

function ffmpeg(...args) {
  execFileSync(FFMPEG, ["-y", "-loglevel", "error", ...args], { stdio: ["ignore", "inherit", "inherit"] });
}

/** Cut a map to size inside the world, and move its walls to match. */
function prepareMap(name, { from, file, area: [left, top, width, height] }, dir) {
  const source = path.join(MAPS_DIR, from);
  const image = path.join(dir, "maps", `${name}.webp`);
  if ( !fs.existsSync(image) ) {
    fs.mkdirSync(path.dirname(image), { recursive: true });
    ffmpeg("-i", path.join(source, "Maps", file), "-vf", `crop=${[width, height, left, top].map(n => n * GRID).join(":")}`,
      "-quality", "90", image);
  }
  const all = fs.readFileSync(path.join(source, "packs", "maps.db"), "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l));
  const scene = all.find(s => (s.background?.src ?? s.img)?.endsWith(file));
  // Walls are measured from the edge of the padding around the map.
  const pad = size => Math.ceil((size * scene.padding) / GRID) * GRID;
  const shift = [pad(scene.width) + (left * GRID), pad(scene.height) + (top * GRID)];
  const inside = ([x, y]) => (x >= 0) && (y >= 0) && (x <= width * GRID) && (y <= height * GRID);
  const walls = scene.walls
    .map(w => ({ c: w.c.map((v, i) => Math.round(v - shift[i % 2])), door: w.door }))
    .filter(w => inside(w.c.slice(0, 2)) || inside(w.c.slice(2)));
  return { name, src: `worlds/${WORLD}/maps/${name}.webp`, width: width * GRID, height: height * GRID, origin: [left, top], walls };
}
