<p align="center"><a href="https://ibrucewu.github.io/daily-market-dashboard/"><img src="docs/banner.png" alt="ATLAS · 一份简报，读懂全球市场。" width="100%"></a></p>

<h1 align="center">ATLAS</h1>

<p align="center"><strong>一份简报，读懂全球市场。</strong><br>Global markets in one brief.</p>

<p align="center">
  <a href="https://ibrucewu.github.io/daily-market-dashboard/">🌐 在线访问</a> ·
  <a href="https://ibrucewu.github.io/daily-market-dashboard/index.html#daily-brief">📰 每日简报</a> ·
  <a href="https://github.com/ibrucewu">👤 作者</a>
</p>

ATLAS 是一个全球行情看板，目标不是高频交易终端，而是快速看清三件事：**今天变了什么、不同市场怎么联动、下一步看什么**。美股、A股与亚洲市场、美元、美债、黄金、能源、BTC/ETH、半导体和预测市场，一页读完。

## ✨ 功能

- **首页总览**：BTC、黄金、美元核心价格卡，全球涨跌广度，AI 数据小结，今日快讯
- **全球 / 亚盘**：主要股指、半导体、加密、贵金属、外汇与美债收益率，统一时间范围（近1天～近2年，默认近30天）
- **每日简报**：早报 / 午报 / 晚报 / 夜报四期（北京时间 07:30 / 13:30 / 19:30 / 01:30），八节结构化阅读，支持历史日期回看
- **搜索**：热门市场与资产快速定位
- **跨端体验**：iOS 风格原生化界面，桌面侧栏 + 移动端浮动底栏，浅色 / 深色主题，涨跌色可切换（涨绿跌红 / 红涨绿跌）
- **数据口径**：标注交易日、时区与实时 / 延迟 / 收盘 / 休市 / 上期状态；AI 文案只做数据描述，不给结论与建议

## 🔄 更新节奏

- 行情数据每小时刷新一次（每小时第 13 分钟触发 GitHub Actions 构建）
- 简报每日四期，错过时段会在下一次构建自动补上
- 静态站点部署于 GitHub Pages，无登录、无用户数据

## 🛠 技术

原生 HTML / CSS / JavaScript 前端 + Python 构建脚本，GitHub Actions 定时抓取、计算并发布。无前端框架依赖。

## 🚀 本地运行

需要 Python 3.11+（带时区数据库），无需安装依赖或配置密钥：

```sh
python3 -m unittest -v
python3 build.py
python3 -m http.server 8000 --directory site
```

访问 http://localhost:8000/ 。构建需联网；首次离线可直接启动服务查看缺失状态。

> 简报页有官方域名校验，本地 localhost 打开会被拒绝，这是预期行为；排版样例可在官网用 `daily-brief.html?preview=1` 查看。

## 📊 数据来源

主要来源包括 FRED（美联储 H.10 / H.15、EIA 能源数据，公共领域并保留引用）、Polymarket Gamma 公开接口（预测市场概率为市场定价，不代表事实）、BLS 公共发布日历、Alternative.me 加密恐贪指数，以及简报专用的延迟行情补充。各序列的频率、口径与展示依据见代码与构建日志；来源口径或许可变化时需复核。未核实转载许可的市场保持未接入。

## 🔒 安全说明

- AI API Key 只存于 GitHub Secrets，发布前自动检查已配置密钥未进入公开产物
- 简报页限制官方域名与顶层窗口访问、禁止 iframe 嵌入，发布产物做轻量混淆——这是前端复制阻碍，不是服务端鉴权；公开仓库与公开 JSON 仍可被读取
- PR 不接收生产密钥，只跑测试与公开行情检查，不发布

## 👥 作者

由 [BW](https://github.com/ibrucewu) 与开发者 [xiaofei](https://github.com/xiaofeiMophsic) 共同优化迭代。

## 📄 许可

[MIT](LICENSE)

---

*本站内容仅供参考，不构成投资建议。*
