import fs from "fs";
import { createRequire } from "module";
import imagemin from "imagemin";
import loggy from "loggy";
import plur from "plur";
import prettyBytes from "pretty-bytes";
import sharp from "sharp";

// Node >= 22.12 can require() ES modules, which keeps plugin loading synchronous
const require = createRequire(import.meta.url);
const loadPlugin = name => {
  const mod = require(name);
  return mod.default || mod;
};

const imageminPattern = /\.(gif|jpg|jpeg|jpe|jif|jfif|jfi|png|svg|svgz)$/;

const startsWith = (buf, bytes) => bytes.every((byte, i) => buf[i] === byte);

// Built-in sharp minifiers, written as imagemin plugins (buffer => Promise<buffer>).
// Each one only touches its own format and keeps the original unless the
// result is smaller.
const sharpPlugin = (magic, encode) => (options = {}) => async buf => {
  if (!startsWith(buf, magic)) return buf;
  const out = await encode(buf, options);
  return out.length < buf.length ? out : buf;
};

const builtinPlugins = {
  "sharp-jpeg": sharpPlugin([0xff, 0xd8, 0xff], (buf, options) =>
    // .rotate() applies the EXIF orientation, which sharp otherwise drops
    sharp(buf)
      .rotate()
      .jpeg({ mozjpeg: true, quality: 85, ...options })
      .toBuffer()
  ),
  "sharp-png": sharpPlugin([0x89, 0x50, 0x4e, 0x47], (buf, options) =>
    sharp(buf)
      .png({ compressionLevel: 9, adaptiveFiltering: true, ...options })
      .toBuffer()
  ),
  "sharp-gif": sharpPlugin([0x47, 0x49, 0x46, 0x38], (buf, options) =>
    sharp(buf, { animated: true })
      .gif({ reuse: true, effort: 10, ...options })
      .toBuffer()
  )
};

const imageminPlugins = {
  "sharp-gif": true,
  "sharp-jpeg": true,
  "sharp-png": true,
  "imagemin-svgo": true
};

const exports = class {
  constructor(config) {
    this.config = config.plugins.imagemin || {};

    if (new Object(this.config.plugins) !== this.config.plugins)
      this.config.plugins = {};

    this.config.plugins = Object.assign(
      {},
      imageminPlugins,
      this.config.plugins
    );
    this.plugins = [];
    let pluginLoads = 0;
    for (const plugin in this.config.plugins) {
      const options = this.config.plugins[plugin];
      if (!options) continue;
      else pluginLoads++;
      try {
        const factory = builtinPlugins[plugin] || loadPlugin(plugin);
        if (new Object(options) === options)
          this.plugins.push(factory(options));
        else this.plugins.push(factory());
      } catch (err) {
        loggy.warn(`[imagemin] failed to load ${plugin}:`, err.message);
      }
    }
    if (!this.plugins.length && pluginLoads)
      throw new Error("No imagemin plugins loaded");

    if (!("pattern" in this.config)) this.config.pattern = imageminPattern;
    if (!("concurrency" in this.config)) this.config.concurrency = 2;
    this.config.pattern = new RegExp(this.config.pattern);
  }

  onCompile(files, assets) {
    const startTime = Date.now();
    // Copy each image's data and path now: brunch disposes every asset (clearing
    // `compiled` and `path`) once a one-off build ends, without waiting for
    // onCompile hooks to finish.
    const queue = assets
      .filter(asset => this.config.pattern.test(asset.destinationPath))
      .map(asset => ({
        data: Buffer.from(asset.compiled),
        destinationPath: asset.destinationPath
      }));
    const count = queue.length;
    let oldBytes = 0;
    let newBytes = 0;

    const minify = async ({ data, destinationPath }) => {
      oldBytes += data.length;
      const buffer = await imagemin.buffer(data, { plugins: this.plugins });
      if (!buffer.length || buffer.length >= data.length) {
        newBytes += data.length; // brunch already copied the original
        return;
      }
      newBytes += buffer.length;
      await fs.promises.writeFile(destinationPath, buffer);
    };

    // sharp encodes on libuv's thread pool (4 threads by default), which file
    // reads share. Brunch runs every onCompile hook at once, so minifying all
    // images together starves other plugins' I/O (Cloudinary uploads time out).
    const worker = async () => {
      while (queue.length) await minify(queue.shift());
    };
    const workers = Math.max(1, Math.min(this.config.concurrency, count));

    return Promise.all(Array.from({ length: workers }, worker))
      .then(() => {
        const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
        const saved = prettyBytes(oldBytes - newBytes);

        loggy.info(
          `[imagemin] minified ${count} ${plur(
            "image",
            count
          )} to save ${saved} in ${elapsed} sec`
        );
      })
      .catch(err => {
        loggy.error("[imagemin] minification failed:", err.message);
      });
  }

  optimize() {}
};

exports.prototype.brunchPlugin = true;
export default exports;
