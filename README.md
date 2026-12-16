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
2. Actions → Market daily → Run workflow，选择 main 手动发布。PR 只跑测试和三项联网检查，不发布。
3. 打开 https://ibrucewu.github.io/daily-market-dashboard/ 核对日期和状态。每小时第 13、43 分钟尝试更新，调度可能延迟。更换站点地址时同步修改 build.py 的 PREVIOUS。
