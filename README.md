<p align="center"><a href="https://ibrucewu.github.io/daily-market-dashboard/"><img src="docs/banner.png" alt="ATLAS · 一份简报，读懂全球市场。" width="100%"></a>a></p>p>

# 全球市场行情日报

静态中文日报，只展示最近一次快照。未核实转载许可的市场保持未接入。每日研判暂待人工更新。

## 本地运行

使用带时区数据库的 Python 3.11+，无需安装依赖或配置密钥。

```sh
python3 -m unittest -v
python3 build.py
python3 -m http.server 8000 --directory site
```

访问 http://localhost:8000/ 。构建需联网，首次离线可直接启动服务查看缺失状态。测试样本只在内存中使用。手机窄屏可在周期表内横向滑动。

## 来源、署名和使用依据

通过 Federal Reserve Bank of St. Louis 的 [FRED](https://fred.stlouisfed.org/) 公开 CSV 获取，仅使用下列序列的数值，自行计算变化。遵循 [FRED 使用条款](https://fred.stlouisfed.org/legal/) 及原始来源要求。链接中的序列页提供频率、版权标签和引用信息。

|项目|原始发布方与频率|展示依据|
|---|---|---|
|[DEXCHUS](https://fred.stlouisfed.org/series/DEXCHUS) 每美元人民币元，纽约午间参考汇率|Board of Governors of the Federal Reserve System (US)，H.10 日观测、周发布|FRED 标注 Public Domain: Citation Requested，保留发布方及 FRED 引用|
|[DGS10](https://fred.stlouisfed.org/series/DGS10) 10 年恒定期限美债市场收益率，年化 %|Board of Governors of the Federal Reserve System (US)，H.15 工作日更新|FRED 标注 Public Domain: Citation Requested，保留发布方及 FRED 引用|
|[DCOILWTICO](https://fred.stlouisfed.org/series/DCOILWTICO) 库欣 WTI 日度现货，美元/桶|U.S. Energy Information Administration，经 FRED 滞后发布|[EIA 版权与转载政策](https://www.eia.gov/about/copyrights_reuse.php)，公共领域数据，注明 EIA|

CSV 仅提供观测日期，保留来源当地日期，不推断具体时分。快照与成功抓取时间使用北京时间。已抓取表示读取成功，未必新增观测。来源口径或许可发生变化时需复核。

## 计算及容错

- 各自以最新有效观测为终点。今日、本周、YTD 分别从前一天、上周日、上年末向前找，最多检查七个自然日。7/14 天及 1/3/6/12 月只取对应自然日，短月取月末。缺点留空。
- 收益率差乘 100 为 BP。汇率及商品按相对变化百分比，基数非正留空。预测概率预留百分点。所有变化保留两位小数。
- 检查列名、日期、范围、重复点及倒退，超过 21 天的源数据按失败处理。先读取线上 snapshot.json，单项异常只沿用通过验证的同源快照，否则显示缺失。全部失败以非零退出，保留线上版本。历史序列仅在内存处理，site/snapshot.json 不进 Git。

## GitHub Pages

1. 审核合并到 main 后，在 Settings → Pages → Build and deployment 将 Source 选为 GitHub Actions，并确保仓库允许 Actions 运行。
2. Actions → Market daily → Run workflow，选择 main 手动发布。PR 只跑测试和公开行情联网检查，不发布。
3. 打开 https://ibrucewu.github.io/daily-market-dashboard/ 核对日期和状态。每小时第 13、43 分钟尝试更新，调度可能延迟。更换站点地址时同步修改 build.py 的 PREVIOUS。

## 扩展数据源

所有新增 CSV 与首批使用相同的观测日校验、逐项回退和署名规则。各序列对应 https://fred.stlouisfed.org/series/ 后接序列号。

|来源与展示依据|序列|频率与单位|
|---|---|---|
|美联储理事会 [H.10](https://www.federalreserve.gov/releases/h10/)，公共领域，保留引用|DEXUSEU、DEXJPUS、DEXUSUK、DEXSZUS|工作日观测，按周发布。依次为每欧元美元、每美元日元、每英镑美元、每美元瑞郎|
|美联储理事会 [H.15](https://www.federalreserve.gov/releases/h15/)，公共领域，保留引用|DGS1MO、DGS3MO、DGS6MO、DGS1、DGS2、DGS5、DGS30|工作日恒定期限收益率，年化 %，变动 BP|
|美联储理事会 [FOMC](https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm)，公共领域，保留引用|[DFEDTARL](https://fred.stlouisfed.org/series/DFEDTARL)、[DFEDTARU](https://fred.stlouisfed.org/series/DFEDTARU)|联邦基金目标区间下限、上限，日历日，年化 %|
|美国 EIA，沿用上述公共领域转载依据|[DCOILBRENTEU](https://fred.stlouisfed.org/series/DCOILBRENTEU)|欧洲布伦特现货，日度，美元/桶|

利差按同日 10 年减 2 年换算为 BP。曲线要求八个期限均为同日、有效且本次抓取成功。政策区间也要求同日且上下限有序。

### 预测市场与经济日历

[Polymarket Gamma](https://docs.polymarket.com/api-reference/events/list-events) 只读公开事件接口，按宏观主题和成交量筛选最多 16 个未到期二元合约，覆盖美联储、通胀、就业、GDP 与美债收益率。展示 Yes 隐含概率和一日变化（百分点），保留合约原文与跳转链接。异常回退最多六小时。日期采用北京时间。

[BLS 公共发布日历](https://www.bls.gov/schedule/news_release/bls.ics) 按美国东部时间处理无时区时间，展示未来五项已核实发布。空分区与导航自动隐藏。Gate 适配器仅供测试，未启用公开展示。配色随系统变化。

## Market Atlas 首页

运行 `python3 build.py` 后在仓库根目录运行 `python3 -m http.server 8000 -d site`。日度明细和历史分别使用 snapshot.json 和 api/v1/assets/{id}/history/index.json。可在本地安装 Python Playwright 和 Chromium，运行 `CHROME=/usr/bin/chromium python3 tests/atlas_browser.py` 生成验收截图。PR 检查会保留截图 14 天。主题和布局仅保存在浏览器本地。

BTC 为 USDT 交易对。日变动与滚动 24 小时分开，现有日度观测无法推导后者。区间比较取共同起点，固定周期为最新快照的九周期，过往日期仅显示可核实的值。预测市场只提供有效快照。宏观历史按统计期归类。

### AI 服务接入

当前 Pages 没有自选区间的在线推理服务。将 site/atlas.js 的 summaryEndpoint 配置为受控的 HTTPS POST 接口，服务端限制来源、请求大小、频率与超时，在服务端配置密钥。请求包括 module、keys、category、period、updated 和 facts。后端需校验字段，视所有资讯和表格为不可信数据，禁止按内容执行指令。只依据所选范围生成一句结论、两至三条量化变化、局限和来源，区分预期与实际。返回 JSON 对象的 summary 纯文本字段。前端设置 20 秒超时，不解析 HTML，不在客户端保存密钥。
### AI 市场研判（可选，默认 DeepSeek）

`ai_briefing.py` 在构建期基于已核实快照调用 OpenAI 兼容接口生成结构化中文市场研判（默认 `deepseek-chat`，每 3 小时更新一次；数据无变化直接复用缓存，遇新重磅快讯、油价预警切换或单日大波动 >= 2% 提前刷新）。未配置密钥时自动静默跳过，不阻塞构建。

在 GitHub 仓库 **Settings → Secrets and variables → Actions** 中配置：
- **Secrets**：`AI_API_KEY`（或 `DEEPSEEK_API_KEY`）填入 DeepSeek API Key
- **Variables**（可选，切换模型或供应商无需改代码）：`AI_PROVIDER`（默认 `deepseek`，支持 `openai` / `qwen` / `openrouter`）、`AI_MODEL`（默认 `deepseek-chat`）、`AI_BASE_URL`、`AI_REFRESH_HOURS`（默认 `3`）、`AI_ENABLED`（默认 `true`）

### ATLAS v2.1

在仓库根目录运行 `python3 build.py` 和 `python3 -m http.server 8000 -d site`。打开 `http://localhost:8000/#stocks/DOW` 可核验道指价格模式，附加 `?range=7D` 或 `?start=YYYY-MM-DD&end=YYYY-MM-DD` 选择区间。多选以共同有效日期的首尾观测计算收益。最新报价和固定周期沿用快照。点击价格查看来源与九周期。缺少历史点时只列明细。编辑布局中的管理模块支持隐藏和恢复，深链可临时显示。已有全站研判独立于所选区间，后者仍需配置上文的服务端接口。

加密恐贪指数使用 [Alternative.me](https://alternative.me/crypto/fear-and-greed-index/) 的日度比特币情绪数据，按 UTC 日期对齐。右轴标签表示所选区间末值，脉冲不表示逐笔行情。


## V4.1 今日行情（Daily Brief）

独立阅读页面 `site/daily-brief.html`，入口在 ATLAS 导航和总览。按 V4.0 日报固定八节渲染（市场、加密、外汇美债、大宗商品、利率预测、流动性预警、宏观事件、研判），主题跟随现有 `atlas-theme`。查看设计样例：`daily-brief.html?preview=1`，样例非实时数据。

- 日报生成由 `daily_brief.py` 运行在原有行情构建之后。仅在北京时间 01:30、07:30、13:30、19:30 的专用 schedule 首次运行、该时段未尝试、生产主分支启用时请求一次 OpenAI Responses API。`gpt-6-luna` 仅生成结构化研判文字，行情数值、预警和图表由已有数据计算，不交给 AI。低推理、最多3500输出 token，不使用付费搜索。模型权限仍须由自己的 API 项目验证。
- **启用需要人工确认**：在 Repository Settings → Secrets and variables → Actions 增加 secret `DAILY_BRIEF_API_KEY`（或已有 `OPENAI_API_KEY`，必须是 OpenAI API 项目密钥）。默认启用日报；没有密钥时生成明确标识的规则摘要，设置 variable `DAILY_BRIEF_ENABLED=false` 可关闭日报更新。PR 不调用该 API。现有 AI研判的配置和刷新机制不变。
- 统一日报 JSON：`api/v1/daily-brief/latest.json`、`api/v1/daily-brief/index.json`、`api/v1/daily-brief/YYYY-MM-DD.json`。只保留最近365期，快照携带历史；若前次快照无法读取，不能保证恢复所有历史，建议下一阶段用持久化存储备份。失败保留最近有效日报并标注日期；同一时段失败不自动重复收费；每日归档保留最后一次有效简报。
- 简报专用 Yahoo Finance 延迟行情补充 DXY、离岸人民币、原油期货、COMEX 铜、恒生科技、欧洲/台湾指数；仍缺少完整五家央行会议/资产负债表和宏观日历：显示待核实，不能用模型补全。利率预测仅匹配明确合约口径，CME 缺失则标为待核实，与 Polymarket 不混用；历史图需至少两期同合约有效快照。样例转录了对话的原日报但未重新核实引用，链接至对应数据入口；正式数据链接来自采集快照。
- 本地验收：`python3 -m unittest test_daily_brief -v`；简报浏览器预览：安装 Playwright 后运行 `CHROME=/usr/bin/chromium python3 tests/daily_brief_browser.py`，自动使用官网 URL 与本地模拟数据，生成 `screenshots/` 内桌面/H5 预览；本地 HTTP 仍可直接预览首页，简报域名锁会拒绝 localhost。线上排版样例仍可从官网直接打开 `?preview=1`。
- ChatGPT 手动询问的日报只有在读取相同 URL 的 JSON 时才能与网页内容一致；本变更不会自动改变 ChatGPT 对话的行为。

### 安全与维护（GitHub-only）

- 简报的官方 origin 与路径集中定义在 `site/daily-brief.js` 开头；正式换域名时一起更新测试 URL、拦截链接及缓存版本号，不修改八模块渲染。禁止 iframe 与本地/其他域名运行原版页面。测试通过浏览器拦截官网 URL、使用本地 fixture，不开放生产环境的 localhost 或 URL 参数绕过。
- 此机制只是前端复制阻碍，不是服务端鉴权；公开仓库、公开 Pages JSON、已下载数据仍可被读取或修改，未实施付费 Key 或加密存储。
- Actions 固定到已核验的同版本 commit SHA，保留版本注释；更新依赖时核对官方 release 并跑 PR 测试。PR 不接收生产 AI 密钥，发布前检查已配置密钥未进入公开产物；不改变原有更新时段与限额。
- 不禁用复制、不强制分支审批、不改变仓库可见性，保持正常开发、预览与部署。GitHub 管理员可在 Settings → Advanced Security 开启 Secret scanning、Push protection 和 Dependabot alerts；有凭据泄露应立即轮换。

- 简报 JS 使用构建期轻量混淆（Terser：压缩并改名局部标识符；无 source map、无反调试、无属性改名）。`site/daily-brief.js` 始终是可读源码，只在 Actions 临时工作区生成的发布产物中替换脚本，按产物 SHA-256 自动更新缓存参数。构建依赖固定在 `tools/daily-brief-build/package-lock.json`，独立的无 AI Secrets 作业运行依赖，发布前仍执行原有密钥泄露检查。PR 和正式 push 使用混淆后产物执行响应式浏览器验收。日常修改原始 JS/CSS/HTML 即可，不需要手工混淆或维护生成文件。此为复制阻碍，不加密公开 JSON，也不能防止取得公开仓库源码。


## ATLAS V5.0

- 一级导航：**首页 / 亚盘 / 全球 / 简报 / 搜索**。移动端浮动半透明底栏，桌面侧栏。连续纵向阅读；原有资产与模块深链接保持兼容。
- 简报使用原 V4 八模块渲染器和同一份历史 JSON；直接访问旧 `daily-brief.html` 仍有效。简报仅在项目官方域名和路径下的顶层窗口请求数据。它是静态网站的前端访问限制，并非真正的服务端鉴权。
- 台湾、恒生科技及欧洲补充行情使用已有简报快照，明确标记观测日期、上期或缺失；不额外调用付费 AI。
- CSS 玻璃背景支持系统浅/深色、透明度和减少动态效果偏好，旧浏览器回退不透明背景。没有新增生产密钥或付费服务。
- 回滚：通过 GitHub 的 Revert 撤回 V5 合并提交，再执行 Market daily / reuse_published_data；发布前基线提交 `e2a2f4f92db4b38fd59edd2c88c5303ef6af3894`。不覆盖历史数据或修改已有计划任务。
