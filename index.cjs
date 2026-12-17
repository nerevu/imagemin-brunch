// Brunch loads plugins with require(), and only uses the result when it is a
// class with prototype.brunchPlugin set. require() on index.mjs returns the
// module namespace instead, so brunch would silently skip the plugin.
module.exports = require("./index.mjs").default;
