# 研究成果发布 · Research Radar

自动追踪并汇总 **大模型 / 自动驾驶 / 具身智能** 三大领域的最新研究成果（arXiv 论文），
每 **10 分钟** 采集一次 → 比对新增 → 渲染页面 → 发布到 GitHub → 回验线上 → 循环。

## 一、当前状态

| 能力 | 状态 |
| --- | --- |
| 采集（arXiv API：LLM / 自动驾驶 / 具身智能） | ✅ 已跑通，实测每次约 44 条 |
| 渲染（生成静态页 `index.html` + 数据） | ✅ 已跑通 |
| 每 10 分钟循环（`daemon.js` 常驻进程） | ✅ 已启动运行中 |
| 发布到 GitHub（`publish.js`，REST API） | ⏳ 待填 `GH_TOKEN` / `GH_REPO` |
| 发布后回验线上页面（`verify.js`） | ⏳ 待填 `GH_PAGES_URL` |

> 说明：本机 PowerShell 的 TLS 通道异常（schannel 无凭据），但 **Node.js 自带 TLS 可正常访问**，
> 因此全部脚本用 Node 实现并实测联网成功。

## 二、目录结构

```
research-radar/
├─ index.html              「研究成果发布」页面
├─ assets/{main.css,app.js} 页面样式与交互
├─ data/
│  ├─ latest.json          采集原始结果
│  └─ site-data.js         页面读取的数据（自动生成）
└─ tools/
   ├─ config.env            ★ 配置（Token/仓库/线上地址）
   ├─ collect.js            采集 arXiv 三大领域
   ├─ render.js             渲染 data/site-data.js
   ├─ publish.js            发布到 GitHub（API，含 Pages 初始化）
   ├─ verify.js             发布后回验线上页面
   ├─ cycle.js              单轮：采集→比对→渲染→发布→回验
   ├─ daemon.js             常驻循环（每 10 分钟调用 cycle）
   ├─ run-cycle.cmd         立即执行一轮
   ├─ run-daemon.cmd        前台常驻循环
   ├─ install-task.ps1      注册 Windows 计划任务（可选）
   ├─ logs/                 运行日志
   └─ state/                最近一轮结果
```

## 三、启用 GitHub 发布（两步）

1. 打开 `tools/config.env`，填入：

   ```
   GH_TOKEN=你的GitHub_PAT       # 需 repo 权限
   GH_REPO=你的用户名/仓库名
   GH_PAGES_URL=https://你的用户名.github.io/仓库名/研究成果发布/
   ```

2. 让循环重新加载配置：

   ```powershell
   # 停掉旧进程
   Get-Process node | Where-Object { $_.Path -like '*nodejs*' } | Stop-Process -Force   # 谨慎，按需保留其它 node
   # 重新启动
   cd research-radar
   node tools\daemon.js
   ```

之后每 10 分钟会自动：采集 → 有新成果就提交到仓库 `研究成果发布/` 目录 → 回验 GitHub Pages。

## 四、常用命令

```powershell
node tools\collect.js            # 只采集
node tools\cycle.js              # 跑一轮（本地）
node tools\daemon.js             # 每 10 分钟循环
node tools\verify.js <线上URL>   # 回验线上页面
```

## 五、数据来源

- arXiv API：`export.arxiv.org`
- 领域关键词：
  - 大模型：`large language model / foundation model / LLM / transformer`（cs.CL、cs.LG）
  - 自动驾驶：`autonomous driving / self-driving / end-to-end driving / BEV`（cs.RO、cs.CV、cs.AI）
  - 具身智能：`embodied / VLA / vision-language-action / robot manipulation`（cs.RO、cs.AI、cs.LG）
