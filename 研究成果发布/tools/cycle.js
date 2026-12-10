/* cycle.js - 单轮任务: 采集 -> 对比 -> 渲染 -> 发布 -> 回验 -> 记录
 * 用法: node tools/cycle.js
 */
"use strict";
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const TOOLS = path.join(ROOT, "tools");
try { require(path.join(TOOLS, "config.js")).load(); } catch (e) {}
const STATE = path.join(TOOLS, "state");
fs.mkdirSync(STATE, { recursive: true });
fs.mkdirSync(path.join(TOOLS, "logs"), { recursive: true });

const NODE = process.execPath;
function run(script, args) {
  const r = spawnSync(NODE, [path.join(TOOLS, script), ...(args || [])], { cwd: ROOT, encoding: "utf8" });
  return { code: r.status, out: (r.stdout || "") + (r.stderr || "") };
}
function log(line) {
  const s = "[" + new Date().toISOString() + "] " + line;
  console.log(s);
  try { fs.appendFileSync(path.join(TOOLS, "logs", "cycle.log"), s + "\n"); } catch (e) {}
}
function readJSON(p, d) { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch (e) { return d; } }

function derivePagesUrl() {
  if (process.env.GH_PAGES_URL) return process.env.GH_PAGES_URL;
  const repo = process.env.GH_REPO || "";
  if (!repo.includes("/")) return "";
  const [o, r] = repo.split("/");
  const p = (process.env.GH_PATH || "").replace(/^\/+|\/+$/g, "");
  return `https://${o}.github.io/${r}/` + (p ? p + "/" : "");
}

(async () => {
  log("=== cycle 开始 ===");

  const before = readJSON(path.join(ROOT, "data", "latest.json"), { items: [] });
  const beforeIds = new Set((before.items || []).map(i => i.arxivId));

  const c = run("collect.js");
  if (c.code !== 0) { log("采集失败: " + c.out.trim()); process.exit(1); }
  log("采集完成");

  const after = readJSON(path.join(ROOT, "data", "latest.json"), { items: [] });
  const afterItems = after.items || [];
  const fresh = afterItems.filter(i => !beforeIds.has(i.arxivId));
  log(`对比: 本次 ${afterItems.length} 条, 新增 ${fresh.length} 条`);

  const r = run("render.js");
  if (r.code !== 0) { log("渲染失败: " + r.out.trim()); process.exit(2); }
  log("渲染完成");

  if (!process.env.GH_TOKEN || !process.env.GH_REPO) {
    log("未配置 GH_TOKEN/GH_REPO，跳过发布（仅本地更新）");
  } else {
    const p = run("publish.js");
    if (p.code !== 0) { log("发布失败: " + p.out.trim()); process.exit(3); }
    log("发布完成");
    const url = derivePagesUrl();
    if (url) {
      const v = run("verify.js", [url]);
      if (v.code === 0) log("回验通过 ✅ " + url);
      else { log("回验未通过 ❌ " + v.out.trim()); process.exit(4); }
    } else {
      log("未能推导 Pages 地址，跳过线上回验");
    }
  }

  fs.writeFileSync(path.join(STATE, "last-cycle.json"), JSON.stringify({
    at: new Date().toISOString(), total: afterItems.length, fresh: fresh.length,
    freshTitles: fresh.slice(0, 10).map(i => ({ domain: i.domain, date: (i.published || "").slice(0, 10), title: i.title })),
  }, null, 2), "utf8");
  log(`=== cycle 结束（新增 ${fresh.length} 条）===`);
})().catch(e => { log("异常: " + e.message); process.exit(9); });
