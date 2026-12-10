# 知间 · 持仓简报与复盘

基于 Mars-Creative-Observatory 的本地迁移原型。开屏位于上一级目录，知间内页沿用暖纸色和衬线标题，并使用顶部频道菜单。没有改写或推送 GitHub 远程分支，也未更改 Cloudflare。

## 运行

Node.js 22 或更新版本。零第三方 npm 依赖。

```sh
npm ci
npm test
npm run build
```

双击 **dist/index.html** 可独立查看知间；如需在知间和纸间之间切换，请从上一级目录运行 `node serve.mjs`，打开根首页。构建命令 `npm run build`，目录 `dist`。先确认 Cloudflare 的生产分支、原站回滚点和 Preview 的可见性；不要把实际持仓数据提交到公开 repo、public 或 dist。构建产物不含账本。双击静态页面时可以手动导入快照。若正式站必须自动显示真实快照，需要保护站点及所有 JSON 路径，并验证匿名访问失败；仅保护预览域名不等于保护生产站。

## 正式简报

从工作区根目录启动 `node serve.mjs`，打开知间后会读取本地私有账本。简报使用 `npm run report -- brief 文件.json` 归档原文，输入为包含 `id`、`sentAt`、`slot` 和 `content` 的 JSON 数组。原始判断走 `ingest`，价格复盘走 `review`。三者均保存在 `ledger-private/`。

本机 Codex 中已启用三档定时任务。跟踪清单从 `ledger-private/watchlist.json` 读取。三档均以北京时间运行。08:45 汇总前一美股交易日和开盘前公告，12:15 更新 A 股及港股上午行情，16:00 复盘 A 股收盘。港股当日尚无最终报价时留待核验。按各市场交易日历处理节假日，标记报价时点及来源。单档重跑用同一个档位 ID，已归档版本不覆盖。

### 下一档复盘

每次先处理已有判断，再记录新消息。建档时将 `scoreWindow` 设为 `next-run`，并锁定 `nextQuoteAt`（带时区的报价时点）和 `nextQuoteSession`（对应市场的当地交易日）。如果下一档在该市场开盘前，先保留待核验，锁定下一次执行前可获得的首个有效时段报价。A 股早盘判断通常锁定 11:30，港股通常锁定 12:00。开始价取判断后首个可交易时段起 15 分钟内的报价。开盘时点和交易日历依据分别记入 `firstTradableAt` 和 `entryCalendar`。

用 `report -- review` 提交 JSON 数组，记录含 `eventId`、`window: "next-run"`、`checkedAt`、`endpointAt`、`endpointSession`、`start` 和 `end`。`endpointAt` 和 `endpointSession` 要与锁定值相符。两个报价分别记录 `symbol`、`benchmark`、`basis`、`provider`、`currency`、`asOf`、`session`、`value` 和可用时的 `benchmarkValue`。起止报价用相同来源、口径和币种。下一档可先用标的实际涨跌核验，缺基准时保留相对结果待核验。窗口和阈值锁定后不得依据结果更换。

「打开历史快照」可临时查看以前导出的 JSON 账本。可执行 `npm run report -- export ledger-private/snapshot-$(date +%Y%m%d-%H%M%S).json` 导出一份，再从页面选择该文件。刷新后恢复到本机日常账本。

- **原始判断**：原消息发布时间、来源、核验链接、记录时刻、事实、影响路径、方向和判断置信度（高、中、低）必须清楚。发布前锁定基准、窗口和阈值。午休或休市时先锁定下一个有效交易时点（`firstTradableAt` 和交易日历依据 `entryCalendar`）。保存每档原简报文本，模型的改判另记。
- **价格复盘**：录入两个时点的标的和基准、报价来源、币种和口径，行情取得不到就留待核验。收盘要用对应市场最后的有效收盘价；北京时间 16:00 不强判尚未收市的港股和未开盘的美股。结果同时展示实际涨跌与超额涨跌，不暗示消息导致了行情。单档内先核验上一档可结算项目，再记录新的判断。
- **来源复盘**：同一消息对同一标的同一窗口只取第一次方向判断。按原始来源、事件类型、市场、时间窗口分组，方向准确度用相对基准判断。样本少于 20 不展示权重；达到后用 `100 × (吻合数 + 5) / (已核验样本 + 10)` 向中性收缩，幅度不足不视为命中；它不是概率，也不代表事实真实度。事实核验单独追加（`npm run report -- fact 核验.json`，数组记录含 eventId、checkedAt、state〔confirmed / contradicted / pending〕、evidenceUrl、note），不混到方向权重。
- **历史回填**：先按原时间补录已经发出的简报。此前未约定窗口或阈值的，标记 `retroactive: true`，不贡献权重。
- **目前边界**：此版本能归档、校验输入、计算复盘、生成网站。固定行情 API 和交易日历适配器尚未接入，定时任务通过公开来源核实并归档；当天/跨日窗口需由行情输入任务按当地市场日历提供，不凭固定北京时间推断。若指定行情源中断，保留空结果，不补造。没有清空原仓库，也没有迁移读书笔记内容。
