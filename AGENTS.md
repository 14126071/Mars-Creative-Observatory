# 知间、纸间、指间与智间

- 根目录的 `index.html` 是四个一级空间的共用入口。知间位于 `AI炒股/`，纸间位于 `AI读书/`，指间位于 `AI影像/`，智间位于 `AI模拟/`。
- 继续指间的角色、剧情、AI 绘图、视频草稿或页面时，使用 [visual-draft-workspace](.agents/skills/visual-draft-workspace/SKILL.md)，先读 [指间交接](AI影像/handoff.md)。
- 网站源文件提交到 Git，`dist/` 由根目录的 `npm run build` 生成。只在本机存在的对话、素材和未提交修改不会随 Git 同步。
- 智间每轮在封存时保存决策所用股价、币种、行情时间、报价类型和可核对的来源链接。盘中回合记录封存前最新可核实报价，标明延迟或收盘口径。
