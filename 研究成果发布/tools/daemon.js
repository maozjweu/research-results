/* daemon.js - 常驻循环: 每 LOOP_MINUTES(默认10) 分钟执行一次 cycle.js
 * 用法: node tools/daemon.js
 * 停止: Ctrl+C 或删除 tools/state/STOP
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

const MIN = Math.max(1, parseInt(process.env.LOOP_MINUTES || "10", 10));
const NODE = process.execPath;

function log(s) {
  const line = "[" + new Date().toISOString() + "] " + s;
  console.log(line);
  try { fs.appendFileSync(path.join(TOOLS, "logs", "daemon.log"), line + "\n"); } catch (e) {}
}

function once() {
  if (fs.existsSync(path.join(STATE, "STOP"))) { log("检测到 STOP 文件，退出循环"); process.exit(0); }
  log(`--- 新一轮（间隔 ${MIN} 分钟）---`);
  const r = spawnSync(NODE, [path.join(TOOLS, "cycle.js")], { cwd: ROOT, encoding: "utf8" });
  process.stdout.write(r.stdout || "");
  if (r.stderr) process.stderr.write(r.stderr);
}

log(`daemon 启动，每 ${MIN} 分钟循环一次；工作目录 ${ROOT}`);
once();
const timer = setInterval(once, MIN * 60 * 1000);
process.on("SIGINT", () => { log("收到 SIGINT，退出"); clearInterval(timer); process.exit(0); });
process.on("SIGTERM", () => { clearInterval(timer); process.exit(0); });

