# imagemin-brunch
simple image minification for brunch

[![NPM](https://nodei.co/npm/@nerevu/imagemin-brunch.png?mini=true)](https://nodei.co/npm/@nerevu/imagemin-brunch/)

This is a super simple plug-and-play plugin that minifies your images with [imagemin](https://www.npmjs.com/package/imagemin).

```
$ npm install --save-dev @nerevu/imagemin-brunch
$ brunch build --production
18:06:47 - info: compiled 6 files into 2 files, copied 14 in 2.3 sec
18:06:53 - info: minified 9 images to save 334 kB in 5.3 sec
```


## Built-in minification
This plugin automatically minifies the following extensions, with no configuration required:

`.gif` `.jpg` `.jpeg` `.jpe` `.jif` `.jfif` `.jfi` `.png` `.svg` `.svgz`

The actual minification is performed by these [imagemin plugins](https://www.npmjs.com/browse/keyword/imageminplugin):

* `sharp-gif`, `sharp-jpeg`, `sharp-png`: built-in plugins that re-encode with [sharp](https://www.npmjs.com/package/sharp)
* [imagemin-svgo](https://www.npmjs.com/package/imagemin-svgo)

The sharp plugins keep the original file whenever re-encoding doesn't make it smaller. Their defaults:

| Plugin | sharp call | Lossless? |
|---|---|---|
| `sharp-jpeg` | `.rotate().jpeg({ mozjpeg: true, quality: 85 })` | no |
| `sharp-png` | `.png({ compressionLevel: 9, adaptiveFiltering: true })` | yes |
| `sharp-gif` | `.gif({ reuse: true, effort: 10 })` (animation kept) | usually |

Passing an options object to a sharp plugin merges it into these defaults, e.g. `'sharp-jpeg': { quality: 90 }`.

Version 3 replaced imagemin-gifsicle, imagemin-jpegtran and imagemin-optipng with the sharp plugins, since those three download their binaries at install time through unmaintained packages with known vulnerabilities. They can still be enabled by installing them and adding them to `plugins`.


## Make sure you're in production mode
Minifying images takes forever, so I made this plugin an optimizer. By default, this plugin will run whenever brunch is in production mode. Any of these commands should work to minify your images:

```
$ brunch b -p
$ brunch build -p
$ brunch b --production
$ brunch build --production
```

If you are using the default skeleton, `npm run build` should also work.


## Configuration

```js
plugins.imagemin = {
  plugins: {
    'sharp-gif': true,
    'sharp-jpeg': true,
    'sharp-png': true,
    'imagemin-svgo': true
  },
  pattern: /\.(gif|jpg|jpeg|jpe|jif|jfif|jfi|png|svg|svgz)$/,
  concurrency: 2
}
```

### `plugins`
To enable a new imagemin plugin, install it, then create a new key-value pair where the object key is the name of your plugin and give it a truthy value. If you would like to pass options into the plugin, provide an object as your pair's value.

If you want to disable a plugin, add it to this object with a falsy value.

### `pattern`
This is a regular expression pattern used to figure out which files should be passed through to imagemin.

### `concurrency`
How many images to minify at once (default `2`). sharp encodes on Node's libuv thread pool, which file reads share, and brunch runs every plugin's `onCompile` at the same time. Minifying many images at once can starve other plugins' I/O; with all images at once, cloudinary-brunch uploads timed out.
