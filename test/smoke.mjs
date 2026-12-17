// Smoke test: load the plugin the way brunch does and minify one image per format.
import assert from "assert/strict";
import fs from "fs";
import os from "os";
import path from "path";
import { createRequire } from "module";
import sharp from "sharp";

// Brunch require()s the package and only uses it when the result is a class
// with prototype.brunchPlugin set (brunch/lib/utils/plugins.js).
const Plugin = createRequire(import.meta.url)("..");
assert.equal(typeof Plugin, "function", "require() returns the plugin class");
assert.equal(
  Plugin.prototype.brunchPlugin,
  true,
  "brunch recognizes the plugin"
);

const plugin = new Plugin({ plugins: {} });
assert.equal(plugin.plugins.length, 4, "every default imagemin plugin loads");

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "imagemin-brunch-"));
const noise = sharp(
  Buffer.from(Array.from({ length: 64 * 64 * 3 }, (_, i) => (i * 37) % 256)),
  {
    raw: { width: 64, height: 64, channels: 3 }
  }
);
const images = {
  "a.jpg": await noise
    .clone()
    .jpeg({ quality: 100 })
    .toBuffer(),
  "a.png": await noise
    .clone()
    .png({ compressionLevel: 0 })
    .toBuffer(),
  "a.gif": await noise
    .clone()
    .gif()
    .toBuffer(),
  "a.svg": Buffer.from(
    '<?xml version="1.0"?>\n<!-- comment -->\n<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10">\n  <rect width="10" height="10" fill="#ff0000"/>\n</svg>\n'
  ),
  "a.txt": Buffer.from("not an image")
};

const assets = Object.entries(images).map(([name, compiled]) => ({
  compiled,
  destinationPath: path.join(dir, name)
}));
// Brunch copies each asset to public/ before calling onCompile.
for (const { compiled, destinationPath } of assets)
  fs.writeFileSync(destinationPath, compiled);
const done = plugin.onCompile([], assets);
// Brunch disposes assets right after calling onCompile, without waiting.
for (const asset of assets) Object.assign(asset, { compiled: "", path: "" });
await done;

for (const { destinationPath } of assets) {
  const name = path.basename(destinationPath);
  const out = fs.readFileSync(destinationPath);
  const compiled = images[name];
  if (name.endsWith(".txt")) {
    assert.ok(out.equals(compiled), "non-images are skipped");
    continue;
  }
  assert.ok(out.length > 0, `${name} is not empty`);
  assert.ok(out.length <= compiled.length, `${name} is not larger`);
  if (!name.endsWith(".gif"))
    assert.ok(out.length < compiled.length, `${name} shrinks`);
  if (!name.endsWith(".svg")) {
    const meta = await sharp(out).metadata();
    assert.equal(meta.width, 64, `${name} still decodes`);
  }
}
console.log("smoke: ok");
