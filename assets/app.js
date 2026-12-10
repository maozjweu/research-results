/* app.js - 渲染研究成果列表 + 领域筛选 */
"use strict";
(function () {
  const DATA = window.__RESEARCH__ || { items: {}, domains: [] };
  const DOMAIN_META = {
    llm: { name: "大模型", cls: "" },
    ad:  { name: "自动驾驶", cls: "ad" },
    emb: { name: "具身智能", cls: "emb" },
  };
  const grid = document.getElementById("grid");
  const tabs = document.getElementById("tabs");
  const empty = document.getElementById("empty");
  let active = "all";

  function fmt(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  const all = [];
  for (const k of Object.keys(DATA.items || {})) {
    for (const it of DATA.items[k]) all.push(it);
  }
  all.sort((a, b) => (b.published || "").localeCompare(a.published || ""));

  function counts() {
    const c = { all: all.length };
    for (const k of Object.keys(DATA.items || {})) c[k] = DATA.items[k].length;
    return c;
  }

  function renderTabs() {
    const c = counts();
    const items = [["all", "全部 · " + c.all]];
    for (const k of Object.keys(DOMAIN_META)) items.push([k, DOMAIN_META[k].name + " · " + (c[k] || 0)]);
    tabs.innerHTML = "";
    for (const [id, label] of items) {
      const b = document.createElement("button");
      b.className = "tab" + (id === active ? " on" : "");
      b.textContent = label;
      b.onclick = () => { active = id; renderTabs(); render(); };
      tabs.appendChild(b);
    }
  }

  function esc(s) { return (s || "").replace(/[&<>"]/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[m])); }

  function render() {
    const list = active === "all" ? all : (DATA.items[active] || []);
    empty.hidden = list.length > 0;
    grid.innerHTML = "";
    for (const it of list) {
      const meta = DOMAIN_META[it.domain] || { name: it.domain, cls: "" };
      const el = document.createElement("article");
      el.className = "card";
      const cats = (it.categories || []).slice(0, 3).map(c => "<span>" + esc(c) + "</span>").join("");
      el.innerHTML =
        '<span class="badge ' + meta.cls + '">' + esc(meta.name) + '</span>' +
        '<h3>' + esc(it.title) + '</h3>' +
        '<p>' + esc(it.summary) + (it.summary && it.summary.length >= 400 ? "…" : "") + '</p>' +
        '<div class="cats">' + cats + '</div>' +
        '<div class="row"><span>' + fmt(it.published) + ' · ' + (it.authorCount || 0) + " 位作者</span>" +
        '<a href="' + esc(it.url) + '" target="_blank" rel="noopener">arXiv ↗</a></div>';
      grid.appendChild(el);
    }
  }

  document.getElementById("updated").textContent = "最近更新：" + fmt(DATA.generatedAt) + " " + (DATA.generatedAt ? DATA.generatedAt.slice(11, 16) + " UTC" : "");
  document.getElementById("total").textContent = "共 " + all.length + " 条成果";
  document.getElementById("gen").textContent = "生成时间 " + (DATA.generatedAt || "—");
  renderTabs();
  render();
})();
