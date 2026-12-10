/* publish.js - 通过 GitHub REST API 发布研究成果
 * 功能: 仓库不存在则自动创建 -> 上传文件 -> 开启 Pages
 * 配置: tools/config.env 中的 GH_TOKEN / GH_REPO / GH_PATH / GH_BRANCH
 * 用法: node tools/publish.js
 */
"use strict";
const https = require("https");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
try { require(path.join(__dirname, "config.js")).load(); } catch (e) {}
const TOKEN = process.env.GH_TOKEN || "";
const REPO = process.env.GH_REPO || "";
const BRANCH = process.env.GH_BRANCH || "";
const SITE_PATH = (process.env.GH_PATH || "").replace(/^\/+|\/+$/g, "");
const API = "https://api.github.com";

if (!TOKEN) { console.error("[publish] 缺少 GH_TOKEN"); process.exit(2); }
if (!REPO || !REPO.includes("/")) { console.error("[publish] 缺少 GH_REPO (格式 owner/repo)"); process.exit(2); }

function enc(p) { return p.split("/").map(encodeURIComponent).join("/"); }

function api(method, url, body) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const u = new URL(url);
    const req = https.request({
      method, hostname: u.hostname, path: u.pathname + u.search, timeout: 30000,
      headers: {
        "Authorization": "Bearer " + TOKEN,
        "Accept": "application/vnd.github+json",
        "User-Agent": "research-radar",
        "X-GitHub-Api-Version": "2022-11-28",
        "Content-Type": "application/json",
        ...(data ? { "Content-Length": Buffer.byteLength(data) } : {}),
      },
    }, res => {
      let d = ""; res.on("data", c => d += c);
      res.on("end", () => {
        let json = null; try { json = d ? JSON.parse(d) : null; } catch (e) {}
        resolve({ status: res.statusCode, json, text: d });
      });
    });
    req.on("error", reject);
    req.on("timeout", () => { req.destroy(); reject(new Error("api timeout")); });
    if (data) req.write(data);
    req.end();
  });
}

function walk(dir, base, out) {
  base = base || dir; out = out || [];
  const SKIP_DIRS = new Set(["state", "logs", ".git"]);
  const SKIP_FILES = /^(config\.env|\.env.*|.*\.env|.*\.log|.*\.zip|.*\.tmp)$/i;
  for (const name of fs.readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const full = path.join(dir, name);
    const rel = path.relative(base, full).replace(/\\/g, "/");
    if (fs.statSync(full).isDirectory()) walk(full, base, out);
    else if (!SKIP_FILES.test(name) && !/\.log$/i.test(name)) out.push({ full, rel });
  }
  return out;
}

(async () => {
  const me = await api("GET", API + "/user");
  if (me.status !== 200) { console.error("[publish] Token 无效:", me.status, me.text.slice(0, 200)); process.exit(3); }
  const owner = me.json.login;
  const [repoOwner, repoName] = REPO.split("/");
  console.log(`[publish] 登录用户 ${owner} · 目标仓库 ${repoOwner}/${repoName}` + (SITE_PATH ? ` · 目录 ${SITE_PATH}` : " · 仓库根目录"));

  let repo = await api("GET", `${API}/repos/${repoOwner}/${encodeURIComponent(repoName)}`);
  if (repo.status === 404) {
    if (owner !== repoOwner) { console.error("[publish] 仓库不存在且非本人账号，无法创建:", repoOwner); process.exit(4); }
    console.log("[publish] 仓库不存在，正在创建...");
    repo = await api("POST", API + "/user/repos", { name: repoName, private: false, auto_init: true, description: "研究成果发布 · 大模型 / 自动驾驶 / 具身智能 最新成果自动汇总" });
    if (repo.status >= 300) { console.error("[publish] 创建失败:", repo.status, repo.text.slice(0, 200)); process.exit(4); }
    await new Promise(r => setTimeout(r, 3000));
    repo = await api("GET", `${API}/repos/${repoOwner}/${encodeURIComponent(repoName)}`);
  }
  if (repo.status !== 200) { console.error("[publish] 读取仓库失败:", repo.status, repo.text.slice(0, 200)); process.exit(4); }
  const branch = BRANCH || repo.json.default_branch || "main";
  console.log(`[publish] 仓库就绪 · 分支 ${branch}`);

  const files = walk(ROOT);
  let ok = 0, fail = 0;
  for (const f of files) {
    const rel = (SITE_PATH ? SITE_PATH + "/" : "") + f.rel;
    const p = enc(rel);
    const shaRes = await api("GET", `${API}/repos/${repoOwner}/${encodeURIComponent(repoName)}/contents/${p}?ref=${encodeURIComponent(branch)}`);
    const sha = shaRes.status === 200 ? shaRes.json.sha : undefined;
    const up = await api("PUT", `${API}/repos/${repoOwner}/${encodeURIComponent(repoName)}/contents/${p}`, {
      message: "research: " + f.rel + " @ " + new Date().toISOString().slice(0, 16) + "Z",
      branch, content: fs.readFileSync(f.full).toString("base64"), ...(sha ? { sha } : {}),
    });
    if (up.status < 300) { ok++; process.stdout.write("."); }
    else { fail++; console.error(`\n[publish] 失败 ${rel}: ${up.status} ${up.text.slice(0, 160)}`); }
  }
  console.log(`\n[publish] 上传完成: 成功 ${ok} / 失败 ${fail}`);

  const pages = await api("GET", `${API}/repos/${repoOwner}/${encodeURIComponent(repoName)}/pages`);
  if (pages.status === 404) {
    const created = await api("POST", `${API}/repos/${repoOwner}/${encodeURIComponent(repoName)}/pages`, { source: { branch, path: SITE_PATH ? "/" + SITE_PATH : "/" } });
    console.log("[publish] Pages 创建:", created.status, created.status >= 300 ? created.text.slice(0, 160) : "ok");
  } else if (pages.status === 200) {
    console.log("[publish] Pages 已启用:", pages.json.html_url || "");
  } else {
    console.log("[publish] Pages 状态:", pages.status, pages.text.slice(0, 160));
  }

  const pagesUrl = SITE_PATH
    ? `https://${repoOwner}.github.io/${repoName}/${SITE_PATH}/`
    : `https://${repoOwner}.github.io/${repoName}/`;
  const meta = { repo: `${repoOwner}/${repoName}`, branch, path: SITE_PATH, pagesUrl, uploadedAt: new Date().toISOString(), ok, fail };
  fs.writeFileSync(path.join(ROOT, "tools", "state", "last-publish.json"), JSON.stringify(meta, null, 2), "utf8");
  if (fail > 0) process.exit(5);
})().catch(e => { console.error("[publish] 异常:", e.message); process.exit(1); });

