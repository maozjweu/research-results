/* verify.js - 发布后回验：检查线上页面可访问、且数据脚本包含最新成果
 * 用法: node tools/verify.js [url]   或设置 GH_PAGES_URL
 */
"use strict";
const https = require("https");
const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const URL_ = process.argv[2] || process.env.GH_PAGES_URL || "";

function get(url, depth) {
  depth = depth || 0;
  return new Promise((resolve, reject) => {
    if (depth > 4) return reject(new Error("too many redirects"));
    const mod = url.startsWith("https:") ? https : http;
    const req = mod.get(url + (url.includes("?") ? "&" : "?") + "_=" + Date.now(), { timeout: 30000, headers: { "User-Agent": "research-radar", "Cache-Control": "no-cache" } }, res => {
      if ([301,302,307,308].includes(res.statusCode) && res.headers.location) {
        res.resume();
        return resolve(get(new URL(res.headers.location, url).toString(), depth + 1));
      }
      let d = ""; res.on("data", c => d += c);
      res.on("end", () => resolve({ status: res.statusCode, body: d, headers: res.headers }));
    });
    req.on("error", reject);
    req.on("timeout", () => { req.destroy(); reject(new Error("timeout")); });
  });
}

(async () => {
  if (!URL_) { console.error("[verify] 缺少 URL (参数或 GH_PAGES_URL)"); process.exit(2); }
  const local = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "latest.json"), "utf8"));
  const sample = local.items.slice(0, 3).map(i => i.arxivId).filter(Boolean);

  const base = URL_.replace(/\/[^/]*$/, "/").replace(/\/$/, "/");
  const page = await get(URL_);
  const okStatus = page.status === 200;
  const hasSite = /研究成果发布/.test(page.body);
  const scriptMatch = page.body.match(/src=["']([^"']*site-data\.js)["']/i);
  let dataBody = "";
  if (scriptMatch) {
    const dataUrl = new URL(scriptMatch[1], base).toString();
    const dr = await get(dataUrl);
    if (dr.status === 200) dataBody = dr.body;
  }
  const hasNew = sample.some(id => page.body.includes(id) || dataBody.includes(id));

  const report = {
    url: URL_, checkedAt: new Date().toISOString(),
    httpStatus: page.status, reachable: okStatus,
    siteTitleFound: hasSite, dataScriptLinked: !!scriptMatch,
    dataScriptFetched: dataBody.length > 0,
    latestDataPresent: hasNew, bytes: page.body.length,
    localTotal: local.total, sample,
  };

  fs.mkdirSync(path.join(ROOT, "tools", "logs"), { recursive: true });
  fs.writeFileSync(path.join(ROOT, "tools", "logs", "verify-last.json"), JSON.stringify(report, null, 2), "utf8");
  console.log("[verify] " + JSON.stringify(report));

  if (okStatus && hasSite && scriptMatch && hasNew) {
    console.log("[verify] ✅ 线上页面可访问，且已包含最新成果数据");
    process.exit(0);
  } else if (okStatus && hasSite && scriptMatch) {
    console.error("[verify] ⚠️ 页面可访问，但数据脚本未包含本次样本（可能缓存/CDN 延迟）");
    process.exit(4);
  } else {
    console.error("[verify] ❌ 回验未通过");
    process.exit(4);
  }
})().catch(e => { console.error("[verify] 异常: " + e.message); process.exit(1); });
