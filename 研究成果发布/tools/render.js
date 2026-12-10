/* render.js - 把 data/latest.json 渲染成 data/site-data.js 供静态页读取 */
"use strict";
const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const SRC = path.join(ROOT, "data", "latest.json");
const OUT = path.join(ROOT, "data", "site-data.js");

const data = JSON.parse(fs.readFileSync(SRC, "utf8"));

// 按领域分组，并按发布时间倒序
const byDomain = {};
for (const it of data.items) {
  (byDomain[it.domain] = byDomain[it.domain] || []).push(it);
}
for (const k of Object.keys(byDomain)) {
  byDomain[k].sort((a, b) => (b.published || "").localeCompare(a.published || ""));
}
const payload = { generatedAt: data.generatedAt, total: data.total, domains: data.domains, items: byDomain };
fs.writeFileSync(OUT, "window.__RESEARCH__ = " + JSON.stringify(payload) + ";\n", "utf8");
console.log("[render] " + OUT + " (" + data.total + " items)");
