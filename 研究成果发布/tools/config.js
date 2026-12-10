/* config.js - 读取 tools/config.env (KEY=VALUE) 注入环境变量 */
"use strict";
const fs = require("fs");
const path = require("path");
const FILE = path.join(__dirname, "config.env");
function load() {
  let loaded = 0;
  try {
    const txt = fs.readFileSync(FILE, "utf8");
    for (const line of txt.split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (!m) continue;
      let v = m[2].replace(/^["']|["']$/g, "").trim();
      if (v === "") continue;
      process.env[m[1]] = v;
      loaded++;
    }
  } catch (e) { /* 配置文件可选 */ }
  return loaded;
}
module.exports = { load, FILE };
