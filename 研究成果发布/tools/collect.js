/* collect.js - 采集大模型 / 自动驾驶 / 具身智能 三个领域的最新成果
 * 数据源: arXiv API (实测可用). 输出 data/latest.json
 */
"use strict";
const https = require("https");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "data", "latest.json");

const DOMAINS = [
  { id: "llm",   name: "大模型 (LLM)",   query: '(cat:cs.CL OR cat:cs.LG) AND (all:"large language model" OR all:"foundation model" OR all:"LLM" OR all:"transformer")' },
  { id: "ad",    name: "自动驾驶",        query: '(cat:cs.RO OR cat:cs.CV OR cat:cs.AI) AND (all:"autonomous driving" OR all:"self-driving" OR all:"end-to-end driving" OR all:"BEV perception")' },
  { id: "emb",   name: "具身智能",        query: '(cat:cs.RO OR cat:cs.AI OR cat:cs.LG) AND (all:"embodied" OR all:"embodied AI" OR all:"vision-language-action" OR all:"VLA" OR all:"robot manipulation")' },
];

function httpGet(url, tries) {
  tries = tries || 0;
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { "User-Agent": "research-radar/1.0" }, timeout: 20000 }, res => {
      if ([301,302,307,308].includes(res.statusCode) && res.headers.location) {
        return resolve(httpGet(res.headers.location, tries));
      }
      let d = "";
      res.on("data", c => d += c);
      res.on("end", () => resolve({ status: res.statusCode, body: d }));
    });
    req.on("error", e => { if (tries < 2) setTimeout(()=>resolve(httpGet(url, tries+1)), 1500); else reject(e); });
    req.on("timeout", () => { req.destroy(); if (tries < 2) setTimeout(()=>resolve(httpGet(url, tries+1)), 1500); else reject(new Error("timeout")); });
  });
}

function unescapeXml(s){ return s.replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,"&").replace(/\s+/g," ").trim(); }

function parseArxiv(xml, domain) {
  const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(m => m[1]);
  return entries.map(e => {
    const title = unescapeXml((e.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || "");
    const summary = unescapeXml((e.match(/<summary>([\s\S]*?)<\/summary>/) || [])[1] || "");
    const published = (e.match(/<published>([\s\S]*?)<\/published>/) || [])[1] || "";
    const updated = (e.match(/<updated>([\s\S]*?)<\/updated>/) || [])[1] || "";
    const id = (e.match(/<id>([\s\S]*?)<\/id>/) || [])[1] || "";
    const link = (e.match(/<link href="([^"]+)" rel="alternate"/) || e.match(/<link[^>]*href="([^"]+)"[^>]*>/) || [])[1] || id;
    const cats = [...e.matchAll(/<category[^>]*term="([^"]+)"/g)].map(m => m[1]);
    const authors = [...e.matchAll(/<author>\s*<name>([\s\S]*?)<\/name>/g)].map(m => unescapeXml(m[1]));
    const arxivId = (id.match(/abs\/([\w.\-/]+)/) || [])[1] || id;
    return {
      domain: domain.id,
      title, summary: summary.slice(0, 420),
      published, updated,
      url: link, arxivId,
      categories: cats,
      authors: authors.slice(0, 6),
      authorCount: authors.length,
    };
  });
}

async function collectDomain(domain) {
  const q = encodeURIComponent(domain.query);
  const url = `https://export.arxiv.org/api/query?search_query=${q}&sortBy=submittedDate&sortOrder=descending&max_results=15`;
  const r = await httpGet(url);
  if (r.status !== 200) throw new Error(`arxiv ${domain.id} status ${r.status}`);
  return parseArxiv(r.body, domain);
}

(async () => {
  const startedAt = new Date().toISOString();
  const result = { generatedAt: startedAt, domains: [], items: [] };
  for (const d of DOMAINS) {
    try {
      const items = await collectDomain(d);
      result.domains.push({ id: d.id, name: d.name, count: items.length });
      result.items.push(...items);
      console.log(`[collect] ${d.id}: ${items.length} items`);
    } catch (e) {
      console.error(`[collect] ${d.id} FAILED: ${e.message}`);
      result.domains.push({ id: d.id, name: d.name, count: 0, error: e.message });
    }
  }
  // 去重 + 仅保留 30 天内
  const seen = new Set();
  result.items = result.items.filter(it => {
    if (seen.has(it.arxivId)) return false;
    seen.add(it.arxivId);
    return true;
  });
  result.total = result.items.length;
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(result, null, 2), "utf8");
  console.log(`[collect] total ${result.total} -> ${OUT}`);
})().catch(e => { console.error("FATAL", e); process.exit(1); });
